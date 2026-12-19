# Test suite

## 1. Where the tests live

Rattle runs `#[test]` functions from the crate itself; there is no separate test
directory and no test framework to install. Each module in `rattle/src/` ends
with a `#[cfg(test)] mod tests` block, so a test sits next to the code it
constrains and a change that breaks it fails the same build.

```
rattle/src/json.rt     6 tests   scalars, structures, garbage, depth, strings, helpers
rattle/src/protocol.rt 10 tests  direct, prose, fences, trailing commas, quotes, braces, errors, truncation, say
rattle/src/policy.rt   6 tests   rule parsing, glob, deny-wins, default mode, domains, tool normalisation
rattle/src/diff.rt     6 tests   metadata, digest, apply, mismatch, generation, big-input fallback
rattle/src/tokens.rt   5 tests   estimate, OpenAI usage, Ollama usage, absent usage, ledger source
rattle/src/plan.rt     6 tests   ordering, cycles, unknown deps, duplicates, readiness, JSON round trip
rattle/src/config.rt   4 tests   defaults, overrides, malformed file, env expansion
rattle/src/http.rt     8 tests   URL, response, garbage, chunked, truncation, SSE, https refusal
rattle/src/brain.rt    4 tests   failover, breaker, rate-limit parking, all-failing
rattle/src/tools.rt   10 tests   path escapes, write/read, replace-all, multi-edit atomicity,
                                 runner detection, occurrence counting, denial, unknown tool
rattle/src/shell.rt    5 tests   allowed shapes, rejects, unknown programs, length, normalisation
rattle/src/spawn.rt    3 tests   exit decoding, refusal before the boundary, a vetted command
rattle/src/agent.rt    7 tests   finish, say, repair, tool run, per-tool cap, budget wrap-up,
                                 gateway failure
rattle/src/repl.rt     4 tests   slash parsing, help, result rendering, missing result
rattle/src/text.rt     2 tests   ASCII folding, tool-name normalisation
rattle/src/bench.rt    1 test    the benchmark itself runs
                       ────────
                        87 tests
```

The same 87 functions run today under the host Rust compiler, which is how they
are exercised while the Rattle bootstrap is unfinished:

```bash
scripts/rustc-check.sh --test     # 87 passed; 0 failed
```

## 2. Running them

With Bazel, from `rattle/`:

```bash
bazel test //:buddy_test
```

Without Bazel, the compiler itself runs them: `build --tests` keeps the crate's
test entry points and reads `ForTests.antt`, and `test-list ROOT` writes each
test's id, name and required ending for a harness to call. `build.sh --test`
drives that path; `04-build.md` has the flags.

The host-compiler path needs no toolchain at all:

```bash
scripts/rustc-check.sh --test
```

## 3. What the tests actually check

The tests are written against behaviour, not implementation:

- **Hostile input.** `json.rt` and `protocol.rt` are fed unterminated strings,
  200-deep nesting, braces inside strings, trailing commas, single quotes, and
  prose with no JSON. Each must produce a typed error, never a panic.
- **Safety ordering.** `policy.rt` asserts that a deny rule beats an allow rule
  and that the default only applies when neither matched.
- **Escape resistance.** `tools.rt` asserts that `../etc/passwd`,
  `src/../../etc/passwd` and `/etc/passwd` are all refused by
  `resolve_in_root`.
- **Termination.** `plan.rt` asserts that a cycle is reported as `Cycle`, not
  looped over; `agent.rt` asserts that the step count never exceeds
  `max_steps + 1`.
- **Honest accounting.** `tokens.rt` asserts that a gateway-reported usage and a
  chars/4 estimate are labelled differently.
- **Refusal before the boundary.** `spawn.rt` asserts that `rm -rf /` is refused
  by the allowlist and never reaches libc.

The tests use real code paths. The only test double is a `Scripted` gateway in
`agent.rt`, which is the seam the router already has (a `Gateway` trait); no
filesystem, policy or protocol call is mocked.

## 4. Equivalence testing against the original

`bench/bench_original.mjs` and `buddy bench` share one corpus of six model
replies and one rule set, so the two implementations can be compared on the same
inputs:

| Corpus entry | What it exercises |
|---|---|
| bare JSON object | the happy path |
| prose + JSON | the balanced scan |
| fenced JSON | fence stripping |
| braces inside a string value | the string-aware scanner |
| trailing comma | the repair pass |
| prose only | the typed failure path |

Beyond the microbenchmarks, the functional comparison is a checklist of CLI
behaviour (`09-compatibility.md`), run by hand against both binaries because the
Rattle build could not be produced in this environment (see `04-build.md`).
