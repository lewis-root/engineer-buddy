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
| stage 1 | resumable, in `build/stage1/bootstrap.work` |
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

The library crates are compiled to interfaces (`.rti`) first, then the program
links against them:

```sh
R=rattle-src/rattle/build/stage1/bootstrap
LIB=rattle-src/rattle/library
$R interface --crate-name core  --library-crates core --output build/core.rti  $LIB/core/src/lib.rt
$R interface --crate-name os    --library-crates core,os --interface build/core.rti --output build/os.rti $LIB/os/src/lib.rt
# ... access, heap, global, alloc, std, in dependency order
$R build --unproved --crate-name buddy --library-crates core,os,access,heap,global,alloc,std \
    --output build/buddy-rattle \
    core=build/core.rti os=build/os.rti ... buddy=rattle/src/main.rt,core,std
```

Crate dependency order, from the Bazel rules: `core` → `os` → `access` → `heap`
→ `global` → `alloc` → `std` (`std` depends on access, alloc, global, heap, os).
`heap`, `alloc` and `std` are `const_eval` crates, so a program that uses a
`static` takes their `.rtc` codegen interfaces too.

`scripts/rattle-native.sh` is this sequence, with the interfaces cached.
