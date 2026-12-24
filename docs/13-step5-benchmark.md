# Step 5 benchmark: original vs Rattle

Status: **partial real comparison; complete fake comparison.** The real-model
phase is blocked by the provider's free-tier quota. No number below is
presented as a completed ten-run real comparison.

Generated from this machine on 2026-12-24. The workspace is synthetic; every
task file is generated below `/tmp`. No private code, API key, authorization
header or environment value was sent to a model.

## Method

- Both sides used one local HTTPS bridge, the same task prompts, the same seed
  workspaces, `maxSteps=6`, `maxTokens=600`, and the same write/test
  permissions.
- The bridge forwarded real requests to Kilo and fake requests to a local
  scripted model. It serialised requests with a minimum gap and retried
  429/5xx responses without bypassing a limit.
- Side order alternated on each repetition. Rattle used `buddy-net`; its RSS is
  the buddy tree plus the buddy-net tree.
- Peak RSS was sampled from `/proc` for the whole process tree every 1 ms;
  child shells are included.
- Startup is `--version` to readiness, not a full interactive session.

Reproduce the completed local phase:

```bash
python3 bench/step5_benchmark.py --skip-real --fake-repeats 10
BUDDY_TOOL_ALLOW='fs_read,fs_write,fs_append,fs_replace,fs_edit,multi_edit,fs_list,fs_search,glob,bash,test,todo,skill' \
  node bench/fake_task_timing.mjs 10
```

## Startup (`--version`, 10 runs each)

| side | median ms | p95 ms | failures |
|---|---:|---:|---:|
| Original (Node) | 152.124 | 159.250 | 0/10 |
| Rattle (`buddy`) | 1.023 | 1.408 | 0/10 |

This is process startup only. It does not measure time to a usable interactive
session or the first model reply.

## Fake model, unfiltered original catalog

The fake phase used the `fix-bug` task and a scripted model that makes three
calls per run. It isolates startup, parsing, tool dispatch, file I/O and the
loop from network and model latency.

| side | pass | median ms | p95 ms | failures | peak RSS median kB | peak RSS max kB | tokens median | calls median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original (52 tools) | 10/10 | 379.823 | 392.057 | 0 | 122,426 | 123,436 | 11,412 | 3.0 |
| Rattle (14 tools) | 10/10 | 133.563 | 136.991 | 0 | 6,700 | 6,916 | 4,138 | 3.0 |

Rattle was 2.84x faster at the median, used 18.3x less peak RSS, and consumed
2.76x fewer tokens in this unfiltered comparison. The token difference is a
prompt-size difference, not a runtime speed property; see below.

## Fake model, JavaScript restricted to Rattle's tools

The JavaScript reference has 52 catalog tools; Rattle has 14. For the fair
menu comparison the original was run with `BUDDY_TOOL_ALLOW` set to the 13
actionable tools that both implementations expose:

`test, todo, fs_list, fs_read, fs_search, glob, fs_write, fs_replace,
fs_edit, multi_edit, fs_append, bash, skill`

Rattle additionally lists `say` in its menu; JavaScript handles `say` as a
special protocol terminator rather than a catalog tool. The menus are therefore
equivalent in the operations available, but not byte-identical.

| side | pass | median ms | p95 ms | failures | peak RSS median kB | peak RSS max kB | tokens median | calls median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Original (13 allowed) | 10/10 | 378.262 | 399.488 | 0 | 121,254 | 121,872 | 9,089 | 3.0 |
| Rattle (14 listed) | 10/10 | 136.413 | 137.190 | 0 | 7,682 | 7,848 | 4,138 | 3.0 |

With the same actionable menu, Rattle was 2.77x faster at the median, used
15.8x less peak RSS, and consumed 2.20x fewer prompt tokens. Both sides passed
10/10 with the same three model calls.

The `BUDDY_TOOL_ALLOW` hook was added in `reference/src/terminal/repl.js` for
this measurement. When unset, the original exposes its normal full catalog.

## Why tokens differed by 2.76x, then 2.20x

The fake model received three calls from each side. The completion replies are
identical; the difference is the prompt sent with each call.

| measurement | original | Rattle | ratio |
|---|---:|---:|---:|
| prompt bytes/run, full catalog | 47,386 | 17,193 | 2.756 |
| prompt tokens/run, full catalog | 11,412 | 4,138 | 2.758 |
| prompt bytes/run, equal menu | 37,759 | 17,193 | 2.196 |
| prompt tokens/run, equal menu | 9,089 | 4,138 | 2.196 |
| first system prompt, equal menu | 11,706 chars | 5,172 chars | 2.263 |

The full original prompt carries 52 tool descriptions plus a larger protocol
preamble (`why` field, plan protocol), a full environment block, and harness
guidance. Rattle carries 14 compact descriptions and a smaller protocol
preamble, then the shared harness/repo-map text. Restricting JavaScript to the
13 common tools removes most of the catalog difference, but the original still
has the longer descriptions, environment block and protocol text. The residual
2.20x is therefore prompt design, not a Rattle execution optimization.

Token counts are not evidence of 10x execution speed. The advertised Rattle
compilation target is a compile-time claim; these are runtime and prompt
measurements.

## Real-model phase and blocker

The real phase used `nvidia/nemotron-3.5-super-vl:free` through Kilo. After
some successful runs, Kilo returned HTTP 429 for both sides:

```json
{"code":"PROMOTION_MODEL_LIMIT_REACHED",
 "message":"Sign up for free to continue... Or come back later."}
```

The bridge retried six times with backoff; every retry returned 429. `llm7`
was also exhausted (`retry_after` 50,544 s), and Pollinations imposed a
45-second-per-network limit plus a 16,000-character prompt cap. I did not
bypass any limit or use another identity.

Valid runs obtained before the quota closed:

| task | side | valid/10 | median ms | p95 ms | peak RSS median kB | tokens median |
|---|---|---:|---:|---:|---:|---:|
| fix-bug | original | 5/10 | 22,366 | 44,777 | 161,260 | 29,838 |
| fix-bug | Rattle | 5/10 | 9,777 | 35,956 | 6,708 | 5,894 |
| add-function | original | 1/10 | 21,203 | — | 154,368 | 25,063 |
| add-function | Rattle | 1/10 | 8,451 | — | 6,784 | 6,004 |
| write-test | original | 0/10 | — | — | — | — |
| write-test | Rattle | 0/10 | — | — | — | — |
| rename-symbol | original | 0/10 | — | — | — | — |
| rename-symbol | Rattle | 0/10 | — | — | — | — |

One Rattle fix-bug run had `pass=True` in the file check but `exit=1`. That
is the protocol incident below, not a quota failure. The add-function rows have
one valid run each and do not support median/p95 claims.

## Protocol incident: `no JSON object found`

### Cause and exit status

The failing run edited `app.js` successfully, then the model replied with a
plain-text final answer instead of a JSON step. The old parser returned
`ProtocolError::NoValue` (`no JSON object found`), the repair request did not
produce JSON either, and the agent returned `finished=false`. The CLI exits 1
when `finished` is false:

```rust
std::process::exit(if result.finished { 0 } else { 1 });
```

The benchmark's verifier reads the file independently, so it reported
`pass=True` even though the agent had ended with a protocol failure. A passing
file check does not imply a successful protocol turn.

The original run predates raw-reply capture, so its exact bytes were not
retained. The reproduced failure shape is saved at
`bench/step5-raw-reply-repro.txt`:

```
The bug in app.js is fixed: add() now returns a + b. I verified the source.
```

This reproduction is a scripted model, not a claim that the unknown real
completion was byte-for-byte identical. The capture path now makes the next
real failure inspectable.

### Fix

- Every parse failure writes the completion to
  `<workspace>/.buddy/last-model-reply.txt`. It contains only the completion,
  never prompts or headers; lines with credential-like markers
  (`Authorization:`, `api_key`, `bearer `, `sk-`, `ghp_`, `xoxb-`) are
  redacted.
- A plain-prose final is accepted as `say` only when (a) at least one write,
  append, replace, multi-edit, bash or test step already succeeded, (b) the
  reply contains no `{`, `[` or fence, and (c) it is not truncated. This
  prevents a prose final from hiding a never-started task.
- A tool call whose `args` is not an object or null is rejected immediately as
  `InvalidArgs`. It is not executed and is not retried as prose.
- Invalid JSON carrying tool syntax is never converted to a prose final.
- Failures name the raw-reply file in the error message.

### Tests

The failing test was added before the fix:

```text
scripts/rattle-test.sh --filter buddy::agent::tests::invalid_tool
```

It failed because the raw-reply file did not exist. After the fix:

```text
127 passed, 0 failed
```

New tests include:

- `protocol::tests::non_object_arguments_are_rejected`
- `agent::tests::invalid_tool_arguments_are_rejected_and_the_raw_reply_is_saved`
- `agent::tests::prose_after_a_successful_edit_is_a_final_answer_not_an_invalid_tool`
- `agent::tests::invalid_tool_after_an_edit_is_not_salvaged_as_prose`
- `agent::tests::raw_reply_redacts_credential_lines`

The prose reproduction now exits 0 and reports the prose as the result. Invalid
tool arguments still exit 1 and preserve the raw reply.

## Limitations and remaining work

1. The requested real-model 10x4 comparison is incomplete. The provider quota
   prevents ten valid runs per task; only fix-bug has five valid runs per side.
2. No more real-model runs were made after the parser change, by instruction.
   The protocol fix is verified with scripted replies, not a live free model.
3. The exact pre-fix real completion was not persisted and cannot be recovered.
   The saved reproduction has the same prose-final shape, not proven identical
   bytes.
4. The JavaScript restriction is benchmark-only. It narrows the menu to the
   common 13 actionable tools; it does not make the original feature-complete
   with Rattle or vice versa. Rattle still lacks most JavaScript-only features
   (sessions, LSP, MCP, browser, containers, cloud, database, notebooks,
   vision, voice, git/gh, subagents, terminal UI and the toolchain tools).
5. Rattle remains unproved at the executable boundary because it calls six
   foreign declarations in `core/src/os.rt`. The module theorems are separate;
   no new formal-verification claim is made for this parser change.
6. Fake timings exclude network and model latency; they isolate process and
   loop overhead. Startup is `--version`, not full session readiness.
7. RSS is sampled every 1 ms from `/proc`; a very short peak can be missed.
   Peak values include the buddy-net helper and child shells.
8. The prose fallback is deliberately narrow, but it can end a run early after
   the first successful write if the model answers in prose. This is a
   trade-off to avoid the observed false exit 1; it is not a general prose
   protocol.
9. Token counts in the fake phase use the harness's four-chars-per-token
   estimate. Real counts are provider-reported and were not available for a
   complete ten-run comparison.

## Artifacts

- `bench/step5_benchmark.py` — shared HTTPS bridge and benchmark harness.
- `bench/step5-results-unfiltered.json` — original 52-tool vs Rattle fake data.
- `bench/step5-results-filtered.json` — equal-menu fake data.
- `bench/fake-task-results-unfiltered.json` — prompt bytes for the full catalog.
- `bench/fake-task-results-filtered.json` — prompt bytes for the equal menu.
- `bench/step5-real-partial.txt` — real-run log and quota failures.
- `bench/step5-raw-reply-repro.txt` — saved prose reply from the reproduction.
- `bench/step5-protocol-test-before.txt` — the failing test run before the fix.
- `core/src/agent.rt`, `core/src/protocol.rt` — capture and rejection changes.
- `reference/src/terminal/repl.js` — benchmark-only tool allowlist hook.
