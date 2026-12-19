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

See [08a-microbench.md](08a-microbench.md) for the current table. The last
generated run, at 200 iterations with the mirror as the only port binary
present:

| measurement | original (Node) ms | mirror ms | ratio (mirror/node) |
|---|---|---|---|
| protocol parse | 9.365 | 1.417 | 0.15 |
| policy decide | 2.850 | 0.294 | 0.10 |
| glob match | 0.383 | 0.095 | 0.25 |
| diff parse+apply | 2.121 | 0.164 | 0.08 |
| edit tool (read+write) | 425.193 | 71.746 | 0.17 |
| file write+read | 11.124 | 12.693 | 1.14 |
| shell spawn | 8.651 | 8.415 | 0.97 |
| startup (median) | 196.844 | 1.509 | 0.01 |
| peak RSS (bench run) | 76,228 kB | 2,692 kB | — |

These are mirror numbers. They say the port's algorithms and its process model
are cheaper than the original's — a 1.5 ms startup against 197 ms is the
compiled-versus-interpreted gap, not a Rattle achievement. No native column
exists yet; see `docs/11-native-build.md` for where the compiler build stands.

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
