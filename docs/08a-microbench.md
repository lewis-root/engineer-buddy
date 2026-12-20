# Benchmark report

Generated 2026-12-20T03:33:09.767Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 0.66 0.98 0.84.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | native ms | ratio (mirror/node) | ratio (native/node) |
|---|---|---|---|---|---|
| protocol parse | 51.872 | 8.836 | 9.977 | 0.17 | 0.19 |
| policy decide | 9.69 | 1.598 | 2.068 | 0.16 | 0.21 |
| glob match | 1.475 | 0.574 | 0.697 | 0.39 | 0.47 |
| diff parse+apply | 5.786 | 0.853 | 1.21 | 0.15 | 0.21 |
| edit tool (read+write) | 3188.129 | 633.817 | 654.534 | 0.20 | 0.21 |
| file write+read | 17.086 | 15.483 | 15.247 | 0.91 | 0.89 |
| shell spawn | 6.311 | 6.625 | 6.62 | 1.05 | 1.05 |
| startup (median) | 150.818 | 1.01 | 0.842 | 0.01 | 0.01 |
| peak RSS (bench run) | 76520 kB | 2624 kB | 2168 kB | — | — |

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
    "protocol_ms": 51.872,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 9.69,
    "policy_allowed": 2000,
    "diff_ms": 5.786,
    "edit_ms": 3188.129,
    "glob_ms": 1.475,
    "glob_hits": 2000,
    "fs_ms": 17.086,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 6.311,
    "shell_runs": 3,
    "startup_ms_median": 150.818,
    "startup_ms_min": 147.129,
    "startup_ms_max": 152.853,
    "peak_rss_kb": 76520
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 8.836,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 1.598,
        "policy_allowed": 2000,
        "diff_ms": 0.853,
        "glob_ms": 0.574,
        "glob_hits": 2000,
        "edit_ms": 633.817,
        "fs_ms": 15.483,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.625,
        "shell_runs": 3,
        "plan_ms": 0.445,
        "tokens_ms": 0,
        "tokens_total": 186000,
        "startup_ms_median": 1.01,
        "startup_ms_min": 0.948,
        "startup_ms_max": 1.196,
        "peak_rss_kb": 2624
      }
    },
    {
      "name": "native",
      "kind": "native",
      "binary": "/workspace/project/build/native/buddy",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 9.977,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 2.068,
        "policy_allowed": 2000,
        "diff_ms": 1.21,
        "glob_ms": 0.697,
        "glob_hits": 2000,
        "edit_ms": 654.534,
        "fs_ms": 15.247,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.62,
        "shell_runs": 3,
        "plan_ms": 0.436,
        "tokens_ms": 0.01,
        "tokens_total": 186000,
        "startup_ms_median": 0.842,
        "startup_ms_min": 0.811,
        "startup_ms_max": 1.072,
        "peak_rss_kb": 2168
      }
    }
  ]
}
```
