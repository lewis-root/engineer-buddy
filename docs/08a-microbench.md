# Benchmark report

Generated 2026-12-20T04:44:16.505Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 1.03 0.70 0.71.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | native ms | ratio (mirror/node) | ratio (native/node) |
|---|---|---|---|---|---|
| protocol parse | 54.798 | 8.984 | 10.089 | 0.16 | 0.18 |
| policy decide | 9.647 | 1.587 | 2.096 | 0.16 | 0.22 |
| glob match | 1.452 | 0.555 | 0.699 | 0.38 | 0.48 |
| diff parse+apply | 6.503 | 0.87 | 1.206 | 0.13 | 0.19 |
| edit tool (read+write) | 3199.11 | 594.136 | 559.661 | 0.19 | 0.17 |
| file write+read | 16.737 | 15.538 | 15.054 | 0.93 | 0.90 |
| shell spawn | 6.854 | 6.558 | 6.568 | 0.96 | 0.96 |
| startup (median) | 149.403 | 0.934 | 1.122 | 0.01 | 0.01 |
| peak RSS (bench run) | 75832 kB | 2660 kB | 2172 kB | — | — |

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
    "protocol_ms": 54.798,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 9.647,
    "policy_allowed": 2000,
    "diff_ms": 6.503,
    "edit_ms": 3199.11,
    "glob_ms": 1.452,
    "glob_hits": 2000,
    "fs_ms": 16.737,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 6.854,
    "shell_runs": 3,
    "startup_ms_median": 149.403,
    "startup_ms_min": 146.007,
    "startup_ms_max": 153.342,
    "peak_rss_kb": 75832
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 8.984,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 1.587,
        "policy_allowed": 2000,
        "diff_ms": 0.87,
        "glob_ms": 0.555,
        "glob_hits": 2000,
        "edit_ms": 594.136,
        "fs_ms": 15.538,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.558,
        "shell_runs": 3,
        "plan_ms": 0.449,
        "tokens_ms": 0,
        "tokens_total": 186000,
        "startup_ms_median": 0.934,
        "startup_ms_min": 0.889,
        "startup_ms_max": 1.212,
        "peak_rss_kb": 2660
      }
    },
    {
      "name": "native",
      "kind": "native",
      "binary": "/workspace/project/build/native/buddy",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 10.089,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 2.096,
        "policy_allowed": 2000,
        "diff_ms": 1.206,
        "glob_ms": 0.699,
        "glob_hits": 2000,
        "edit_ms": 559.661,
        "fs_ms": 15.054,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.568,
        "shell_runs": 3,
        "plan_ms": 0.433,
        "tokens_ms": 0.01,
        "tokens_total": 186000,
        "startup_ms_median": 1.122,
        "startup_ms_min": 0.956,
        "startup_ms_max": 1.216,
        "peak_rss_kb": 2172
      }
    }
  ]
}
```
