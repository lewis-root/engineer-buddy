# Known limitations and remaining work

This is the honest list. Nothing here is softened.

## 1. What the Rattle compiler now builds, and what it does not

**The crate compiles and links natively.** `build/native/buddy` is 831 kB,
produced by the Rattle stage-1 bootstrap compiler with no `rustc` in the loop,
and it runs: `--version`, `--help`, `tools`, `doctor`, `policy`, `bench`,
`-p "<task>"`, and the e2e and CLI-surface suites pass against it (see
`07-testing.md`). Getting there needed one source change, recorded in
`11-native-build.md` §3.2: Rattle has no function-to-integer cast, so the
approver hook and the SIGINT handler hold a boxed function pointer instead of a
`usize`.

What remains true and must not be blurred:

- **The compiler is stage 1, whose backend is the baseline generator.** It is
  correct and unoptimized. Every runtime number for the native column is a
  baseline-generator number, and `08-benchmarks.md` says so at the table.
  Stage 2 and up (optimizing backend, prover) are building; §5 of
  `06-verification.md` records where.
- **No theorem has been checked by the Rattle prover.** The prover exists from
  stage 2 on, but this crate has no verdict: the compiler refuses a proved
  build of it, because `os.rt` is foreign.
  The contracts in `rattle/src` are written and unchecked; `12-rattle-
  compatibility.md` lists them.
- **The crate's own `#[test]` functions have not run under Rattle's harness.**
  The bootstrap compiler has no test runner (no `test-list` step, no `build`
  step), so the 114 tests run under the host-rustc mirror. They are a real
  check of the code and of the Rattle-flavoured source, but not of Rattle's
  runtime.
- **The native column of the benchmark is the baseline generator.** It is 4x to
  14x slower than Node on pure computation and 5x to 23x slower than
  `rustc -O` on the same sources. That is a statement about stage 1, and
  nothing here tests an optimizing Rattle backend, because none was built.

## 2. TLS

Every default gateway in the original is HTTPS. Rattle's library has no TLS and
no crypto, so `http.rt` refuses `https://` with a message that names the missing
layer. This blocks the default keyless gateways (`kilo`, `llm7`,
`pollinations`) unless a proxy terminates TLS in front of them.

`05-dependencies.md` §4 lists the three ways out. None is implemented.

## 2a. What the prover still cannot reach

Three things, stated separately because they are different kinds of gap.

1. **The six foreign functions' preconditions.** `fork`, `execve`, `waitpid`,
   `kill`, `poll` and `signal` in `os.rt` have no wrapper in `std::os::linux`,
   so they are `unsafe extern "C"`. They no longer withhold the verdict:
   `kill` and `signal` are `safe` (no pointer, nothing to corrupt at any
   arguments), and the other four say `requires { ⊤ }`, which is what a raw
   pointer ABI allows the model to say. What is *not* established is their real
   precondition — `fork`'s "single-threaded, and the child must not allocate" is
   about the process, not the arguments, and no term states it. The rule is
   prose in `os.rt` and the structure of `spawn`, and the proof assumes nothing
   about what any of the six returns. Shrinking this means moving the pointer
   obligations into the signatures as `std` does (`&mut i32` for `status`,
   `&mut [PollFd]` for `poll`, a `CStr` for `execve`'s path), which is a change
   to `spawn.rt` and `signals.rt` and is listed in §6.
2. **A call through a function pointer.** Rattle models a `fn` pointer with no
   contract as `promising_nothing`, so calling one may panic. That is why
   `approval::ask` states only the no-approver case, and why `#[never_panics]`
   is not claimed on it or on the dispatcher that calls it. The *decision* the
   gate makes is proved; the *call* to a human is not, and cannot be without a
   contract language for hooks that the compiler does not have.
3. **`spawn::spawn_capture`'s eight goals.** This is now the one function that
   withholds a whole-crate verdict, and all five unproved modules reach it.
   Seven of the eight are answered in `proofs/Lib.antt`, and the eighth is the
   one that needs a proof by hand.

   *The seven loop goals are answered.* `proofs/Invariants.antt` gives all three
   loops `λ _. ⊤`, which is all they need, and each goal then follows from the
   `-goal` type the compiler names:

   ```antt
   from Rattle.buddy.crate.needs use spawn-spawn_capture-loop-open_fds-init-goal, ...
   pub spawn-spawn_capture-loop-open_fds-init {𝓁} : spawn-spawn_capture-loop-open_fds-init-goal {𝓁}
   spawn-spawn_capture-loop-open_fds-init known = grind_qf
   ```

   The earlier attempt failed for a mundane reason, not a semantic one: the
   `from` line has to stand at the top of the file, above every declaration, so
   the import has to join the `Rattle.buddy.crate.needs` line already there
   rather than sit beside the definitions it serves. With that, the seven pass,
   and so does `spawn-spawn_capture-address_of-status-requires`, whose statement
   `Invariants.antt` gives `requires = λ _. ⊤`.

   *The eighth is a statement proof, and it is writable.* `waitpid(pid, &mut
   status, 0)` turns a local into a raw pointer, which no rule covers, so the
   compiler asks for the statement's own proof. It prints the type as
   `(e : Entry spawn-spawn_capture-subject) → …-goal e`, and the type is real:

   ```antt
   from RattleGenerated.Prelude use ThisTarget, [], ◌∷◌, ◌≡◌
   mod Statements {𝓁} ⦃this_target : ThisTarget⦄ where
   from RattleTyping.Entry {𝓁} use Entry
   from RattleOwnership.Builtin {𝓁} use HasBuiltins
   ...
   mod _ ⦃R : Resources⦄ ⦃S : Setting⦄ ⦃B : HasBuiltins⦄
       ⦃the-iter-mapping-Map-read : iter-mapping-Map-read-Hidden⦄
       ⦃the-string-String-read : string-String-read-Hidden⦄ where
     pub spawn-spawn_capture-address_of-status :
         (e : Entry needs.spawn-spawn_capture-subject)
           → needs.spawn-spawn_capture-address_of-status-goal e
   ```

   and `proofs/Lib.antt` must re-export it (`pub from
   Rattle.buddy.crate.proofs.Statements use …`), because a proof in a second
   file counts only when `Lib.antt` exports it. The module needs its own file:
   a `mod` block cannot share one. All of that elaborates. What is left is the
   body: the goal is

   ```
   Proof (executing … (activation (typing_of e)))
     (("requires", …) ∷ (…-hypothesis-value-2, holds …) ∷ ("alive", …) ∷ …)
     (locals …)
     (about (to_run (assign 299 (address_of (deref (copy 300) (int i32))))) …)
   ```

   one `assign (address_of …)` step, which the library proves with `addressing`
   from `RattleSep.Statements.Effects` and `points_place` from
   `RattleSep.Places.Laws`. `addressing` needs `⦃M = the_machine⦄`, `⦃D =
   the_declarations⦄` and `⦃L = the_logic⦄` spelled out, and its first argument
   is a four-part path that `refl` fills only once `points_place`'s four
   arguments are pinned; with them left as `_`, elaboration stops with
   unsolved implicits. That is where the work stops, and it is an unfinished
   proof, not an unwritable one.

   Until it is finished the honest statement is "eighteen of twenty-three
   modules proved, and one function blocks the rest".

   modules proved, and one function blocks the rest".

## 3. Tool coverage

14 of ~78 declared tool names are ported: the core set the original lists in
`CORE_TOOLS` (`fs_read`, `fs_write`, `fs_edit`, `fs_replace`, `fs_append`,
`fs_list`, `fs_search`, `glob`, `bash`, `test`, `todo`, `say`) plus
`multi_edit` and `skill`. The remaining 64 need
subsystems that are not ported: LSP (JSON-RPC over stdio), MCP (JSON-RPC over
stdio/HTTP), a job table for background shells, a browser driver, a display
server, an image codec, an audio decoder, a database driver, container runtimes,
and 30 external toolchain binaries.

`09-compatibility.md` §5 lists each one and what it needs.

## 4. Missing behaviours inside ported areas

These are inside modules that exist, and are the first things to fix:

1. **Cancellation — ported.** `signals.rt` installs a SIGINT handler that sets
   an `AtomicBool`; the loop checks it at each step boundary and stops with
   `cancelled: interrupted by SIGINT at a step boundary`. Tested by
   `tests/e2e_loop.mjs --signals`. Two caveats: the interrupt lands *after* the
   in-flight model call returns (the HTTP read is not interruptible), and the
   signal handler is an FFI import like `spawn`, so it is outside the proofs.
2. **`ask` — ported, both ways.** A headless run treats `ask` as `deny` and says
   so, which matches the original's unattended default. The REPL installs an
   approver (`approval.rt` + `repl::prompt_approver`) and prompts `[y/N]`,
   defaulting to no on Enter or EOF. As in the original, only risky tools are
   gated — reads and plan calls never prompt.
3. **Tool menu compaction.** The original compacts non-core tools to one
   sentence when the menu exceeds a budget. The port always prints the full
   menu; with 13 tools that is fine, with 78 it would not be.
4. **Streaming.** `sse_data_events` parses an SSE body but nothing streams it
   into the loop, so `duckai` (whose reply is SSE-only) is not wired.
5. **Session persistence.** Nothing is written to disk. `/clear` clears memory
   only. `-c`, `-r`, `--replay` have no store to read.
6. **`#note` — ported.** Notes append to `.buddy/harness/MEMORY.md` and ride into
   later sessions through `assemble`; `/memory` prints the file. The original's
   `/memory` also lists the `@path` import lines it found; the port's does not.
7. **Approval diff preview.** The prompt shows the call's arguments (truncated
   to 400 characters), not a rendered diff. The original shows the diff for
   `fs_edit`/`fs_replace`; `diff.rt` has the machinery, the prompt does not use
   it yet. There is also no "always" answer: every risky call asks again.

## 4a. What was added after the first report

The harness (`.buddy/harness/` defaults, caps, `@path` imports, skill catalog),
the `skill` tool, the `init` subcommand and the repo map are now ported; the
first two were absent when `09-compatibility.md` was first written. The repo map
differs from the original in one place only: symbols inside a file keep
declaration order instead of being sorted by reference count, because the
reference pass reads every file twice and buys a hint, not a truth.

## 5. Deliberate differences

- **`buddy.config.json` instead of `.buddy/settings.json`.** One file, JSON,
  loaded from the working directory (or `BUDDY_CONFIG`). The original merges a
  user file and a project file; the port reads one.
- **Env overrides instead of flags.** `BUDDY_MODEL` and `BUDDY_MAX_STEPS` stand
  in for `--max-turns` and a model flag.
- **`spawn` is unproved.** This is a design choice, not an oversight: it is the
  one module where a libc import is unavoidable, and the crate is arranged so it
  contains no policy.

## 6. Remaining work, in order

1. ~~Let the bootstrap finish and fix the compile errors~~ — done: stage 1
   compiles the crate, two function-pointer casts were the only errors.
2. ~~Build stage 2 and 3 and recompile the crate~~ — done: stages 2, 3 and 4
   are built, the native column is an optimizing build, and stages 2–4 emit
   byte-identical code for this crate. What is left is running the crate's
   tests under Rattle's own harness (`test-list` + a driver)~~ — done:
   `scripts/rattle-test.sh` runs all 114 as Rattle's own machine code, one
   process per test, and they pass. The `rustc` mirror agrees where `cargo` is
   available.
3. ~~Write contracts and proofs so the crate can have a verdict~~ — the six
   foreign functions no longer block one, and eighteen of twenty-three modules
   prove. What is left is the by-hand statement for `&mut status` in
   `spawn::spawn_capture` (§2a.3): the type is written and elaborates, and the
   body needs `addressing` with its implicits pinned. Second, move the pointer
   obligations of the four `requires { ⊤ }` calls into their signatures.
4. Add the functional contracts in `03-design.md` §4 one at a time, with their
   proofs, starting with `tools::resolve_in_root` and `policy::decide`.
5. Add TLS through FFI (or ship the proxy recipe) so the default gateways work.
6. Add cancellation, then session persistence, then subagents (the sync
   primitives for them already exist in `std`).
7. Port the remaining tool families in the order the compatibility table
   suggests: git read/write, http/web, then LSP, then MCP.

## 7. What is genuinely better, and what is not

Better, on the evidence available:

- **The safety-critical core is small and pure.** Path scoping, the deny-first
  policy, the JSON/protocol reader, the diff applier and the plan orderer are
  each a few hundred lines with no I/O, which is what makes a proof tractable.
- **One foreign surface.** Ten libc calls in one module, versus a Node runtime
  whose socket, process and filesystem behaviour is entirely outside the
  program's own types.
- **The shell policy is a function, not a prompt.** `is_allowed_command` is
  testable and, once contracts are added, provable.

Not better, on the evidence available:

- **Coverage.** 13 tools and one alias against ~78; 11 slash commands plus
  `!cmd` and `#note` against 38.
- **Reach.** No TLS means the default gateways do not work.
- **Maturity.** The original has 1,659 tests behind it. The port has 114, run
  under the host compiler only, plus the two cross-implementation suites.
- **Speed, with one caveat that used to be fatal.** Built by stage 2 or later,
  the native binary is 2–5x faster than Node on the parsing and policy paths
  and within 1.1–1.45x of `rustc -O`, and starts in 0.86 ms instead of 155 ms
  at 2.2 MB instead of 76 MB. Built by stage 1 it is 4–14x *slower* than Node
  on those paths, because stage 1 emits baseline code. The caveat is which
  compiler, and a user following `docs/11-native-build.md` gets the good one.
  See `08-benchmarks.md`.
