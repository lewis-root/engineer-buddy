# Step 5 benchmark: original vs Rattle

Status: **partial**. Startup and the local-fake phase are complete. The real
phase was stopped by the provider's free-tier quota, so no real task has the requested
ten valid runs per side. The blocker and the partial
real numbers are reported below; no number is presented as a completed
ten-run result when it is not.

Generated 2026-12-24 on the same machine, same model, same task prompts and
same synthetic seed workspaces.

## Method

- Real model: `nvidia/nemotron-3.5-super-vl:free` through Kilo, one local
  HTTPS bridge used by both implementations.
- Local fake model: the scripted `fix-bug` policy from `tests/fake_model.mjs`.
- Task prompts and checks are the four tasks from `bench/live_tasks.mjs`:
  `fix-bug`, `add-function`, `write-test`, `rename-symbol`.
- Same `maxSteps` (12), `maxTokens` (2048), write/test permissions and seed
  files for both sides.
- Side order alternated on every repetition. The bridge serialises upstream
  calls, inserts a minimum gap and retries 429/5xx.
- Rattle ran `buddy` plus one `buddy-net`; its memory is the sum of the buddy
  tree and the buddy-net tree. The original ran Node without a helper.
- Peak RSS was sampled from `/proc` across the whole process tree every 1 ms,
  so child shell processes are included.
- Only synthetic files generated under `/tmp` were sent. No private code,
  API keys, environment values or credentials were sent.

## Startup (`--version`, 10 runs each)

| side | median ms | p95 ms | failures |
|---|---:|---:|---:|
| original (Node) | 152.248 | 158.367 | 0/10 |
| rattle (buddy) | 0.847 | 1.071 | 0/10 |

This is the `buddy` process's startup. `buddy-net` starts separately; its
startup is included in task wall time and in Rattle's memory figures, not in
this row.

## Local fake model (fix-bug, 10 runs each)

| side | pass | median ms | p95 ms | failures | peak RSS median kB | peak RSS max kB | tokens median | calls median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| original | 10/10 | 379.823 | 392.057 | 0 | 122,426 | 123,436 | 11,412 | 3 |
| rattle | 10/10 | 133.563 | 136.991 | 0 | 6,700 | 6,916 | 4,138 | 3 |

The fake model answers locally and immediately, so this isolates startup,
protocol parsing, tool dispatch, file operations and the loop. Rattle is
2.84x faster at the median, uses 18.3x less peak RSS and 2.76x fewer tokens,
with the same three model calls. The fake phase still uses the local HTTPS
bridge and Rattle still runs `buddy-net`; that is why Rattle is 133 ms here
rather than the few-millisecond direct-HTTP number in older microbenchmarks.

## Real phase: provider quota blocker

The free Kilo path returned HTTP 429 for both sides:

```json
{"error":{"code":"PROMOTION_MODEL_LIMIT_REACHED",
"message":"Sign up for free to continue and explore 500 other models. ... Or come back later."},
"error_type":"rate_limit_exceeded"}
```

This happened after the first task had produced some successful runs and
before later tasks could produce any. The bridge retried six times with
backoff; every retry returned 429. The `llm7` fallback was also exhausted
(`free token allowance`, retry after 50,544 s), and Pollinations reported a
45-second-per-network free limit and a 16,000-character prompt cap. No block
was bypassed and no alternate identity was used.

Consequences:

- `fix-bug`: 5 valid runs per side, 5 quota failures per side.
- `add-function`: 1 valid run per side from the probes below, 9 quota failures.
- `write-test`: 0 valid runs; all attempts hit the quota.
- `rename-symbol`: 0 valid runs; all attempts hit the quota.

### Valid real runs only (not a completed 10-run comparison)

| task | side | valid/10 | median ms | p95 ms | peak RSS median kB | tokens median | clean exits |
|---|---:|---:|---:|---:|---:|---:|---:|
| fix-bug | original | 5/10 | 22,366 | 44,777 | 161,260 | 29,838 | 5/5 |
| fix-bug | rattle | 5/10 | 9,777 | 35,956 | 6,708 | 5,894 | 4/5 |
| add-function | original | 1/10 | 21,203 | — | 154,368 | 25,063 | 1/1 |
| add-function | rattle | 1/10 | 8,451 | — | 6,784 | 6,004 | 1/1 |
| write-test | original | 0/10 | — | — | — | — | — |
| write-test | rattle | 0/10 | — | — | — | — | — |
| rename-symbol | original | 0/10 | — | — | — | — | — |
| rename-symbol | rattle | 0/10 | — | — | — | — | — |

The fix-bug row is the only one with enough valid runs for a median and p95.
Rattle's median was lower, but its p95 was close to the original's and one
Rattle run exited 1 with `protocol violation after repair: no JSON object
found` even though the file check passed. That is a real Rattle failure and is
not hidden. The add-function probes used the same model for both sides and both
passed; one run cannot support a median or p95 claim, so those columns are
dashes.

## What is worse

- Rattle did not produce ten valid real runs for any task because the provider
  quota was exhausted; this is a blocked experiment, not a Rattle regression.
- One Rattle fix-bug run exited 1 after a protocol violation while the file
  check passed; the original had no such exit in its five valid runs.
- Rattle's tool catalog is smaller than the original's. Both were given the
  same prompts and write/test permissions, but the tool menus are not
  byte-identical, so the real-model comparison is not a pure binary swap.
- Rattle's fake-phase median (133.6 ms) is slower than its old direct-HTTP
  microbenchmark (single-digit ms) because this run includes `buddy-net`, TLS
  to the bridge and process startup. It is still faster than Node here.

## Reproduce

```bash
# Startup + fake phase only (no model quota):
python3 bench/step5_benchmark.py --skip-real --fake-repeats 10

# Full run when the free quota is available:
BUDDY_STEP5_MODEL=nvidia/nemotron-3.5-super-vl:free \
  python3 bench/step5_benchmark.py --repeats 10 --fake-repeats 10
```

The raw records for the completed fake/startup run are in
`bench/step5-results.json`. Partial real-run logs are in
`bench/step5-real-partial.txt`.
