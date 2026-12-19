# Rattle — Capability Investigation

Rattle is real. It was published on 2026-12-17 as an Apache-2.0 research preview at
`anthropics/rattle`, two days before this audit. This document records what it
actually does, verified by reading the shipped compiler, library, guide and
reference — not by trusting marketing copy.

## 1. What Rattle is

A Rust-like, dependently typed systems language for x86-64 Linux.

- **Contracts** in AnTT (`requires` / `ensures`), a cubical dependent type theory.
- **Verification to the executable**: proofs are about MIR and the backend's
  theorem carries them to emitted bytes for programs without foreign code.
- **A Rust dialect** (`#![dialect(Rust)]` or `.rs` files) that proves memory
  safety for ordinary Rust with no handwritten proofs.
- **Self-hosted compiler** that bootstraps from AnTT.
- **Stated goals**: 10x faster debug builds than Rust; <100 ms incremental;
  O3 binaries competitive with LLVM O3.

## 2. Verified capability matrix (relevant to an agent)

| Need for a coding agent | Rattle support | Evidence |
|---|---|---|
| Process spawn (`bash` tool) | **No** `std::process::Command`; `process` only has `exit`, `id`, `ExitCode` | `library/std/src/process.rt` (125 lines) |
| Process spawn via FFI | **Yes**, `extern "C"` to libc `fork`/`execve`/`pipe`/`waitpid` | `compiler/backend/abi/ffi/README.md` |
| TCP sockets | **Yes**: `TcpStream`, `TcpListener`, timeouts, nodelay | `library/std/src/net/tcp.rt` |
| HTTP client | **No** library; implementable over `TcpStream` | no `http` module in `library/std/src` |
| TLS / HTTPS | **No** TLS or crypto anywhere in `library/` | `grep -ri tls|aes|sha256` → no matches |
| TLS via FFI | Yes (OpenSSL via `cc_deps`), but `proved = False` and axiom contracts | FFI README, "Verified FFI" limitation |
| JSON | **No** library; implementable in pure Rattle (good proof target) | no `json` module |
| Filesystem | **Yes**: `fs::read`, `read_to_string`, `write`, `fs/` module tree | `library/std/src/fs.rt` |
| Threads | **Yes**: `spawn`, `spawn_detached`, scoped `scope`, `join`, `available_parallelism` | `library/std/src/thread.rt` (538 lines) |
| Sync primitives | **Yes**: `Mutex` (+`Leveled` deadlock proof), `RwLock`, `Arc`, `Barrier`, `Condvar`, `OnceLock`, atomics | `library/std/src/sync.rt` |
| Channels | **No** `mpsc`; `Mutex`/`Condvar` can build one | `grep mpsc` → none |
| Async | **Yes**: `async`, `Pin`, `&pin mut`, futures; no runtime | GUIDE §Pinning and async |
| Strings / Vec / HashMap | **Yes**: `String`, `Vec`, `collections` (hashbrown port) | `library/std/src/collections` |
| Formatting / `println!` | **Yes**: `fmt`, `format!`, `write!` (Rust dialect) | `tests/first_programs/bank` |
| Environment / args | **Yes**: `env::args`, `env::var` | `library/std/src/env.rt` |
| Time | **Yes**: `time` module | `library/std/src/time.rt` |
| SIMD | **Yes**: `Simd<T,N>` with no overflow obligations | GUIDE §SIMD |
| Inline asm | **No** `asm!`; verified `asm fn` exists in the logic | GUIDE "What is missing" |
| Package manager | **No** | GUIDE "What is missing" |
| `include_bytes!`, proc macros, build scripts | **No** | GUIDE "What is missing" |
| Target | x86-64 Linux only | README "Limitations" |

## 3. Build cost (the decisive constraint)

From `rattle/README.md`:

- Requirements: x86-64 Linux with AVX2, **16 GiB RAM**, ~10 GB disk, `gcc`,
  Bazelisk; bootstrapping also needs rustup and **32 GiB RAM**.
- `./bootstrap.sh` takes **four to six hours on 12 cores**.
- Stage 0 (AnTT, via Cargo) takes ~15 min and **9 GiB** on its own.
- Subsequent rebuilds with an existing compiler: ~45 minutes.
- Tests: ~90 and ~45 minutes on 12 cores, 32 GiB, 100 GB disk.

This environment: **4 cores, 15 GiB RAM, 25 GB disk, AVX2 present**.
That is below the documented bootstrap specification on cores and RAM.

The bootstrap was started here regardless (see `docs/05-performance.md` for the
measured attempt and where it stands). No Rattle runtime numbers are claimed
unless a compiler actually produced them.

## 4. Trust model caveats that affect any rewrite

- "Not security audited", "not maintained", "known holes".
- Foreign code takes its contract as an axiom and no theorem covers the
  resulting executable; such programs must be `proved = False`.
- A verified program can still abort on stack/heap exhaustion.
- Very large functions or crates can exceed AnTT's step limit.
- Library is proven memory-safe but mostly lacks functional contracts, so
  "verified" often means "memory-safe", not "functionally correct".

## 5. What this means for Buddy Code

Buddy Code is a 42k-LOC Node.js application whose core value is: talk HTTPS to
free model providers, parse JSON, run shell/file tools, stream a TUI.

Honest mapping:

| Buddy subsystem | Rattle feasibility |
|---|---|
| JSON parse/emit | **Pure Rattle**, verifiable |
| ReAct loop / protocol repair | **Pure Rattle**, termination provable (bounded) |
| Permission policy / glob matching | **Pure Rattle**, verifiable |
| Diff parse/apply | **Pure Rattle**, verifiable (apply∘parse = identity on well-formed) |
| Token accounting | **Pure Rattle** |
| Todo/plan ordering | **Pure Rattle**, verifiable |
| File tools | **Pure Rattle** via `std::fs` |
| Shell tool | Rattle + **libc FFI** (unverified boundary) |
| HTTP/1.1 + SSE client | **Pure Rattle** over `TcpStream` |
| HTTPS to keyless gateways | Requires **OpenSSL FFI** (unverified) |
| Local ollama over `http://127.0.0.1` | **Pure Rattle**, fully in-language |
| Terminal REPL / markdown / vim keys | **Pure Rattle** (ANSI over `io::write`) |
| LSP client (stdio JSON-RPC) | Rattle + FFI spawn |
| MCP over HTTP | Pure Rattle; over stdio needs FFI spawn |
| Browser/computer/vision/voice | **Out of scope** — needs external binaries |
| Sessions/replay/time-travel | **Pure Rattle** |
| Desktop PWA | Out of scope (HTML/JS) |

Conclusion carried into the design: a genuine Rattle rewrite is possible for
the agent's whole deterministic core plus file/network/terminal I/O, with two
clearly marked unverified FFI boundaries (process spawn, TLS). Anything else
(browser automation, media, GUI) stays out of scope and is documented, not
silently dropped.
