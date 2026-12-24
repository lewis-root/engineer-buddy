<!-- Merge note: this file was `README.md` in the standalone Rattle repository.
     In the merged repository the original JavaScript implementation also lives at
     the repository root, and this port's config is `core/buddy.config.json`.
     Nothing below this block was changed by the merge. -->

> **Where this file sits.** This is the README of the standalone Rattle port. The
> merge into `main` kept it under the name `README.md` so the original
> project's `README.md` stays intact. Two things differ from the standalone tree:
> the original implementation is now also at the repository root (the `reference/`
> directory below is the byte-identical copy the port was developed against), and
> the port's configuration file is `core/buddy.config.json` — run the binary with
> `BUDDY_CONFIG=core/buddy.config.json` to pick it up.

# Buddy Code — two implementations

Buddy Code is a keyless terminal coding agent: a bounded ReAct loop that asks a
model for one JSON step at a time, runs a tool, feeds back the observation, and
stops when the model says it is done. This repository holds two independent
implementations of it.

| | Directory | Language | How it runs |
|---|---|---|---|
| **Buddy Code Original** | `reference/` | JavaScript, Node 20+, zero npm dependencies | `node reference/src/index.js` |
| **Buddy Code Rattle** | `core/` | Rattle (Anthropic's Rust-like dependently-typed language) | `scripts/rattle-native.sh` → `build/native/buddy` |

The original is the reference: it is vendored here **unmodified**, at upstream
commit `d69162f` (`lewiseinstein15-Tech/engineer-buddy` v0.78.0), with its own
git history stripped. Nothing in this repository patches, wraps or replaces it.
The port is a separate program that shares no code with it.

## Status, in one paragraph

The port is complete for the deterministic core — protocol parsing, the agent
loop, the gateway router, the permission engine, the shell policy, the tool
layer, the diff engine, the plan model, the REPL and the CLI — and HTTPS
gateways work through the Rust `buddy-net` helper. It is **not** complete for
LSP, MCP, background shells, browser, containers, session store and subagents. It **compiles natively with the
Rattle compiler**: `build/native/buddy` is an 831 kB binary produced by
`build/stage4/rattle` — the compiler's own O3 build, itself built by stage 3,
by stage 2, by the stage-1 bootstrap — with no `rustc` in the loop. It passes
the CLI surface suite (16/16), the end-to-end agent loop against a scripted
model (12/12, 14/14 with the signal tests), and a three-turn coding task in
**4 ms against the original's 278 ms** with model latency removed.

On an idle host the Rattle build is 2-5x faster than Node on parsing, policy,
globbing and diffing, within 1.1-1.45x of `rustc -O` on the same sources, 179x
faster to start (0.86 ms against 155 ms) and 35x smaller in memory (2.2 MB
against 76 MB); it compiles from source in 1.92 s cold, 0.27 s warm. It is also
13 tools and one alias against 78, and 11 slash commands plus `!cmd` and
`#note` against 38. Eighteen of the crate's
twenty-three modules carry theorems the prover checked — `text`, `json`, `diff`,
`protocol`, `config`, `brain`, `policy`, `tokens`, `paths`, `approval`, `tools`,
`agent`, `plan`, `harness`, `shell`, `signals`, `http`, `os` — and eleven
functions carry a proved `#[never_panics]`. Every function of the crate now has
a proof: `theorem` writes the whole-crate theorem for all of them at once (48 MB,
25 s), and one statement — `waitpid(pid, &raw mut status, 0)` — is proved by hand
in `proofs/Statements.antt`. The *executable* still has no verdict, because a
verdict links the theorems of the seven crates below as well, and `os.rt`'s six
`extern "C"` declarations need an `--axiom` list; so a proved build is still
refused with `error: this step's executable has no verdict, so it needs
--unproved`.
`docs/11-native-build.md`, `docs/10-limitations.md` and `docs/08-benchmarks.md`
state exactly what was measured and what was not.

## Run the original

```bash
cd original
node src/index.js --version
node src/index.js                       # REPL
node src/index.js -p "summarise src/util.js"
node --test                             # its own test suite
```

## Build and run the port

```bash
# 1. The compiler (once; hours, then ~1.5 h for stages 2-4).
#    docs/11-native-build.md has the resume path and the stage-2->4 commands.
git clone https://github.com/anthropics/rattle /workspace/rattle-src
cd /workspace/rattle-src/rattle && ./bootstrap.sh

# 2. The agent, with an optimizing compiler (stage 2 or later).
cd /path/to/this/repo
scripts/rattle-native.sh --compiler /workspace/rattle-src/rattle/build/stage4/rattle
#    -> build/native/buddy (1.9 s cold, 0.27 s warm)
#    stage 1 also works, and emits unoptimized code: scripts/rattle-native.sh

# 3. Ask the prover (no Bazel; ~4 min cold, seconds warm).
scripts/rattle-prove.sh      # contracts for the libraries, then the crate's theorems

# 4. Talk to a model. Plain HTTP connects directly; HTTPS goes through
#    buddy-net (net/target/release/buddy-net) at net.proxyUrl.
cp core/buddy.config.json .
scripts/net-test.sh
build/native/buddy doctor
build/native/buddy capabilities      # the tool, command and skill registry as JSON
build/native/buddy -p "read core/src/json.rt and explain the parser"
```

`build.sh` is the older path: it drives `rattle build`, which needs a stage-2
compiler (the `build` step). While such a compiler is unavailable, the same
sources also build and test under the host Rust compiler, which is what the
mirror column of the benchmarks measures:

```bash
scripts/rattle-test.sh                # 121 passed; 0 failed
scripts/rustc-check.sh --release     # -> build/buddy-rustc
```

## Tests

```bash
node tests/e2e_loop.mjs build/native/buddy           # 12/12: the whole loop, Rattle binary
node tests/e2e_loop.mjs build/native/buddy --signals # 14/14: plus Ctrl+C
node tests/cli-surface.mjs build/native/buddy        # 16/16: CLI and safety parity
node tests/e2e_loop.mjs build/buddy-rustc            # the same, through the rustc mirror
node bench/live_tasks.mjs                            # 4 tasks x 2 implementations, live model
```

## Benchmarks

```bash
node bench/bench_original.mjs 2000    # the original
build/native/buddy bench 2000         # the port, as Rattle builds it (JSON on stdout)
build/buddy-rustc bench 2000          # the port through rustc -O, for comparison
node bench/compare.mjs 2000           # all three, writes docs/08a-microbench.md
```

`docs/08-benchmarks.md` is generated by that last command and carries its own
provenance section: which binary was measured, and what the numbers therefore
do and do not say.

## Documentation

| File | Contents |
|---|---|
| `docs/01-audit.md` | what the original is: modules, commands, dependencies, measured size |
| `docs/02-rattle-capabilities.md` | what Rattle can actually do, read from its sources |
| `docs/03-design.md` | module map, the decisions behind it, the verification plan |
| `docs/04-build.md` | building the toolchain and the agent |
| `docs/05-dependencies.md` | dependencies, the FFI surface, interoperability |
| `docs/06-verification.md` | what is checked, tested, proven — and what is none of those |
| `docs/07-testing.md` | the test suite, module by module |
| `docs/08-benchmarks.md` | original vs port, generated, with the gaps named |
| `docs/09-compatibility.md` | feature-by-feature compatibility matrix |
| `docs/10-limitations.md` | everything missing, blocked or unproven, and the order to fix it |
| `docs/11-native-build.md` | building the Rattle compiler here, and the exact native build chain |
| `docs/12-rattle-compatibility.md` | what the Rattle compiler accepts, against what the port uses |

## Layout

```
.
├── reference/            the Node implementation, unmodified
├── core/                the Rattle implementation
│   ├── src/             23 modules: the loop, the router, the tools, the policy
│   ├── specs/Lib.antt   the contract vocabulary (empty: the claims need none yet)
│   └── proofs/Lib.antt  the default tactic
├── net/                 buddy-net: the Rust TLS helper
├── bench/               microbenchmarks for both, and the comparison report
├── scripts/             rattle-native.sh (the Rattle build), rattle-test.sh (the 121
│                        tests), rattle-prove.sh (the prover), rustc-check.sh (the mirror)
├── build.sh             the stage-2 path: `rattle build`
└── docs/                ten documents, including the two honest ones
```
