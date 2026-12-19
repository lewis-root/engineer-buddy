# Known limitations and remaining work

This is the honest list. Nothing here is softened.

## 1. The Rattle compiler has not built the crate here

The compiler bootstraps in stages and its own documentation asks for **12 cores,
32 GiB RAM and 10 GB disk**. The machine used for this work has **4 cores,
15 GiB RAM**. Stage 0 (`antt`, a plain Cargo build) took **13m33s**; stage 1 is
a deliberately slow compiler and was still running when the work stopped, at
its `names: core` pass. `06-verification.md` §5 records the exact point.

What that does and does not mean:

- **No Rattle source file has been type-checked by the Rattle compiler.** They
  were written against `docs/GUIDE.md`, `docs/REFERENCE.md`, the standard
  library sources and the compiler's own test programs. Expect first-build
  errors to be ordinary Rust errors — borrow order, a trait bound, a std method
  that differs — not design errors.
- **The sources *are* type-checked, by the host Rust compiler.**
  `scripts/rustc-check.sh` mirrors `src/*.rt` into a Cargo crate, strips
  `#![dialect(Rust)]` and nothing else, and runs `cargo check --tests`: clean.
  That is a real check of types and borrows and it proves nothing about the
  Rattle toolchain, which is a strictly smaller language.
- **All 87 tests run and pass** — under that same host mirror
  (`scripts/rustc-check.sh --test` → `87 passed; 0 failed`). They have not run
  under Rattle's own test harness.
- **No proof has been discharged.** `specs/Lib.antt` is an empty vocabulary and
  no function carries a contract, so there is nothing to discharge yet. The
  memory-safety properties in `06-verification.md` §2 are what the dialect
  guarantees for well-typed code; they are design intent here, not results.
- **The benchmark column for the port is the host-Rust build of the same
  sources**, not Rattle's codegen. `08-benchmarks.md` says so in its own
  provenance section, above the table it applies to.

Claiming more than this would be fabrication, and the brief for this work was
explicit that fabricated results are worse than missing ones.

## 2. TLS

Every default gateway in the original is HTTPS. Rattle's library has no TLS and
no crypto, so `http.rt` refuses `https://` with a message that names the missing
layer. This blocks the default keyless gateways (`kilo`, `llm7`,
`pollinations`) unless a proxy terminates TLS in front of them.

`05-dependencies.md` §4 lists the three ways out. None is implemented.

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

1. Let the bootstrap finish (or run it on 12 cores / 32 GiB) and fix the
   compile errors the first real Rattle type-check reports.
2. Run `./build.sh --test`; fix what Rattle's own test harness finds. The 102
   tests passing under `rustc` say the logic is right, not that the code is
   accepted by Rattle.
3. Re-run `bench/compare.mjs` with `build/buddy` to replace the provisional
   benchmark column with Rattle's own codegen.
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

- **Coverage.** 13 tools against ~78; 12 slash commands against 38.
- **Reach.** No TLS means the default gateways do not work.
- **Maturity.** The original has 1,659 tests behind it. The port has 87, run
  under the host compiler only.
- **Speed.** Measured, with a caveat. The host-Rust build is 5–9x faster than
  Node on the parsing and policy paths, roughly equal on file I/O, and starts in
  1 ms instead of 160 ms (`08-benchmarks.md`). Whether Rattle's own codegen
  keeps that is unmeasured, because the bootstrap did not finish.
