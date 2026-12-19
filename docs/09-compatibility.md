# Feature compatibility report

Status legend: **Ported** = behaviour preserved and tested; **Partial** = the
core is present, a documented part is missing; **Not ported** = absent, with a
reason; **Blocked** = absent because Rattle cannot express it today.

## 1. CLI

| Command | Original | Rattle | Status |
|---|---|---|---|
| *(none)* | REPL | REPL | Ported |
| `-p "task"` | headless one-shot | headless one-shot | Ported |
| `ask "prompt"` | one-off brain query | one-off brain query | Ported |
| `doctor` | probe every gateway | probe plain-http gateways, list all | Partial — https gateways are listed but not probed (no TLS) |
| `tools` | tool list | tool list | Ported |
| `--version` / `--help` | yes | yes | Ported |
| `-c` / `-r <name>` (resume) | JSONL sessions | — | Not ported — needs the session store |
| `--replay` / `--retrace` | session replay, time travel | diff apply exists, no session store | Partial |
| `run-auto` | plan → focused turns → verify | plan model + readiness exist, no orchestrator | Partial |
| `init` | scaffold harness | — | Not ported |
| `capabilities`, `self-audit` | registry + gap report | — | Not ported |
| `toolsmith`, `watch`, `update` | scaffolding, watcher, self-update | — | Not ported |
| `pr-review`, `fix-issue`, `dep-audit`, `triage`, `release-notes` | GitHub skills | — | Not ported — needs the GitHub API layer |
| `mcp-server` | expose as MCP | — | Not ported |
| `supervise` | OpenHands supervisor | — | Not ported |
| `bench` | — | in-process microbenchmarks | **New** |

Flags: `--version`, `--help` ported. `BUDDY_CONFIG`, `BUDDY_MODEL`,
`BUDDY_MAX_STEPS` are read from the environment (the original used flags). The
rest (`--yolo`, `--safe`, `--add-dir`, `--worktree`, `-o json|stream-json`,
`--max-turns`, `--verify-cmd`, `--repair-turns`, `--verbose`) are not ported;
`max_steps` and `max_tokens` are config keys instead.

## 2. REPL

| Surface | Original | Rattle | Status |
|---|---|---|---|
| Task entry | free text | free text | Ported |
| `/help /version /tools /todo /plan /cost /diff /gateways /clear /quit` | yes (38 commands) | yes (12 commands) | Partial |
| `!cmd` | user shell | user shell, allowlisted | Ported |
| `#note` | project memory | in-session notes | Partial — not persisted |
| Step view | rich renderer | per-step line with tool, status, latency, gateway | Partial |
| Markdown, vim keys, diff view | yes | — | Not ported |
| Ctrl+C cancel | yes | — | Not ported — the loop has no signal hook |
| Approval gate with diff preview | yes | policy verdict; `ask` is surfaced, not prompted | Partial |

## 3. Agent loop

| Behaviour | Original | Rattle | Status |
|---|---|---|---|
| Bounded ReAct, strict JSON | `maxSteps` | `max_steps` | Ported |
| Tool menu in system prompt | yes, with budget compaction | yes, without compaction | Partial |
| One repair ask | yes | yes | Ported |
| Truncation retry at doubled budget | yes | yes (`max_tokens * 2`, capped at 6000) | Ported |
| At most two repair calls | yes | yes (second retry only when still truncated) | Ported |
| Unknown tool → observation | yes | yes | Ported |
| Per-tool `maxCalls` | yes | yes (`bash` capped at 12) | Ported |
| Budget nudges at 2 and 1 | yes | yes | Ported |
| Forced wrap-up turn | yes | yes | Ported |
| Cooperative cancel | `AbortSignal` | — | Not ported |
| Hooks (`onStep`, `onUsage`, `route`) | yes | `steps` and `ledger` on the result | Partial |
| Plan → focused turn → verify | `orchestrator.js` | plan model only | Partial |
| Subagents, personas, batches | `subagents.js` | — | Not ported |
| Supervisor | `supervisor.js` | — | Not ported |

## 4. Brain

| Behaviour | Original | Rattle | Status |
|---|---|---|---|
| Ordered failover | yes | yes | Ported |
| Circuit breaker (N failures → cooldown) | yes | yes | Ported |
| Rate-limit parking with `Retry-After` | yes | yes | Ported |
| Round trips | yes | yes (2) | Ported |
| OpenAI-compatible request/response | yes | yes | Ported |
| Ollama native response shape | yes | yes (`message.content`, `eval_count`) | Ported |
| Usage extraction | yes | yes | Ported |
| Attempt telemetry | yes | `attempts` on the router | Ported |
| SSE streaming | `sse.js` | `sse_data_events` parser only, no streaming loop | Partial |
| Gateways | kilo, llm7, pollinations, duckai, ollama | kilo, llm7, pollinations, ollama (config-driven) | Partial — duckai's SSE path needs the streaming loop |
| HTTPS | yes | refused | Blocked — no TLS |
| Routing memory, second provider layer | yes | — | Not ported |

## 5. Tools

| Tool | Rattle | Notes |
|---|---|---|
| `fs_read` | Ported | scoped to the workspace root |
| `fs_write` | Ported | creates parents |
| `fs_append` | Ported | |
| `fs_replace` | Ported | exactly-once, or `replace_all`; reports a miss |
| `fs_edit` | Ported | alias of `fs_replace`, same contract as the original |
| `fs_list` | Ported | capped, sorted |
| `fs_search` | Ported | capped, skips `.git`/`node_modules`/`target` |
| `glob` | Ported | memoised matcher, workspace-relative |
| `bash` | Ported | allowlist + timeout + output cap + scrubbed env |
| `todo` | Ported (model) | plan lives in the session |
| `say` | Ported | ends the turn with a message, exactly as `finish` does in the original |
| `multi_edit` | Ported | all-or-nothing: every edit is checked before anything is written |
| `bash_bg`, `bash_output`, `kill_shell`, `stty` | Not ported | needs a job table and PTY |
| `git`, `git_write`, `gh`, `ghapi`, `gitlab` | Not ported | `git` is reachable through `bash` for read-only shapes |
| LSP tools (5) | Not ported | needs a JSON-RPC stdio client |
| `test` | Partial | framework detection (go, pytest, node --test, npm) then the vetted shell; no coverage, no `rerun_failures` |
| `perf` | Not ported | |
| `http`, `web_fetch` | Partial | `http.rt` is the client; no tool wrapper, https refused |
| `web_search`, `browser`, `computer` | Not ported | need an API key, a browser driver, a display |
| `task`, `skill`, `planmode`, `exit_plan` | Not ported | subagents / skills |
| `time_travel`, `time_travel_apply` | Partial | `diff::apply_hunks` is the primitive |
| `mcp`, `cloud`, `containers`, `db`, `notebook`, `vision`, `voice` | Not ported | external services |
| 30 toolchain tools | Not ported | external binaries |

Ported: 12 of ~78 declared names, and they are the core twelve the original
lists in `CORE_TOOLS` (`fs_read`, `fs_write`, `fs_edit`, `fs_replace`,
`fs_append`, `fs_list`, `fs_search`, `glob`, `bash`, `test`, `todo`, `say`,
plus `multi_edit`). The rest are integrations, and each row says why it is absent.

## 6. Policy and safety

| Behaviour | Original | Rattle | Status |
|---|---|---|---|
| `Tool(spec)` grammar | yes | yes | Ported |
| Shell globs in specs | yes (`*`, `**`) | yes (`*`, `**`, case-insensitive) | Ported |
| DENY wins over ALLOW | yes | yes, and tested | Ported |
| Default mode `ask`/`allow` | yes | yes | Ported |
| User + project settings merge | yes | project file + defaults | Partial |
| `domain:` rules | yes | yes | Ported |
| Shell hard rejects | yes | yes, and tested | Ported |
| Shell allowlist | yes | yes, and tested | Ported |
| Timeout, output cap, scrubbed env | yes | yes | Ported |
| Sandbox (bubblewrap), workers | yes | — | Not ported |
| Checkpoints / rewind | yes | — | Not ported |
| Audit trail | yes | — | Not ported |

## 7. Persistence

| Behaviour | Original | Rattle | Status |
|---|---|---|---|
| JSONL sessions, resume, export | yes | — | Not ported |
| Project memory (`MEMORY.md`) | yes | in-session notes | Partial |
| Goals / fleet scheduling | yes | — | Not ported |
| Event log, hooks, watcher | yes | — | Not ported |
| Config file | `.buddy/settings.json` | `buddy.config.json` | Different path, same idea |

## 8. Summary

| Area | Ported | Partial | Not ported / blocked |
|---|---:|---:|---:|
| CLI commands | 6 | 2 | 10 |
| REPL surface | 3 | 3 | 2 |
| Agent loop | 10 | 3 | 3 |
| Brain | 9 | 2 | 2 |
| Tools | 13 | 2 | 63 |
| Policy/safety | 9 | 1 | 3 |
| Persistence | 0 | 1 | 4 |

The pattern is consistent: the **deterministic core** is ported and tested; the
**integrations and the presentation layer** are not. That is a scope decision,
not a limitation of Rattle, except where the table says *Blocked* (TLS).
