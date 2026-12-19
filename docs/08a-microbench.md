# Benchmark report

Generated 2026-12-19T18:55:57.473Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 0.34 0.64 1.07.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | native ms | ratio (mirror/node) | ratio (native/node) |
|---|---|---|---|---|---|
| protocol parse | 52.318 | 8.895 | 9.994 | 0.17 | 0.19 |
| policy decide | 9.327 | 1.597 | 2.04 | 0.17 | 0.22 |
| glob match | 1.449 | 0.573 | 0.686 | 0.40 | 0.47 |
| diff parse+apply | 6.506 | 0.849 | 1.23 | 0.13 | 0.19 |
| edit tool (read+write) | 3202.532 | 724.965 | 696.841 | 0.23 | 0.22 |
| file write+read | 16.699 | 15.57 | 15.491 | 0.93 | 0.93 |
| shell spawn | 6.564 | 6.721 | 6.585 | 1.02 | 1.00 |
| startup (median) | 154.6 | 0.97 | 0.864 | 0.01 | 0.01 |
| peak RSS (bench run) | 76500 kB | 2752 kB | 2168 kB | — | — |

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
- **native**: `/workspace/project/build/s4/buddy` — compiled by the Rattle compiler. This is the only column that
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
    "protocol_ms": 52.318,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 9.327,
    "policy_allowed": 2000,
    "diff_ms": 6.506,
    "edit_ms": 3202.532,
    "glob_ms": 1.449,
    "glob_hits": 2000,
    "fs_ms": 16.699,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 6.564,
    "shell_runs": 3,
    "startup_ms_median": 154.6,
    "startup_ms_min": 150.153,
    "startup_ms_max": 163.593,
    "peak_rss_kb": 76500
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 8.895,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 1.597,
        "policy_allowed": 2000,
        "diff_ms": 0.849,
        "glob_ms": 0.573,
        "glob_hits": 2000,
        "edit_ms": 724.965,
        "fs_ms": 15.57,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.721,
        "shell_runs": 3,
        "plan_ms": 0.448,
        "tokens_ms": 0,
        "tokens_total": 186000,
        "startup_ms_median": 0.97,
        "startup_ms_min": 0.927,
        "startup_ms_max": 1.206,
        "peak_rss_kb": 2752
      }
    },
    {
      "name": "native",
      "kind": "native",
      "binary": "/workspace/project/build/s4/buddy",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 9.994,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 2.04,
        "policy_allowed": 2000,
        "diff_ms": 1.23,
        "glob_ms": 0.686,
        "glob_hits": 2000,
        "edit_ms": 696.841,
        "fs_ms": 15.491,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.585,
        "shell_runs": 3,
        "plan_ms": 0.44,
        "tokens_ms": 0.009,
        "tokens_total": 186000,
        "startup_ms_median": 0.864,
        "startup_ms_min": 0.84,
        "startup_ms_max": 1.154,
        "peak_rss_kb": 2168
      }
    }
  ]
}
```
