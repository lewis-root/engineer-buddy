# buddy-net — the Rust network helper

Status: **planned for step 3**. This directory is intentionally empty of code
until then.

`buddy-net` is the only component allowed to speak TLS. The Rattle agent sends
plain HTTP/1.1 to it over loopback; `buddy-net` performs the HTTPS request and
streams the response back.

## Contract

- Listens on `127.0.0.1` only and rejects non-loopback peers.
- Verifies the certificate chain and hostname with `rustls`; system roots by
  default, an explicit `--ca-file` for tests. No plaintext fallback.
- Allows only the hosts named by the configuration (`--allow` repeated, or the
  gateway hosts read from the config). No wildcard by default.
- Allows port 443 only; a test port is opt-in (`--allow-port`).
- **Does not follow redirects.** A 3xx is returned to the caller unchanged.
- **Does not read `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` or `NO_PROXY`.**
  It connects directly to the allowlisted host.
- Rejects `CONNECT`, `Transfer-Encoding`, duplicate `Content-Length`, and
  bodies over the configured cap.
- Never logs headers, bodies, tokens or URLs with query strings. Errors are
  redacted.
- Streams response bytes to the client as they arrive, so SSE works.

## Rattle side

`core/src/http.rt` gains `Client::with_proxy` and sends absolute-form requests
to `http://127.0.0.1:<port>`. No TLS, no new axioms: the existing TCP client and
the six `os.rt` declarations are unchanged.

## Build and test (step 3)

- Rust stable toolchain (rustup; not installed yet).
- `cargo build --release` in `net/`.
- Unit tests for request parsing, allowlist and port policy.
- Integration tests with `openssl s_server` and a generated test CA: valid,
  untrusted, wrong hostname, expired; assert no plaintext request reaches the
  server and no redirect is followed.
