# Benchmark report

Generated 2026-12-19T05:56:46.955Z on linux/x64, 4 vCPU, 15990 MiB RAM.

Iterations per benchmark: 300. Node: v24.22.3. Each timed metric is the best of 3 runs.

| measurement | original (Node) ms | rattle ms | ratio (rattle/node) |
|---|---|---|---|
| protocol parse | 10.126 | 1.349 | 0.13 |
| policy decide | 3.954 | 0.255 | 0.06 |
| glob match | 0.255 | 0.092 | 0.36 |
| diff parse+apply | 2.26 | 0.126 | 0.06 |
| edit tool (read+write) | 494.148 | 105.265 | 0.21 |
| file write+read | 16.611 | 18.559 | 1.12 |
| shell spawn | 8.075 | 7.552 | 0.94 |
| startup (median) | 158.908 | 1.159 | 0.01 |
| peak RSS (bench run) | 75464 kB | 2580 | — |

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
| shell spawn | 3 x `git status` | 3 x `git status` through the vetted runner |
| startup | 7 x `node src/index.js --version`, median | 7 x `buddy --version`, median |
| peak RSS | `VmHWM` of `bench_original.mjs 200` | `VmHWM` of `buddy bench 200` |

The protocol corpus ends with a prose reply that must fail cleanly; a
clean failure counts as a pass on both sides, so `protocol_ok` means the
same thing in both columns.

## Provenance of the rattle column

Binary measured: `/tmp/buddy-rustc-check/target/release/buddy-mirror`.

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
## Raw reports

```json
{
  "node": {
    "implementation": "node",
    "node": "v24.22.3",
    "iterations": 300,
    "protocol_ms": 10.126,
    "protocol_ok": 1800,
    "protocol_failed": 0,
    "policy_ms": 3.954,
    "policy_allowed": 300,
    "diff_ms": 2.26,
    "edit_ms": 494.148,
    "glob_ms": 0.255,
    "glob_hits": 300,
    "fs_ms": 16.611,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 8.075,
    "shell_runs": 3,
    "startup_ms_median": 158.908,
    "startup_ms_min": 154.554,
    "startup_ms_max": 189.499,
    "peak_rss_kb": 75464
  },
  "rattle": {
    "implementation": "rattle",
    "iterations": 300,
    "protocol_ms": 1.349,
    "protocol_ok": 1800,
    "protocol_failed": 0,
    "policy_ms": 0.255,
    "policy_allowed": 300,
    "diff_ms": 0.126,
    "glob_ms": 0.092,
    "glob_hits": 300,
    "edit_ms": 105.265,
    "fs_ms": 18.559,
    "fs_files": 300,
    "fs_bytes": 76800,
    "shell_ms": 7.552,
    "shell_runs": 3,
    "plan_ms": 0.114,
    "tokens_ms": 0,
    "tokens_total": 27900,
    "startup_ms_median": 1.159,
    "startup_ms_min": 1.014,
    "startup_ms_max": 2.135,
    "peak_rss_kb": 2580
  }
}
```
