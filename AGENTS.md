# AGENTS.md

Repository memory for the Buddy Code → Rattle port. Read this before changing
anything; it is the state of the tree, not a plan.

## Layout

| Path | What it is |
|---|---|
| `original/` | The untouched JS implementation (v0.78.0). Never edit. |
| `rattle/src/*.rt` | The port. One module per subsystem, `#![dialect(Rust)]`. |
| `tests/` | Node harness: fake model, model proxy, e2e loop, CLI surface. |
| `bench/` | Microbenchmarks, `compare.mjs`, `live_tasks.mjs`. |
| `docs/` | Audit, capabilities, design, build, dependencies, verification, testing, benchmarks, compatibility, limitations. |
| `scripts/rustc-check.sh` | Transpiles `.rt` → `.rs` and runs the host Rust compiler. |

## Commands

```bash
scripts/rustc-check.sh --test        # 114 tests (mirror, rustc)
scripts/rattle-test.sh               # 114 tests (native Rattle build)
scripts/rattle-native.sh             # -> build/native/buddy
scripts/rattle-prove.sh --full       # contracts + theorem per module + whole crate
scripts/rustc-check.sh --release     # -> build/buddy-rustc
node tests/e2e_loop.mjs build/buddy-rustc                     # 12/12
node tests/e2e_loop.mjs build/buddy-rustc --approval --signals # 17/17
node tests/cli-surface.mjs build/buddy-rustc                  # 16/16
BUDDY_RATTLE_BIN=$(pwd)/build/buddy-rustc node bench/live_tasks.mjs  # live model, slow
```

## Rules that keep this honest

- The Rattle compiler builds this crate natively (`build/native/buddy`), and the
  numbers in `docs/08a-microbench.md` come from that binary; the rustc mirror is
  the second column. Keep saying which binary a number came from.
- Eighteen of twenty-three modules are proved (`--only`): text, json, diff,
  protocol, config, brain, policy, tokens, paths, approval, tools, agent, plan,
  harness, shell, signals, http, os. The five that are not — repomap, bench,
  spawn, repl, main — all reach `spawn::spawn_capture`. No foreign function
  blocks a verdict any more.
- `spawn.rt` and `signals.rt` are the FFI/pointer-cast modules and stay outside
  the proofs. `approval.rt` is not one any more: the approver is a
  `Dispatcher` field, not a static hook.
- Docs distinguish **Tested** (a test exercises it), **Proved** (a theorem in
  `06-verification.md` establishes it) and **Not ported**. Keep that split.

## Gotchas

- `bash scripts/rustc-check.sh` regenerates `/tmp/buddy-rustc-check` from
  `rattle/src`; running `cargo` there directly measures stale sources.
- `tests/fake_model.mjs` returns OpenAI or Ollama bodies depending on the path;
  `delayMs` simulates a slow model for the Ctrl+C test.
- The REPL reads stdin line by line, and the approval prompt reads the *next*
  line: in a piped session, write the command, then `y`, then `/exit`.
- `theorem` takes three separate inputs: `--spec Lib.antt=buddy/specs/Lib.antt`,
  `--antt Lib.antt=buddy/proofs/Lib.antt`, and
  `--antt Invariants.antt=buddy/proofs/Invariants.antt`. Leave out the last one
  and every loop invariant is `⊤`, which looks exactly like "the prover had
  nothing to say".
- A loop invariant is `λ state. <proposition>`, one field per loop, named after
  the loop's label (`for piece in ..` is `loop-piece`), in
  `proofs/Invariants.antt` under `mod invariants ⦃this_target : ThisTarget⦄`.
- A `from` line stands at the top of its file (or of its `mod` block), above
  every declaration. An import added beside the definitions it serves is refused,
  and a goal that is otherwise answerable stays listed as unanswered until the
  import moves up.
- A statement's by-hand proof needs a file of its own under `proofs/`:
  `mod <FileName> {𝓁} ⦃this_target : ThisTarget⦄ where`, then
  `mod _ ⦃R : Resources⦄ ⦃S : Setting⦄ ⦃B : HasBuiltins⦄ where` with the
  statement's `(e : Entry needs.<name>-subject) → needs.<name>-goal e`. `Lib.antt`
  counts it only if it says `pub mod <FileName>` and
  `pub from Rattle.buddy.crate.proofs.<FileName> use <name>`.
- An `abbrev` takes its parameters from its type, not from a binder list:
  `abbrev pub Foo : List ℕ → Type 0`, then `Foo text = ...`. A `(x : A)` binder
  after the name is read as a Σ binder and rejected.

## The native build (stage 1 bootstrap)

`docs/11-native-build.md` is the reference. The short version:

- Rattle has no release binary. `bootstrap.sh` builds `antt` with Cargo, then
  stage 1 with AnTT (hours), then stages 2-5. **Stage 1 is enough** for
  `rattle build --unproved`, which is all an unproved program needs.
- `bootstrap.sh` deletes `build/stage{1..5}` first. To resume instead, call
  `reference/stage0/stage0.sh --unproved build/stage1.crates build/stage1/bootstrap`
  with `JOBS=2` (the machine has 15 GiB and no swap; `JOBS` defaults to 3 and
  runs out of memory), `ANTT_CACHE_DIR=build/stage1/antt-cache`, and
  `PATH=$PWD/build/cargo/release:$PATH`.
- Progress: `build/stage1/bootstrap.work/src/Mir*.antt` grows to 2,679. The
  syntax and names phases come before it and are skipped on a resume.
- The container has restarted mid-bootstrap more than once, taking `~/.cargo`
  with it (`/tmp` too). `sh /workspace/rustup-init.sh -y --no-modify-path
  --profile minimal --default-toolchain nightly-2026-08-15` restores the
  toolchain; `build/cargo/release/antt` survives because it is under `/workspace`.
- `scripts/rattle-native.sh` is the build, and it works: `build/native/buddy`
  (2.4 MB) is the native binary. Stage 1 has **six steps and no `build`**:
  `interface`, `codegen-interface`, `object --baseline`, `imports`, `link`,
  `shims`. Library objects are cached in `build/native/libs/`, so a program
  rebuild is 18 s and a cold build is ~7 min.
- **Rattle has no function-to-integer cast.** `f as usize` and `f as *const ()`
  are both refused. Hold a boxed fn pointer (`AtomicPtr<Approver>` +
  `Box::into_raw`) or type the FFI parameter as `extern "C" fn(i32)`.
- `--baseline` is mandatory for stage 1's `object` step: the emitted code is
  correct and unoptimized, which is why the native column of the benchmarks is
  4-14x slower than Node on compute while starting 95x faster.
- Stage 2 (`compile_with_prover build/stage1/bootstrap build/stage2`) needs
  `rustup target add x86_64-unknown-linux-musl` for `build_image`, because the
  container's `~/.cargo` gets wiped on restart. `build_image` runs Cargo
  `--offline`; if it fails with "no matching package named serde_json", run
  `cargo fetch --target x86_64-unknown-linux-musl` in `build/cargo/image` once.
- Stages 2, 3 and 4 are built and kept in `/workspace/rattle-src/rattle/build/`.
  Build the agent with the best one:
  `scripts/rattle-native.sh --compiler /workspace/rattle-src/rattle/build/stage4/rattle`.
  The script detects a `bodies` step and uses the optimizing path.
- Stages 2-4 emit **byte-identical** binaries for this crate; `-O3` only speeds
  up the compiler. Stage 1's `--baseline` output is 20-30x slower at runtime.
- The prover needs `--logic-hashes`, which Bazel normally makes. This port makes
  it without Bazel: `scripts/logic_hashes.py --args` (the 42 `--logic` words)
  and `scripts/rattle-logic.sh` (runs the `logic` step, 20 s, caches the kernel).
  `scripts/rattle-prove.sh` then does the rest: `contracts` for
  `core os access heap global alloc std`, then `theorem` per module.
- The proved steps only work from one root, because a `.rts` records its inputs
  by relative path and is refused as stale when they stop resolving. The script
  builds `build/proof/tree` with a symlink per crate and runs everything there.
- `theorem` takes the crate's specs as `--spec NAME=PATH` and its proofs as
  `--antt NAME=PATH`; swapping them silently gives an empty proof file.
  `--only MODULE` limits the proof to that module's call closure, which is how a
  module-sized result is obtained; `--trial` reports without writing a theorem.
- `#![targets("x86_64-linux")]` is needed in `rattle/src/main.rt` for any
  arithmetic goal, otherwise `usize` may be 32 bits and `add-allowed` fails.
- A foreign `fn` needs a contract or the prover refuses every caller: `safe` in
  the `unsafe extern "C"` block, or `requires { ... }`. `rattle/src/os.rt` gives
  `kill` and `signal` `safe` and the other four `requires { ⊤ }`, which took the
  whole-crate report from "6 foreign functions block a verdict" to "0".
- No function withholds a verdict any more: all twenty-three modules pass and
  `theorem` with no `--trial` writes the whole-crate theorem. `spawn::spawn_capture`
  had eight goals; the seven loop goals are answered at the end of
  `proofs/Lib.antt` with `f known = grind_qf` over the `-goal` type the compiler
  names, and the eighth is the by-hand statement
  `spawn-spawn_capture-address-of-status`, proved in `proofs/Statements.antt`.
- A by-hand proof is a *script*, and the library's `&raw mut` examples are the
  template (`compiler/proving/proof-terms/tests/examples/resources/hands/`):
  `obtain` the slot's `exists` to name its value, `points_place` to make
  `IsPlace`, `addressing_raw refl refl (as_raw (place_non_null is_place))` for
  the statement, `scalar_in` for the new pointer's `own`, `arriving` to close the
  cut. Four things bite, in order: the file must be its own module (`pub mod
  Statements` in `proofs/Lib.antt`, then `pub from
  Rattle.buddy.crate.proofs.Statements use …`); a subject that names hidden
  instances needs them bound (`iter-mapping-Map-read-Hidden` from
  `Rattle.core.contracts`, `string-String-read-Hidden` from
  `Rattle.std.contracts`); the library's lemmas find `the_machine`,
  `the_declarations` and `the_logic` only when they are imported by name; and a
  hypothesis name is a `needs` definition that takes `{𝓁}`, so write
  `obtain (spawn-spawn_capture-hypothesis-status {𝓁}) itself`.
- Prefer `&raw mut place` over `&mut place` when a raw pointer is what the call
  wants. The coercion reborrows, so the MIR becomes `&raw mut (*_300)` — a raw
  pointer to a place behind a reference, whose proof needs the borrow opened.
  `&raw mut` is one statement on a local the frame owns, and the library has a
  script for it.
- `scripts/rattle-prove.sh` runs `theorem` for every module of `main.rt`, so the
  summary leaves none unattempted. `docs/06-verification.md` §5.1 has the
  results, including the overflow the prover found in `tokens::estimate_tokens`.
- `scripts/rattle-test.sh` runs the 114 tests as Rattle's own machine code, one
  process per test; `scripts/rustc-check.sh --test` is the mirror and needs
  `cargo`, which this container does not always have.
