# Verification: what is established, and what is not

This file exists to keep one distinction sharp: **checked** (a tool ran and
accepted the code), **tested** (a test ran and passed), and **proven** (a
contract was discharged by the prover). Only the third is verification in
Rattle's sense, and this crate does not have it yet.

## 1. Current status, in one table

| Claim | Status | What establishes it |
|---|---|---|
| The sources are syntactically valid Rust-subset Rattle | **Checked** | `scripts/rustc-check.sh` (host `rustc`, `cargo check --tests`, 0 errors) |
| The sources are accepted by the *Rattle* compiler | **Not established** | the toolchain bootstrap did not finish in this environment; see §5 |
| Memory safety, no use-after-free, no data races | **Not established** | would follow from the Rattle build; the build has not run |
| 107 behavioural tests pass | **Tested** | `scripts/rustc-check.sh --test` → `107 passed; 0 failed` |
| Functional contracts hold | **Not established** | no function carries a contract yet; `specs/Lib.antt` is an empty vocabulary |
| The shell policy rejects the commands it claims to | **Tested**, not proven | `shell::tests`, 19 allowed shapes, 10 rejected shapes |

Two of these are worth saying twice. First: a clean `cargo check` is *necessary
but not sufficient* — the host standard library is a superset of Rattle's, so a
call that compiles here may not exist there. Second: no component of this crate
is verified in the formal sense, and nothing in this repository should be read
as claiming otherwise.

## 2. What the dialect gives without contracts

Rattle's Rust dialect is meant to make whole classes of bugs unrepresentable
rather than merely tested:

- **Ownership and borrowing** rule out use-after-free and double-free by
  construction.
- **`Send`/`Sync` and the absence of shared mutable statics** rule out data
  races.
- **Checked arithmetic** means an overflow is a proof obligation, not silent
  wrapping: a function that can overflow cannot get a verdict.
- **Total pattern matching** means an unhandled case is a compile error.

Those properties are exactly what a coding agent needs, because the agent's
input is untrusted model output. But they are properties *of the build*, and the
build has not been produced here. Until it is, treat them as design intent.

## 3. The components where contracts would pay

Ordered by what a bug would cost, not by how easy the proof is.

| Component | Property worth proving | Why it matters |
|---|---|---|
| `tools::resolve_in_root` | For every `root` and `requested`, the result is under `root`, or `Err` | This is the sandbox. A bypass is a file-write outside the workspace. |
| `policy::glob_match` | Total on every input; `**` never matches across a `/` for a single `*` | The permission engine must terminate on a hostile pattern, and must not over-match. |
| `policy::decide` | `Deny` wins over `Allow` for every rule order | Fail-closed is the whole point of the engine. |
| `protocol::extract_json` | Every `Ok` value is a JSON object with a string `tool` | The loop acts on whatever this returns; a malformed step must never reach a tool. |
| `shell::is_allowed_command` | Any command containing a hard-reject metacharacter is refused | The allowlist is the only thing between a model and the host shell. |
| `diff::apply_hunks` | Applying a parsed patch to its own source yields the patched text, or an error | Silent misapplication corrupts files. |
| `tokens::estimate_tokens` | Monotone and never zero for non-empty input | Budget arithmetic depends on it. |
| `text::count_occurrences` / `replace_n` | `replace_n(text, f, r, false)` replaces exactly one occurrence when one exists | `multi_edit`'s atomicity rests on it. |

Each of these is a candidate for a `requires`/`ensures` pair plus a proof in
`proofs/Lib.antt`. None is written yet. Writing a contract that the prover has
never seen is worse than writing none: it looks like verification and is not.

## 4. What the tests do establish

107 tests, all behavioural, no mocks of the code under test:

| Module | Tests | Covers |
|---|---|---|
| `tools` | 10 | path scoping, read/write/replace/append, multi-edit atomicity, glob, search, test-runner detection |
| `protocol` | 10 | JSON extraction from prose and fences, truncation, repair, step shapes |
| `http` | 8 | request building, chunked decoding, header lookup, SSE framing |
| `policy` | 6 | rule parsing, glob, domain matching, deny precedence |
| `plan` | 6 | ordering, readiness, cycles, JSON round-trip |
| `json` | 6 | parsing, escapes, nesting, numbers, error positions |
| `diff` | 6 | hunk parsing, application, refusal on mismatch |
| `agent` | 7 | finish, unknown tool, protocol repair, budget wrap-up, gateway failure |
| `tokens` | 5 | usage parsing for OpenAI and Ollama shapes, ledger |
| `shell` | 6 | 34 allowed shapes, 13 rejected shapes, the flags that turn a read-only program into a writer, normalisation |
| `approval` | 2 | no approver means no; an installed approver answers |
| `signals` | 1 | the SIGINT handler sets the flag, `clear` unsets it |
| `repomap` | 6 | symbol extraction in four languages, churn ranking, caps and truncation marker, empty tree, skipped directories |
| `harness` | 7 | defaults, idempotent scaffolding, size caps, `@path` imports, cycle refusal, section order |
| `repl` | 4 | slash commands, rendering, session state |
| `config` | 4 | defaults, JSON, env expansion, gateway order |
| `brain` | 4 | failover, rate-limit parking, circuit breaker, message shapes |
| `spawn` | 3 | a real `git status` runs; refusals never reach `fork` |
| `text` | 2 | ASCII folding, tool-name normalisation |
| `bench` | 1 | the harness runs and emits numbers |
| **total** | **107** | |

The tests are the crate's `#[cfg(test)]` modules; the Rattle compiler runs them
through `--tests` and `test-list`, and `rustc` runs the same functions today.

## 5. Why the Rattle build has not been produced here

`./bootstrap.sh` was started in this environment and reached stage 1's syntax
pass (509 batches) before the session ended. Stage 0 (Cargo building `antt`)
alone took 13m33s. Stage 1 is a deliberately slow compiler; stages 2–5 follow.
This is a toolchain-bootstrap cost, not a defect in the crate.

The exact commands, once the toolchain exists:

```bash
cd /workspace/rattle-src/rattle && ./bootstrap.sh     # writes build/rattle
cd /workspace/buddy-rattle && ./build.sh --unproved   # compiles src/*.rt
./build.sh --test                                     # the 85 tests, under rattle
```

The build is the moment the crate's memory-safety and totality claims become
real. Until then this document's first table is the honest summary.
