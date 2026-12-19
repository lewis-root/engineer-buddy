# Benchmark report

Generated 2026-12-19T17:36:59.573Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 0.98 0.71 1.15.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | native ms | ratio (mirror/node) | ratio (native/node) |
|---|---|---|---|---|---|
| protocol parse | 49.583 | 8.886 | 196.264 | 0.18 | 3.96 |
| policy decide | 10.366 | 1.569 | 63.014 | 0.15 | 6.08 |
| glob match | 1.571 | 0.577 | 21.613 | 0.37 | 13.76 |
| diff parse+apply | 5.458 | 0.878 | 26.124 | 0.16 | 4.79 |
| edit tool (read+write) | 3198.211 | 727.861 | 674.988 | 0.23 | 0.21 |
| file write+read | 16.246 | 15.454 | 17.625 | 0.95 | 1.08 |
| shell spawn | 6.23 | 6.599 | 6.738 | 1.06 | 1.08 |
| startup (median) | 150.276 | 0.906 | 1.572 | 0.01 | 0.01 |
| peak RSS (bench run) | 76560 kB | 2652 kB | 3488 kB | — | — |

Ratio below 1 means the port is faster than the Node original.

`mirror` is the port compiled by rustc, `native` the port compiled by the
Rattle compiler. They are different binaries from different compilers; do not
read one as a statement about the other.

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

## Provenance of each port column

- **mirror**: `/workspace/project/build/buddy-rustc` — compiled by `rustc -O` from the same sources. It measures the
  design, not Rattle: the code generator, the linker and the standard library
  are Rust's.
- **native**: `/workspace/project/build/native/buddy` — compiled by the Rattle compiler. This is the only column that
  measures Rattle.

## What the numbers do not say

- Compilation speed is not in this table. The Rattle bootstrap takes tens
  of minutes; `node` needs none. Nothing here supports a claim that
  Rattle compiles faster than anything.
- `edit tool` is dominated by file I/O on both sides; the difference is the
  freshness hashing the original does on every edit, not string work.
- These are microbenchmarks of the tool layer. They do not measure a
  coding task end to end, which is dominated by model latency.
## Raw reports

```json
{
  "node": {
    "implementation": "node",
    "node": "v24.22.3",
    "iterations": 2000,
    "protocol_ms": 49.583,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 10.366,
    "policy_allowed": 2000,
    "diff_ms": 5.458,
    "edit_ms": 3198.211,
    "glob_ms": 1.571,
    "glob_hits": 2000,
    "fs_ms": 16.246,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 6.23,
    "shell_runs": 3,
    "startup_ms_median": 150.276,
    "startup_ms_min": 145.095,
    "startup_ms_max": 175.682,
    "peak_rss_kb": 76560
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 8.886,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 1.569,
        "policy_allowed": 2000,
        "diff_ms": 0.878,
        "glob_ms": 0.577,
        "glob_hits": 2000,
        "edit_ms": 727.861,
        "fs_ms": 15.454,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.599,
        "shell_runs": 3,
        "plan_ms": 0.464,
        "tokens_ms": 0,
        "tokens_total": 186000,
        "startup_ms_median": 0.906,
        "startup_ms_min": 0.899,
        "startup_ms_max": 1.115,
        "peak_rss_kb": 2652
      }
    },
    {
      "name": "native",
      "kind": "native",
      "binary": "/workspace/project/build/native/buddy",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 196.264,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 63.014,
        "policy_allowed": 2000,
        "diff_ms": 26.124,
        "glob_ms": 21.613,
        "glob_hits": 2000,
        "edit_ms": 674.988,
        "fs_ms": 17.625,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.738,
        "shell_runs": 3,
        "plan_ms": 10.506,
        "tokens_ms": 0.232,
        "tokens_total": 186000,
        "startup_ms_median": 1.572,
        "startup_ms_min": 1.542,
        "startup_ms_max": 1.827,
        "peak_rss_kb": 3488
      }
    }
  ]
}
```
