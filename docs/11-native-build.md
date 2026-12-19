# Building Buddy Code natively with Rattle

This document is the record of the toolchain work: what the Rattle compiler is,
how this machine builds it, what it can and cannot compile, and the exact
command sequence that turns `rattle/src/*.rt` into a native executable.

Nothing in this file is a claim about performance. Numbers from the rustc mirror
are labelled as such in `08-benchmarks.md`.

## 1. The compiler

Rattle ships as source. There is no package, no release binary and no crate to
install: `rattle/README.md` says bootstrapping "takes four to six hours on 12
cores with 32 GiB of memory". The pipeline in `bootstrap.sh` is:

| Stage | What builds it | What it is |
|---|---|---|
| 0 | Cargo (Rust) | `antt`, the proof assistant and term evaluator |
| 1 | AnTT, via `reference/stage0/stage0.sh` | a slow compiler with no prover |
| 2 | stage 1 | the whole compiler, with the prover |
| 3 | stage 2 | the same, at dev optimisation |
| 4, 5 | stage 4 / 5 | O3, and a byte-for-byte identical rebuild |

For an unproved build (`rattle build --unproved`), **stage 1 is enough**: it is a
complete front end and backend, it just cannot check proofs. That matters here,
because stage 1 is what takes the hours.

### State on this machine

| Item | Value |
|---|---|
| Host | 4 cores, 15 GiB RAM, no swap (the container refuses `swapon`), 20 GiB free on `/workspace` |
| `antt` (stage 0) | built, `rattle-src/rattle/build/cargo/release/antt`, 61 MB |
| stage 1 | **built**: `build/stage1/bootstrap`, 110 MB, 17:15 |
| native program | **built**: `build/native/buddy`, 2.4 MB |
| Recommendation from upstream | 12 cores, 32 GiB, 10 GB disk, 4–6 h |

The machine is below the recommended size, and the container was restarted once
mid-bootstrap. Stage 1 is written to be resumable: `stage0.sh` says "a run goes
on from where the last one with the same WORK stopped", so the work directory
carries progress across restarts.

### Resuming stage 1

`bootstrap.sh` starts with `rm -rf build/stage{1..5}`, which throws the work
directory away. To resume instead, call the stage directly:

```sh
cd rattle-src/rattle
export LC_ALL=C PATH=$PWD/build/cargo/release:$PATH CARGO_TARGET_DIR=$PWD/build/cargo
export ANTT_CACHE_DIR=$PWD/build/stage1/antt-cache
cp build/stage1/bootstrap.crates build/stage1.crates     # if missing
JOBS=2 WORK=$PWD/build/stage1/bootstrap.work \
  SKIPPED=$PWD/bootstrap/skipped UNCOMPILED=$PWD/bootstrap/uncompiled \
  reference/stage0/stage0.sh --unproved build/stage1.crates build/stage1/bootstrap
```

`JOBS` is normally `MemAvailable / 4.3 GiB`, capped at the core count. With
15 GiB and no swap, 2 is the safe choice; 3 is what the script would pick and
what ran out of memory first time round.

Progress is visible in `build/stage1/bootstrap.work`: `src/Mir*.antt` grows to
2,679 files, which is the last phase before codegen and linking.

## 2. What the compiler accepts

`docs/GUIDE.md` ("What is missing") and `docs/REFERENCE.md` list the refusals.
The ones that matter for Buddy Code:

| Feature | Status | Where the port needs it |
|---|---|---|
| `#![dialect(Rust)]` | Supported, including `?`, closures, `impl Trait`, `#[derive]`, `match`, iterators | Everything |
| `unsafe` blocks, raw pointers | Supported and verified when proved | `spawn.rt` |
| `unsafe extern "C" { fn ..; }` | Supported; each import needs an *image* linked by `cc` | `spawn.rt` |
| `static` with `AtomicUsize::new(0)` | Needs `const_eval` on the crate | `approval.rt` |
| `static mut` | **Refused** | not used |
| `union`, `#[repr(packed)]`, `#[repr(C)]` on an enum | **Refused** | not used |
| `asm!`, `core::arch` | **Refused** | not used |
| `extern "C" { static .. }` | **Refused** — statics in extern blocks | not used |
| `std::process::Command` | **Absent** — the library "can't start a process" | `spawn.rt` uses `fork`/`execve` directly, which is why it is an `extern "C"` module |
| `std::os::unix::process`, `waitpid` | Absent as a safe API | `spawn.rt` imports `waitpid` |
| `std::net` | Present (`net.rt`) | `http.rt` — needs checking against the real API |
| `std::thread`, `std::sync` | Present | `spawn.rt` (if threads are used) |
| `std::fs`, `std::env`, `std::io` | Present, most common methods | config, tools, repl |
| Procedural macros, build scripts, a package manager | **Absent** | none used |

Two consequences:

1. **The `extern "C"` boundary is not optional** for a shell-running agent. Rattle
   has no way to start a process in the library. This is the one place where the
   port must leave the language, and it is one module, `spawn.rt`, with a
   documented C surface. A crate that calls foreign code cannot carry a theorem
   about its executable (`proved = False`), which is a real, documented limit on
   how much of Buddy Code can be formally verified — not a shortcut I chose.
2. **Linking is a two-step dance.** `rattle build` produces an object; foreign
   calls need an *image*:

   ```sh
   rattle imports --crate-name buddy --output imports.o OBJECTS..
   cc imports.o helpers.c -o image
   rattle link --unproved --crate-name buddy --output buddy --image image OBJECTS..
   ```

   `build.sh` does this when `rattle/src/spawn.rt` is in the crate.

## 3. Building the program

### 3.1 What the bootstrap compiler actually has

Stage 1 is `compiler/cli/bootstrap`, and it implements exactly six steps
(`compiler/cli/src/lib.rt`): `interface`, `codegen-interface`, `shims`, `mir`,
`object` (with `--baseline`), `imports` and `link`. It has **no `build` step**
— that is a `rattle/` command, and it orchestrates the others. So a native
build is the six steps run by hand, in dependency order:

```sh
R=rattle-src/rattle/build/stage1/bootstrap
LIB=rattle-src/rattle/library
OUT=build/native

# 1. an interface and a codegen interface per library crate, bottom up
$R interface         --crate-name core --library-crates core --output $OUT/core.rti $LIB/core/src/lib.rt
$R codegen-interface --crate-name core --library-crates core --output $OUT/core.rtc $LIB/core/src/lib.rt
# ... os, access, heap, global, alloc, std; each takes --interface/--codegen-interface
#     for every crate below it, and --library-crates for the same set.

# 2. one object per crate, also bottom up, with `--baseline`
$R object --baseline --crate-name core --library-crates core \
    --output $OUT/obj/core.o $LIB/core/src/lib.rt
# ... the same for the program itself, against all seven interfaces

# 3. an image for the foreign calls, then the link
$R imports --crate-name buddy --output $OUT/obj/imports.o $OUT/obj/*.o
cc -o $OUT/obj/image $OUT/obj/imports.o
$R link --unproved --crate-name buddy --image $OUT/obj/image \
    --output $OUT/buddy $OUT/obj/*.o
```

`scripts/rattle-native.sh` is exactly this, with the seven library objects
cached in `build/native/libs/` so a program rebuild costs seconds rather than
minutes.

### 3.2 The one source change the compiler forced

The port compiled to the last two type errors, and both were the same missing
feature: **Rattle has no function-to-integer cast**. `approver as usize` and
`on_interrupt as usize` are legal Rust and are not legal Rattle. Two rewrites,
both verified natively afterwards:

| Was | Is | Why |
|---|---|---|
| `static APPROVER: AtomicUsize` + `approver as usize` + `transmute` | `static APPROVER: AtomicPtr<Approver>` + `Box::into_raw(Box::new(approver))` | a boxed function pointer has an address the static can hold; no cast through an integer |
| `fn signal(signum: i32, handler: usize)` + `handler as usize` | `fn signal(signum: i32, handler: extern "C" fn(i32))` | the parameter is a function pointer, so it is typed as one and the ABI passes its address |

Both were checked in isolation first (a 20-line program that installs a
callback and calls `signal(2)`), then in the port.

### 3.3 What it took, in wall time

Measured on this machine (4 vCPU, 15 GiB, no swap), from a built stage 1:

| Step | Time |
|---|---|
| stage 1 bootstrap (resumed from 1,759 of 2,679 MIR batches) | 2 h 12 m |
| stage 1 bootstrap, from zero | ~4 h (the earlier run, before the container restarted) |
| seven library interfaces + codegen interfaces | 3 m 58 s |
| seven library objects | 2 m 35 s |
| `core.rti` alone (the largest single interface) | 1 m 15 s |
| the program object | 9 s |
| `imports` + `cc` + `link` | 8 s |
| **native rebuild of the program, libraries cached** | **~20 s** |

The result is `build/native/buddy`: 2.4 MB, statically linked, produced by the
Rattle compiler with no `rustc` in the loop. It runs:

```
$ build/native/buddy --version
buddy (rattle) v0.1.0-rattle
```

### 3.4 What is still stage 1

Stage 1 uses the **baseline** generator: `--baseline` is mandatory for its
`object` step, and the compiler's own usage text calls that generator "for
bootstrapping and testing the compiler". It does not optimize. Every runtime
number in `08-benchmarks.md` therefore measures *correct but unoptimized*
Rattle codegen, and says so. Stage 2 (the whole compiler, with the prover) is
building; see §4.

## 4. Stage 2 and the prover

`compile_with_prover build/stage1/bootstrap build/stage2` uses only steps stage
1 has, so stage 1 can build stage 2 — it does not *prove* the compiler, it
compiles the prover into it. Stage 3 is then a dev build by stage 2, and stage 4
is the O3 build by stage 3. The prover and the optimizing backend both live in
stages 2 and up, so:

- **no theorem in this repository has been checked by the Rattle prover**;
- **no runtime number here comes from an optimizing Rattle backend**.

Both limits are repeated wherever they could be mistaken for results.

The stage-2 run needs `cargo` and the `x86_64-unknown-linux-musl` target for
`build_image`, which builds the host image the compiler links against. On a
container whose `~/.cargo` was wiped, the target has to be added back:

```sh
rustup target add x86_64-unknown-linux-musl
```
