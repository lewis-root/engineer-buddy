# Benchmark report

Generated 2026-12-19T14:30:03.369Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 200. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 2.44 1.57 0.72.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | ratio (mirror/node) |
|---|---|---|---|
| protocol parse | 9.365 | 1.417 | 0.15 |
| policy decide | 2.85 | 0.294 | 0.10 |
| glob match | 0.383 | 0.095 | 0.25 |
| diff parse+apply | 2.121 | 0.164 | 0.08 |
| edit tool (read+write) | 425.193 | 71.746 | 0.17 |
| file write+read | 11.124 | 12.693 | 1.14 |
| shell spawn | 8.651 | 8.415 | 0.97 |
| startup (median) | 196.844 | 1.509 | 0.01 |
| peak RSS (bench run) | 76228 kB | 2692 kB | — |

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
    "iterations": 200,
    "protocol_ms": 9.365,
    "protocol_ok": 1200,
    "protocol_failed": 0,
    "policy_ms": 2.85,
    "policy_allowed": 200,
    "diff_ms": 2.121,
    "edit_ms": 425.193,
    "glob_ms": 0.383,
    "glob_hits": 200,
    "fs_ms": 11.124,
    "fs_files": 200,
    "fs_bytes": 51200,
    "shell_ms": 8.651,
    "shell_runs": 3,
    "startup_ms_median": 196.844,
    "startup_ms_min": 190.574,
    "startup_ms_max": 219.41,
    "peak_rss_kb": 76228
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 200,
        "protocol_ms": 1.417,
        "protocol_ok": 1200,
        "protocol_failed": 0,
        "policy_ms": 0.294,
        "policy_allowed": 200,
        "diff_ms": 0.164,
        "glob_ms": 0.095,
        "glob_hits": 200,
        "edit_ms": 71.746,
        "fs_ms": 12.693,
        "fs_files": 200,
        "fs_bytes": 51200,
        "shell_ms": 8.415,
        "shell_runs": 3,
        "plan_ms": 0.075,
        "tokens_ms": 0,
        "tokens_total": 18600,
        "startup_ms_median": 1.509,
        "startup_ms_min": 1.226,
        "startup_ms_max": 3.101,
        "peak_rss_kb": 2692
      }
    }
  ]
}
```
