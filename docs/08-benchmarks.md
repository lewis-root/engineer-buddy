# Benchmark report

Three targets, measured separately and never conflated:

| Target | Binary | Compiled by | What a number about it means |
|---|---|---|---|
| **A — original** | `original/src/index.js` | Node 24 | the shipped implementation |
| **B — mirror** | `build/buddy-rustc` | `rustc -O` | the port's *design*, on Rust's codegen, linker and std |
| **C — native** | `build/native/buddy` | the Rattle compiler | the port as Rattle actually builds it |

B exists because it isolates the port's own work from the compiler's. It is an
intermediate reference, not a Rattle result: when a mirror number and a native
number disagree, the difference is the compiler, and nothing else. Only C may
be described as Rattle performance.

`bench/compare.mjs` measures whichever of B and C exist and labels each column
with its provenance. Its output is `docs/08a-microbench.md`, regenerated on
every run. This page keeps the analysis and the live-model results.

## Microbenchmarks (generated)

See [08a-microbench.md](08a-microbench.md) for the current table and the method.
The run of 2026-12-19T17:36Z had all three targets present, 2,000 iterations,
load average 0.98:

| measurement | original (Node) ms | mirror (rustc -O) ms | native (Rattle) ms | native/node |
|---|---|---|---|---|
| protocol parse | 49.583 | 8.886 | 196.264 | 3.96 |
| policy decide | 10.366 | 1.569 | 63.014 | 6.08 |
| glob match | 1.571 | 0.577 | 21.613 | 13.76 |
| diff parse+apply | 5.458 | 0.878 | 26.124 | 4.79 |
| edit tool (read+write) | 3198.211 | 727.861 | 674.988 | 0.21 |
| file write+read | 16.246 | 15.454 | 17.625 | 1.08 |
| shell spawn | 6.230 | 6.599 | 6.738 | 1.08 |
| startup (median) | 150.276 | 0.906 | 1.572 | 0.01 |
| peak RSS (bench run) | 76,560 kB | 2,652 kB | 3,488 kB | — |

### What this says about Rattle

The two port columns are the same sources. Their disagreement is the compiler,
and it is large:

- **Startup and memory are Rattle's wins, and they are real.** 1.6 ms to
  `--version` against Node's 150 ms, 3.5 MB resident against 76 MB. A CLI that
  starts in milliseconds is a different product from one that starts in a
  sixth of a second; this is the compiled-binary effect, and it does not depend
  on which compiler produced the binary.
- **Pure computation is 4x to 14x slower than Node, and 5x to 23x slower than
  the same code through `rustc -O`.** Protocol parsing (196 ms vs 8.9 ms),
  policy decisions (63 ms vs 1.6 ms), glob matching (21.6 ms vs 0.6 ms), diff
  application (26 ms vs 0.9 ms) all land in the same place. This is not a
  property of the source: it is the stage-1 **baseline** generator, which the
  compiler's own usage text describes as "for bootstrapping and testing the
  compiler". It does not inline, does not keep values in registers, and emits
  a call for every bounds check.
- **I/O-bound work is at parity or better.** The edit tool is *faster* than
  Node (675 ms vs 3,198 ms) because the port does not re-hash the file on every
  edit; file write+read and shell spawn are within 8%, which is noise on a busy
  host. For a coding agent, most wall time is model latency, then file I/O;
  compute is the smallest term.
- **Compilation speed is the number that did not go Rattle's way.** Same
  sources, same machine:

  | target | clean build | rebuild after one source change |
  |---|---|---|
  | original | none (interpreted) | none |
  | mirror | 2.8 s (`cargo build --release`) | 2.4 s |
  | native | 6 m 51 s | 18 s (library objects cached) |

  The 6 m 51 s is 3 m 58 s of library interfaces plus 2 m 35 s of library
  objects plus 18 s for the program; the compiler itself took about 4 hours to
  bootstrap first. A 10x compilation claim cannot be tested against stage 1,
  which is the deliberately slow reference compiler; the optimizing stages
  (2 and up) are the ones a claim would be about, and they are not built here
  (see `docs/11-native-build.md` §4).

### Reading the ratio column honestly

A ratio below 1 means the port is faster than the original. The native column
is below 1 on exactly one row, the edit tool, and that row is dominated by file
I/O. Anyone reading only this table would conclude that Rattle, as built here,
makes Buddy Code slower at computation and much faster at starting. That is the
finding, and it is not softened anywhere in this repository.

## End-to-end coding tasks (live model)

The microbenchmarks above isolate the tool layer. This section measures what a
user actually waits for: four real coding tasks, run through both
implementations, against the same model, in a fresh workspace each time, with
an objective check of the result afterwards.

Run: 2026-12-19T07:05Z, `node bench/live_tasks.mjs`. Model
`nvidia/nemotron-3-ultra-550b` via the keyless BlockRun relay, `maxSteps 12`,
`maxTokens 2048`, `permissions.defaultMode: allow` (the original ran with
`--yolo`, its equivalent gate). This run used the current port: harness, skills,
repo map and the approval gate all in place. Load average at the end: 3.66 3.78
2.90 — the machine was busy, which inflates every wall time by an unknown
amount and is the reason wall-time differences of a few percent mean nothing
here.

| task | original | rattle | original s | rattle s | original tok | rattle tok |
|---|---|---|---|---|---|---|
| fix-bug | pass | pass | 22.4 | 25.3 | 16,041 | 5,951 |
| add-function | pass | pass | 32.6 | 25.9 | 20,425 | 6,010 |
| write-test | pass | pass | 27.1 | 31.6 | 16,726 | 7,004 |
| rename-symbol | pass | pass | 53.0 | 59.1 | 34,058 | 15,458 |
| **total** | **4/4** | **4/4** | **135.0** | **141.9** | **87,250** | **34,423** |

Model calls: original 21, rattle 21 — identical turn counts this time.

What each task asked for, and how "pass" was decided:

| task | prompt | check |
|---|---|---|
| fix-bug | fix `add(a,b)` in `app.js` so it adds | the file contains `return a + b;` and no longer contains `return a - b;` |
| add-function | add `subtract(a,b)` to `math.js` without breaking `add` | both exports exist |
| write-test | write `calc.test.js` with `node:test` and make it pass | the file exists and tests both functions |
| rename-symbol | rename `calc` to `computeTotal` everywhere | the new name is exported and the old one is gone from source and test |

Reading the numbers honestly:

- **Both implementations completed every task**, 4/4 each, no retries. On this
  corpus the port is functionally equivalent, including the multi-file rename.
- **Tokens: the port used 2.5x fewer** (34.4k vs 87.3k) with the same number of
  model calls. The difference is prompt size, not cleverness: the original's
  first call carries ~15.7 kB of system prompt against the port's ~5.9 kB, and
  every later call carries the same gap. Cheaper prompts are the port's one
  unambiguous win in this table.
- **Wall time: the port was 5% slower in total** (141.9s vs 135.0s) and split
  the four tasks 2-2. Both implementations are waiting on the same model; the
  difference is model latency and machine load, not the binary. An earlier run
  of the same script (documented in git history) had the port 14% faster. Two
  runs pointing in opposite directions is the honest summary: **no measurable
  wall-time difference**.
- **What this does not show:** nothing about Rattle's code generation (the
  port's column is the host-rustc mirror), and nothing about long multi-file
  refactors where prompt size stops mattering and planning quality dominates.

Reproduce: `node bench/live_tasks.mjs` (needs network, `tests/model_proxy.mjs`,
and `BUDDY_RATTLE_BIN=$(pwd)/build/buddy-rustc`). Results land in
`bench/live-results.json`.
