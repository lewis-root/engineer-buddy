# Buddy Code — two implementations

Buddy Code is a keyless terminal coding agent: a bounded ReAct loop that asks a
model for one JSON step at a time, runs a tool, feeds back the observation, and
stops when the model says it is done. This repository holds two independent
implementations of it.

| | Directory | Language | How it runs |
|---|---|---|---|
| **Buddy Code Original (JavaScript reference)** | `reference/` | JavaScript, Node 20+, zero npm dependencies | `node reference/src/index.js` |
| **Buddy Code Rattle** | `core/` | Rattle (Anthropic's Rust-like dependently-typed language) | `scripts/rattle-native.sh` → `build/native/buddy` |

The JavaScript implementation is the behavioural reference: it is vendored
here at upstream commit `d69162f` (`lewiseinstein15-Tech/engineer-buddy`
v0.78.0), with its own git history stripped. The Rattle port is a separate
program that shares no code with it.

## Status

The Rattle port covers the deterministic core: protocol parsing, the agent
loop, the gateway router, the permission engine, the shell policy, the tool
layer, the diff engine, the plan model, the REPL and the CLI. HTTPS gateways
work through the Rust `buddy-net` helper. It is **not** complete for LSP, MCP,
background shells, browser, containers, sessions and subagents; the next
section lists the gaps.

`build/native/buddy` is a 1.7 MB native binary produced by
`build/stage4/rattle` — the compiler's own O3 build, itself built by stage 3,
by stage 2, by the stage-1 bootstrap — with no `rustc` in the loop. The current
suite passes **129 Rattle tests**, **21 buddy-net tests**, **6 core → buddy-net
TLS checks**, **16/16 CLI checks**, **16/16 e2e checks with signals**, and
**1,878 JavaScript-reference tests with 11 skipped**.

Every one of the crate's **23 module theorems** is proved, and **13 functions**
carry a proved `#[never_panics]`. The *executable* still has no verdict: a
verdict links the theorems of the seven crates below as well, and `os.rt`'s
six `extern "C"` declarations need an `--axiom` list. A proved build is still
refused with `error: this step's executable has no verdict, so it needs
--unproved`. `docs/06-verification.md`, `docs/10-limitations.md` and
`docs/11-native-build.md` state exactly what was proven, tested and measured.

## Screenshots

These are actual Xvfb/xterm window captures, not terminal renderings made from
saved text. The windows were 80 columns wide with DejaVu Sans Mono at 16-18pt.
No credentials, private paths, or private code are shown. The Rattle binary is
`build/native/buddy`; the TLS helper is `net/target/release/buddy-net`.

### Startup

![Rattle startup from a real xterm window](docs/screenshots/rattle-startup.png)

### A live coding task

![Rattle coding task: list, failed probe, two writes, tests, final answer](docs/screenshots/rattle-coding-task.png)

The task used a live keyless gateway and real tools. The initial failed
`fs_list` happened because `src/` did not exist yet; it is left in the image
rather than hidden. The Rattle step display now retains and shows the complete
test observation, so all four tests and the summary are visible.

### Benchmark

Measured with `build/native/buddy bench 2000` on the same host. Times are
aggregate for the work performed, not per item.

| Workload | Work performed | Measured | Result |
|---|---:|---:|---|
| Protocol parsing | 12,000 frames | 130.5 ms | 12,000 ok; 0 failed |
| Permission policy | 2,000 checks | 36.1 ms | 2,000 allowed |
| Diff | 2,000 hunks | 11.8 ms | round-trip |
| Glob | 2,000 globs | 16.4 ms | 2,000 hits |
| Edit | 2,000 edits | 651.1 ms | complete |
| File operations | 300 files / 76,800 bytes | 15.8 ms | complete |
| Shell | 3 runs | 7.5 ms | complete |
| Plan | 2,000 plans | 3.7 ms | complete |
| Token estimate | 186,000 tokens | 0.21 ms | complete |

This is an in-process benchmark, not a model-latency benchmark.

### Tests

![Rattle and buddy-net test results](docs/screenshots/rattle-tests.png)

The image shows the complete 129-test Rattle suite output, the buddy-net
loopback TLS suite, and the core → buddy-net → local TLS checks.

## What Rattle cannot do yet

The current binary exposes **14 tools** (including the `fs_edit` alias) against
the reference's larger catalogue. The main missing areas are:

- **Tools and integrations:** background shells and PTYs, git/gh/GitLab,
  LSP tools, browser/computer/web search, subagents and plan mode, MCP, cloud,
  containers, database, notebooks, vision, voice, and the 30 toolchain tools.
- **CLI:** most of the reference's subcommands are absent: `models`,
  `providers`, `discover`, `self-audit`, `toolsmith`, `watch`, `update`,
  `supervise`, `serve`, `channel`, `goals`, `lessons`, `import`, `telemetry`,
  `notebook`, `voice`, `mcp-serve`, `pr-review`, `fix-issue`, `dep-audit`,
  `triage`, and `release-notes`.
- **Sessions and agent orchestration:** JSONL sessions, resume, replay, time
  travel, worktrees, supervisor, subagents, and the plan → focused-turn →
  verify orchestrator.
- **Presentation:** the rich TUI, markdown/vim/diff views, and the full slash
  command set. Rattle has 11 slash commands plus `!cmd` and `#note`; the
  reference has 38 commands.
- **Verification boundary:** module theorems are proved, but the executable
  remains unproved at the six foreign declarations in `core/src/os.rt`.
- **HTTPS:** the core intentionally remains HTTP-only. `net/` is the separate
  Rust TLS boundary; direct `https://` in `http.rt` is refused.

`docs/09-compatibility.md` and `docs/10-limitations.md` carry the complete,
feature-by-feature list.

## Run the JavaScript reference

```bash
cd reference
node src/index.js --version
node src/index.js                       # REPL
node src/index.js -p "summarise src/util.js"
npm run test:ci                         # current JavaScript-reference suite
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
scripts/rattle-test.sh                # 129 passed; 0 failed
scripts/rustc-check.sh --release     # -> build/buddy-rustc
```

## Tests

```bash
node tests/e2e_loop.mjs build/native/buddy           # 16/16: the whole loop, Rattle binary
node tests/e2e_loop.mjs build/native/buddy --signals # 16/16: plus Ctrl+C
node tests/cli-surface.mjs build/native/buddy        # 16/16: CLI and safety parity
npm --prefix reference run test:ci                   # 1,878 pass, 11 skipped: JavaScript reference
scripts/net-test.sh                                  # 21/21: buddy-net TLS tests
scripts/core-net-test.sh                             # 6/6: core -> buddy-net -> TLS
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
├── scripts/             rattle-native.sh (the Rattle build), rattle-test.sh (the 129
│                        tests), rattle-prove.sh (the prover), rustc-check.sh (the mirror)
├── build.sh             the stage-2 path: `rattle build`
└── docs/                build, test, proof, compatibility and limitation records
```
