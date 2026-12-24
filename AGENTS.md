# AGENTS.md

Repository memory for Buddy Code. The project has two languages and one
reference implementation.

## Layout

| Path | What it is |
|---|---|
| `core/src/*.rt` | Rattle agent core: one module per subsystem. |
| `core/proofs/`, `core/specs/` | Rattle proofs and specifications. |
| `core/BUILD.bazel`, `core/MODULE.bazel` | Optional Bazel build; `scripts/rattle-native.sh` is canonical. |
| `net/` | Rust `buddy-net` TLS helper; contract and results in `net/README.md`. |
| `reference/` | JavaScript implementation, tests, assets and scripts. Unchanged. |
| `tests/` | Cross-implementation harness plus `tests/rattle-harness/`. |
| `bench/` | Microbenchmarks and JS-vs-Rattle-vs-net comparison. |
| `scripts/` | Rattle build/test/prove scripts and `scripts/net-test.sh`. |
| `docs/` | Current two-language documents; JS history is in `reference/docs/`. |

## Commands

```bash
scripts/rattle-native.sh --compiler /workspace/rattle-src/rattle/build/stage4/rattle
scripts/rattle-test.sh                 # Rattle #[test] functions
scripts/rattle-prove.sh --full         # contracts + theorem per module + whole crate
node tests/cli-surface.mjs "$PWD/build/native/buddy"
node tests/e2e_loop.mjs "$PWD/build/native/buddy"
node tests/e2e_loop.mjs "$PWD/build/native/buddy" --signals
npm --prefix reference run test:ci      # JavaScript reference suite
scripts/net-test.sh                    # buddy-net build + 19 TLS/stream checks
cd net && cargo build --release --locked
```

Rust 1.100.1 is installed. `scripts/rustc-check.sh --test` passes **115**
tests after preprocessing Rattle contracts, `#[never_panics]`, `#[targets]`,
the `Model` impl and the `std::os::linux` shim. The mirror is a type check, not
a proof.

## Status

- The Rattle executable is **unproved** because it calls the six foreign
  declarations in `core/src/os.rt`. Every Rattle module theorem is **proved**.
- Pre-move baseline: 115 Rattle tests pass; 23/23 module theorems proved;
  CLI 16/16; e2e 12/12 (14/14 with signals); JavaScript 1,878 pass, 0 fail,
  11 skipped. See `docs/baseline.md`.
- No new Rattle axioms. The six `os.rt` declarations are the whole boundary.
- `reference/` is the behavioural oracle; it is not a runtime dependency of
  the core. JS-only features (sessions, LSP, MCP, background shells, browser,
  containers, database, notebook, vision, voice, git/gh, subagents,
  supervisor, serve/channels, terminal UI, and the 30 toolchain tools) are not
  ported.
- `original/` was deleted after confirming 0 files existed only there. Its 16
  `src` differences were 14 modified files plus `language.js` and
  `linguist-rt.json`; the current `reference/src` is the oracle.

## buddy-net rules

`net/` owns TLS. It binds loopback only, verifies chain and hostname, allows
only configured gateway hosts and port 443 by default, follows no redirects,
ignores `HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`/`NO_PROXY`, and never logs
headers, bodies or tokens. It streams responses so SSE works. `scripts/net-test.sh`
passes 19/19; idle/peak RSS measured at about 3.7/4.8 MiB. No DuckAI adapter.

## Notes

- `stash@{0}` holds the superseded OpenSSL-proxy draft. Keep it until step 4
  passes.
- `build/` is ignored; baseline logs live in `build/baseline/`.
