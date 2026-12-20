# Verification: what is established, and what is not

This file exists to keep one distinction sharp: **checked** (a tool ran and
accepted the code), **tested** (a test ran and passed), and **proven** (a
contract was discharged by the prover). Only the third is verification in
Rattle's sense, and this crate does not have it yet.

## 1. Current status, in one table

| Claim | Status | What establishes it |
|---|---|---|
| The sources are syntactically valid Rust-subset Rattle | **Checked** | `scripts/rustc-check.sh` (host `rustc`, `cargo check --tests`, 0 errors) |
| The sources are accepted by the *Rattle* compiler | **Checked** | stage 1 compiles the crate to an object, `imports` + `cc` + `link` produce `build/native/buddy`, and it runs; see `11-native-build.md` |
| Memory safety, no use-after-free, no data races | **Not established** | it would follow from a *proved* build; the compiler refuses one ("no verdict") |
| 108 behavioural tests pass | **Tested** | `scripts/rustc-check.sh --test` → `108 passed; 0 failed` |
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

108 tests, all behavioural, no mocks of the code under test:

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
| `harness` | 8 | defaults, idempotent scaffolding, size caps, `@path` imports, cycle refusal, section order |
| `repl` | 4 | slash commands, rendering, session state |
| `config` | 4 | defaults, JSON, env expansion, gateway order |
| `brain` | 4 | failover, rate-limit parking, circuit breaker, message shapes |
| `spawn` | 3 | a real `git status` runs; refusals never reach `fork` |
| `text` | 2 | ASCII folding, tool-name normalisation |
| `bench` | 1 | the harness runs and emits numbers |
| **total** | **108** | |

The tests are the crate's `#[cfg(test)]` modules; the Rattle compiler runs them
through `--tests` and `test-list`, and `rustc` runs the same functions today.

## 5. The Rattle build, and where the prover stands

The build happened, twice over. Stage 1 (`build/stage1/bootstrap`) compiles the
crate and the program links; stages 2, 3 and 4 do the same with the optimizing
backend. So "the Rattle compiler accepts these sources" is a checked fact, not
a hope, and it holds for both code generators.

What the build does **not** do is prove anything. Stage 1 is the compiler
without a prover; the prover arrives in stage 2, and stage 2 is built by stage 1
(`compile_with_prover`), then stage 3 by stage 2, then stage 4 at O3. Stages 2,
3 and 4 are all built now, so the `theorem` step exists and the prover can be
asked. Asked, it refuses this crate, in its own words:

```
$ build/stage4/rattle build --crate-name buddy --output /tmp/buddy ...
error: this step's executable has no verdict, so it needs `--unproved`
```

A verdict comes from `theorem`, which needs contracts and proofs. The crate now
has both — `specs/Lib.antt` for the vocabulary, `proofs/Lib.antt` for the tactic,
and `#[never_panics]` claims the prover checks — and §5.1 runs the steps and
reports what they prove. What it cannot reach is the binary: `spawn.rt` and
`signals.rt` are `extern "C"` boundaries that no theorem covers, and a proved
function may not use a foreign unsafe one. So:

- the claims the prover checked are **proved**, and the controls in §5.1 show a
  false one is rejected;
- the *executable* still has no verdict, and `scripts/rattle-native.sh` passes
  `--unproved` to say so;
- the memory-safety properties in §2 are consequences of the *type system*,
  which the compiler enforced, not results of a proof.

That distinction is the whole point of this document, so it is stated plainly:
**a program that compiles under Rattle has been type-checked, not verified.**

### 5.1 The prover, driven by hand

`rattle build` composes the proved path, and its steps can be run one at a time:
`logic` (check the AnTT kernel), `contracts` (check `specs/`, write the `.rts`
that dependents read), `theorem` (check `proofs/` and the claims in the source),
`typing`, `verdict` (link the theorems and compile). Bazel normally supplies two
inputs and one layout; this port supplies all three itself:

| what the steps need | what Bazel does | what the port does |
| --- | --- | --- |
| `--logic-hashes` | `bazel/hash_library.sh` over `stated_logic` | `scripts/logic_hashes.py`, over the same `logic/` and `antt/` libraries |
| `--checked-logic` | the `logic` step's cache | `scripts/rattle-logic.sh`, which runs that step: 42 libraries, 20 s |
| one layout for relative paths | a sandbox per action | `build/proof/tree`, one symlink per crate, every step run from its root |

`scripts/rattle-prove.sh` runs the lot: the kernel, `contracts` for the seven
library crates below (`core os access heap global alloc std`), then `theorem`
for the crate. A crate's `.rts` records its inputs by path and is refused as
stale when they stop resolving, which is why the tree exists: `core/src/lib.rt`
and `buddy/src/main.rt` both resolve from its root.

```
$ scripts/rattle-prove.sh
contracts core: ok      contracts heap: ok     contracts alloc: ok
contracts os: ok        contracts global: ok   contracts std: ok
contracts access: ok
text       proved       config     proved
json       proved       brain      proved
diff       proved       policy     proved
protocol   proved       tokens     proved
paths      proved       approval   proved
tools      proved       agent      proved
whole crate: 6 foreign functions block a verdict
```

The library crates are not a formality: `contracts` checks every `.antt` in
`core/specs` (328 files) and the impl proofs under `core/proofs/Impls`, and it
runs the AnTT checker over each one. Core takes 20 s, std 31 s, the rest under
6 s each; the cache makes a second run a no-op.

`--only NAME` restricts `theorem` to the functions under one module and to the
functions they call, which is what makes a per-module result meaningful: a pass
means every goal in that closure was discharged, and a failure names the goal.
All twelve modules pass.

`tools` and `agent` used to be the two that did not: their closure reached an
approver hook kept in a process-wide `static APPROVER: AtomicPtr<Approver>`,
which costs `unsafe` to store, load and free. Moving the
approver onto the dispatcher as a field (`approval.rt`) took the `unsafe` out of
the closure, and both modules are now proved. That is a correctness win that
came from a design change the prover forced, not one it merely checked.

#### What was proved, and how the result was checked

Eight functions now carry `#[never_panics]`, which the prover checks rather
than trusts:

| claim | where | result |
| --- | --- | --- |
| `ascii_lower` never panics | `rattle/src/text.rt` | proved |
| `ascii_upper` never panics | `rattle/src/text.rt` | proved |
| `tool_key` never panics | `rattle/src/text.rt` | proved |
| `lower_chars` never panics | `rattle/src/text.rt` | proved |
| `is_ident` never panics | `rattle/src/policy.rt` | proved |
| `estimate_tokens` never panics | `rattle/src/tokens.rt` | proved, after the prover rejected the first version |
| `message` never panics | `rattle/src/paths.rt` | proved |
| `resolve_in_root` never panics | `rattle/src/paths.rt` | proved: no hostile path reaches an unwrap or a slice bound |

#### The approval gate

`approval.rt` holds the whole decision, as four `ensures` claims the prover
discharged:

| claim | what it says |
| --- | --- |
| `asks_human` | only an `ask` on a non-read-only call reaches a human |
| `answer_is_yes` | nobody to ask is a no |
| `permitted` | the four-way table: `deny` never, `ask` + nobody never, `ask` + a no never, `allow` (and reads under `ask`) yes |
| `ask` | with no approver installed the answer is no |

The call through the hook itself is **not** proved, and cannot be: Rattle models
a function pointer with no contract as `promising_nothing`, so a function that
calls one may panic. The proved part is the decision, which is where the
security rule lives; the unproved part is one call that does nothing but return
a `bool` a human typed.

Two mutations were run against the gate, and both were rejected:

```
$ # permitted: Deny => true
error: `approval-permitted` has goals that its tactic doesn't prove

$ # ask: None => true
error: `approval-ask` has goals that its tactic doesn't prove
```

The originals were restored and re-proved. A pass is only worth reporting if a
failure is reported too, so the `#[never_panics]` claims were run against a
deliberately broken copy as well:

```
$ # is_ident with `if text.len() > 100 { panic!("control") }` added
error: `policy-is_ident` has goals that proofs/ doesn't answer
    goal panic!panic-allowed, line 55 : ... → (policy-is_ident-panics_only_if this-call args.text)

$ # tool_key with the same line added
error: `text-tool_key` has goals that its tactic doesn't prove

$ # estimate_tokens with `whole + 1` changed to `chars + 1`
error: `tokens-estimate_tokens` has goals that its tactic doesn't prove
    goal add-allowed, line 41 : ((address_space target) ≤ (args.chars + 1)) → ...
```

The last control is the interesting one, because the same goal is what the
prover raised against the **original** code. `estimate_tokens` was
`(chars + 3) / 4`; on a `usize` within three of its maximum, `chars + 3`
overflows, and Rattle's arithmetic panics on overflow. The claim was false, the
prover said which goal was false, and the rewrite — `chars / 4`, plus one when
there is a remainder — is total on every input and proved to be. This is the
kind of bug the JS version cannot have and the Rust version could: it is a
latent panic on an unreachable-in-practice argument, found by a proof obligation
rather than by a test.

Two facts about the setup are worth recording, since both were needed:

- `#![targets("x86_64-linux")]` had to be added to `rattle/src/main.rt`. Without
  it a `usize` is 32 bits or 64 at the prover's discretion, and `add-allowed`
  goals cannot be discharged even when they are true.
- the spec and the proofs are separate arguments to `theorem`: `--spec
  Lib.antt=rattle/specs/Lib.antt --antt Lib.antt=rattle/proofs/Lib.antt`. Passing
  the spec as `--antt` silently gives the prover an empty proof file, so the
  default tactic in `proofs/Lib.antt` never runs.
- `proofs/Invariants.antt` is a third argument, and `scripts/rattle-prove.sh`
  did not pass it until a contract about a loop made the omission visible. The
  prover reads a loop invariant from that file and only from it; without the
  flag every loop's invariant is `⊤`, which cannot be told apart from "the
  prover had nothing to say". The script now passes
  `--antt Invariants.antt=buddy/proofs/Invariants.antt` to both the per-module
  and the whole-crate run, and `proofs/Invariants.antt` records the shape.

#### The next claims, and what each one needs

The same `--only` run names what stands between the other modules and a claim:

| module | the goal that stops it | what it needs |
| --- | --- | --- |
| `json` | `add-pos-allowed`, `add-depth-allowed` | an invariant on `Parser`: `pos <= bytes.len`, `depth <= limit`, maintained at every mutation |
| `diff` | `check_bound-allowed`, `checked_subslice-allowed` | slice-bound obligations for `&text[1..]` and `&line[..n]` |
| `config`, `protocol` | `Policy::empty`, `Json::as_str`, `Json::get` | claims on those callees first; the callers then have nothing else open |

None of these is written into the source. A `#[never_panics]` that `theorem`
refuses is a false claim, so the annotations were tried and reverted, not left
in place.

#### What a verdict would still need

`theorem` over the whole crate stops at six functions, all of them declared in
one file, `rattle/src/os.rt`:

```
error: a proved function uses `buddy::os::fork`, which is foreign and unsafe
error: a proved function uses `buddy::os::execve`, which is foreign and unsafe
error: a proved function uses `buddy::os::waitpid`, which is foreign and unsafe
error: a proved function uses `buddy::os::kill`, which is foreign and unsafe
error: a proved function uses `buddy::os::poll`, which is foreign and unsafe
error: a proved function uses `buddy::os::signal`, which is foreign and unsafe
```

Those six lines are the crate's entire foreign boundary, and the list is the
complete output: nothing else in the crate is named as a reason to withhold a
verdict. The boundary started at eleven. Five of them were replaced by calls
that carry a contract instead of an axiom, because `std::os::linux` states what
they do:

| was | is now | why it could move |
| --- | --- | --- |
| `pipe(*mut i32)` | `linux::pipe(&mut [u8; 8])` | the wrapper writes the pair into eight bytes; `spawn::pipe_fds` decodes it |
| `read(i32, *mut u8, usize)` | `linux::read(u32, &mut [u8])` | a slice instead of a pointer and a length |
| `close(i32)` | `linux::close(u32)` | no pointer at all |
| `dup2(i32, i32)` | `linux::dup2(u32, u32)` | no pointer at all |
| `_exit(i32)` | `linux::exit_group(u8)` | returns `!`, which is what the child needs |

The remaining six have no wrapper to move to. `fork`, `execve`, `waitpid`,
`kill` and `poll` are not among the syscalls `std::os::linux` generates, and
`signal` has no safe form at all: it takes a function pointer that the ABI turns
into an integer, and Rattle has no cast from a function to a number. Writing a
`requires` clause for them would be describing the kernel, not the crate, so the
boundary is accepted and confined instead: no other file declares a foreign
function, and `os.rt` says in its header what a caller must guarantee.

`scripts/rattle-native.sh` still passes `--unproved`, and the reason is exactly
this list. The isolation is worth having on its own terms — it is one file to
review, six lines to audit, and the difference between "this crate is not
verified" and "this crate is unverified in six places" — but it is not a
verdict, and this document does not call it one.

#### The containment claim, and the two goals that remain

`resolve_in_root` is the check that keeps every file tool inside the workspace.
Its *panic* claim is proved. Its *containment* claim — that the path it returns
never climbs out of the root — is not, and this is what is missing rather than
whether the property holds:

```rattle
ensures value { elim result [ Some parts ↦ specs.All parts λ piece. IsName piece.now | None ↦ ⊤ ] }
```

That statement type-checks and the prover reduces it to one goal,
`loop-piece-preserved` on `fold_pieces`, which is the loop that filters the
segments. Answering it needs two things, and both are now in place as far as
they go:

- `specs/Lemmas.antt` proves the two facts about `specs.All` that the loop
  needs: `All-take` (a prefix of a list keeps the property, via `at_take` and
  `at_bound` from `core/specs/Lemmas/Unsafe/Elements.antt`) and `All-snoc` (one
  more element that has the property keeps it). Both are checked by the kernel.
- the goal itself is a three-way branch — skip, pop, push — and the branch
  record is what the compiler prints with `--only paths`. Rewriting the goal
  through `way.parts-is` and `way.pop.ensures.rest` closes the pop arm with
  `All-take`; the proof term for the branch has not been written.

The push arm is the real gap, and it is a gap in the *predicate*, not the code.
`IsName` asks for `text ≢ [47]` as well as `≢ []`, `≢ [46]`, `≢ [46, 46]`. The
code checks the last three, because a segment of a `/`-split is never `"/"`.
Closing the arm means either restating the predicate without the `[47]` conjunct
(true, and what the code actually establishes) or proving `eq a b ≡ false →
a ≢ b` for `str` equality, which the library does not state. Until one of those
is done, the containment property is a claim in this document and not a result,
and `fold_pieces` carries only `#[never_panics]` in the source.

`json::parse` was the other candidate for a panic claim, and it is out of reach
for a reason worth writing down: `#[never_panics]` on a caller requires it on
every callee, and `parse` drops a `Json`. The `Drop` impl is derived, so it
cannot carry the attribute, and no amount of annotation on the parser changes
that.

```bash
cd /workspace/rattle-src/rattle && ./bootstrap.sh     # stages 0-5; hours
cd /workspace/project && scripts/rattle-native.sh \
  --compiler /workspace/rattle-src/rattle/build/stage4/rattle   # 1.9 s cold
node tests/e2e_loop.mjs build/native/buddy --signals  # 14/14 against the real binary
```
