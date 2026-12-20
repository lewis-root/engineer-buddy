# Benchmark report

Generated 2026-12-20T03:13:53.290Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 2000. Node: v24.22.3. Each timed metric is the best of 3 runs. Load average at measurement: 0.84 0.80 0.50.

Both columns ran under the same load, in the same minute, on the same
machine, so the ratio is meaningful even where the absolute numbers are
not: a busy host inflates both sides, and process-spawning benchmarks
(`shell spawn`, `startup`) suffer most.

| measurement | original (Node) ms | mirror ms | native ms | ratio (mirror/node) | ratio (native/node) |
|---|---|---|---|---|---|
| protocol parse | 51.354 | 8.774 | 9.986 | 0.17 | 0.19 |
| policy decide | 10.047 | 1.569 | 2.122 | 0.16 | 0.21 |
| glob match | 1.333 | 0.583 | 0.756 | 0.44 | 0.57 |
| diff parse+apply | 6.746 | 0.861 | 1.217 | 0.13 | 0.18 |
| edit tool (read+write) | 3194.331 | 677.894 | 661.555 | 0.21 | 0.21 |
| file write+read | 16.191 | 15.664 | 15.396 | 0.97 | 0.95 |
| shell spawn | 6.382 | 6.59 | 6.628 | 1.03 | 1.04 |
| startup (median) | 149.735 | 0.914 | 0.849 | 0.01 | 0.01 |
| peak RSS (bench run) | 76680 kB | 2660 kB | 2168 kB | — | — |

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
    "protocol_ms": 51.354,
    "protocol_ok": 12000,
    "protocol_failed": 0,
    "policy_ms": 10.047,
    "policy_allowed": 2000,
    "diff_ms": 6.746,
    "edit_ms": 3194.331,
    "glob_ms": 1.333,
    "glob_hits": 2000,
    "fs_ms": 16.191,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 6.382,
    "shell_runs": 3,
    "startup_ms_median": 149.735,
    "startup_ms_min": 147.978,
    "startup_ms_max": 160.183,
    "peak_rss_kb": 76680
  },
  "ports": [
    {
      "name": "mirror",
      "kind": "mirror",
      "binary": "/workspace/project/build/buddy-rustc",
      "report": {
        "implementation": "rattle",
        "iterations": 2000,
        "protocol_ms": 8.774,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 1.569,
        "policy_allowed": 2000,
        "diff_ms": 0.861,
        "glob_ms": 0.583,
        "glob_hits": 2000,
        "edit_ms": 677.894,
        "fs_ms": 15.664,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.59,
        "shell_runs": 3,
        "plan_ms": 0.44,
        "tokens_ms": 0,
        "tokens_total": 186000,
        "startup_ms_median": 0.914,
        "startup_ms_min": 0.876,
        "startup_ms_max": 1.148,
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
        "protocol_ms": 9.986,
        "protocol_ok": 12000,
        "protocol_failed": 0,
        "policy_ms": 2.122,
        "policy_allowed": 2000,
        "diff_ms": 1.217,
        "glob_ms": 0.756,
        "glob_hits": 2000,
        "edit_ms": 661.555,
        "fs_ms": 15.396,
        "fs_files": 300,
        "fs_bytes": 76800,
        "shell_ms": 6.628,
        "shell_runs": 3,
        "plan_ms": 0.436,
        "tokens_ms": 0.01,
        "tokens_total": 186000,
        "startup_ms_median": 0.849,
        "startup_ms_min": 0.804,
        "startup_ms_max": 1.224,
        "peak_rss_kb": 2168
      }
    }
  ]
}
```
