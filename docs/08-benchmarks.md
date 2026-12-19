# Benchmark report

Generated 2026-12-19T06:03:32.001Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 1.88 2.02 2.32.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | rattle ms | ratio (rattle/node) |
|---|---|---|---|
| protocol parse | 51.054 | 8.699 | 0.17 |
| policy decide | 13.926 | 1.621 | 0.12 |
| glob match | 1.799 | 0.582 | 0.32 |
| diff parse+apply | 6.577 | 0.802 | 0.12 |
| edit tool (read+write) | 3353.724 | 688.488 | 0.21 |
| file write+read | 17.453 | 15.592 | 0.89 |
| shell spawn | 7.059 | 7.226 | 1.02 |
| startup (median) | 158.895 | 1.004 | 0.01 |
| peak RSS (bench run) | 76368 kB | 2616 | — |

Ratio below 1 means the Rattle implementation is faster.

## How each number is produced

Both sides run the same workloads, in-process, with no shell in between:

| measurement | original | rattle |
|---|---|---|
| protocol parse | `extractJson` over a 6-item corpus x iterations | `protocol::extract_json` over the same corpus |
| policy decide | `evaluatePermission` twice per iteration | `Policy::decide` twice per iteration |
| glob match | `globMatch("docs/**", "docs/a/b.md")` | `policy::glob_match` on the same pair |
| diff parse+apply | `parseUnifiedDiff` + `renderDiffDigest` on a fixed 10-line patch | `parse_hunks` + `apply_hunks` on the same patch |
| edit tool | `LocalScope.replace` on an 80-line file, alternating find/replace | `fs_replace` through the dispatcher, same file and alternation |
| file write+read | 300 files of 256 bytes | the same 300 files |
| shell spawn | 3 x `git status` in a throwaway `git init` repo | the same |
| startup | 7 x `node src/index.js --version`, median | 7 x `buddy --version`, median |
| peak RSS | `VmHWM` of `bench_original.mjs 200` | `VmHWM` of `buddy bench 200` |

The protocol corpus ends with a prose reply that must fail cleanly; a
clean failure counts as a pass on both sides, so `protocol_ok` means the
same thing in both columns.

## Provenance of the rattle column

Binary measured: `/tmp/buddy-rustc-check/target/release/buddy-mirror`
(microbenchmarks) and the same binary for the live tasks, copied to
`build/buddy-rustc`.

**This report did not use the Rattle compiler.** The binary is the
host-Rust mirror of the same sources (`scripts/rustc-check.sh`, `cargo
build --release`): identical application logic, compiled by `rustc -O`
against the host standard library. It measures the design — the
allocation strategy, the parsers, the tool layer — and says nothing
about the quality of Rattle's code generation. Re-run with
`build/buddy` once the toolchain bootstrap finishes to replace this
column with the real thing.

## What the numbers do not say

- Compilation speed is not in this table. The Rattle bootstrap takes tens
  of minutes; `node` needs none. Nothing here supports a claim that
  Rattle compiles faster than anything.
- `edit tool` is dominated by file I/O on both sides; the difference is the
  freshness hashing the original does on every edit, not string work.
- These are microbenchmarks of the tool layer. They do not measure a
  coding task end to end, which is dominated by model latency.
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

## Raw reports

```json
{
  "node": {
    "implementation": "node",
    "node": "v24.22.3",
    "iterations": 2000,
    "protocol_ms": 51.054,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 13.926,
    "policy_allowed": 2000,
    "diff_ms": 6.577,
    "edit_ms": 3353.724,
    "glob_ms": 1.799,
    "glob_hits": 2000,
    "fs_ms": 17.453,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 7.059,
    "shell_runs": 3,
    "startup_ms_median": 158.895,
    "startup_ms_min": 153.364,
    "startup_ms_max": 173.166,
    "peak_rss_kb": 76368
  },
  "rattle": {
    "implementation": "rattle",
    "iterations": 2000,
    "protocol_ms": 8.699,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 1.621,
    "policy_allowed": 2000,
    "diff_ms": 0.802,
    "glob_ms": 0.582,
    "glob_hits": 2000,
    "edit_ms": 688.488,
    "fs_ms": 15.592,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 7.226,
    "shell_runs": 3,
    "plan_ms": 0.431,
    "tokens_ms": 0,
    "tokens_total": 186000,
    "startup_ms_median": 1.004,
    "startup_ms_min": 0.972,
    "startup_ms_max": 1.272,
    "peak_rss_kb": 2616
  }
}
```
