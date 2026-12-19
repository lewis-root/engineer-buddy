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
scripts/rustc-check.sh --test        # 108 tests (mirror, rustc)
scripts/rustc-check.sh --release     # -> build/buddy-rustc
node tests/e2e_loop.mjs build/buddy-rustc                     # 12/12
node tests/e2e_loop.mjs build/buddy-rustc --approval --signals # 17/17
node tests/cli-surface.mjs build/buddy-rustc                  # 16/16
BUDDY_RATTLE_BIN=$(pwd)/build/buddy-rustc node bench/live_tasks.mjs  # live model, slow
```

## Rules that keep this honest

- The Rattle compiler has never built this crate here (see `docs/10-limitations.md`
  §1). Every number comes from the rustc mirror and is labelled as such. Do not
  claim Rattle codegen results.
- `spawn.rt`, `signals.rt` and `approval.rt` are FFI or pointer-cast modules;
  they are outside the proofs and marked unproved.
- Docs distinguish **Tested** (a test exercises it), **Proved** (a theorem in
  `06-verification.md` establishes it) and **Not ported**. Keep that split.

## Gotchas

- `bash scripts/rustc-check.sh` regenerates `/tmp/buddy-rustc-check` from
  `rattle/src`; running `cargo` there directly measures stale sources.
- `tests/fake_model.mjs` returns OpenAI or Ollama bodies depending on the path;
  `delayMs` simulates a slow model for the Ctrl+C test.
- The REPL reads stdin line by line, and the approval prompt reads the *next*
  line: in a piped session, write the command, then `y`, then `/exit`.
