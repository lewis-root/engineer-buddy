#!/usr/bin/env bash
# rustc-check.sh — type-check the Rattle sources with the host Rust compiler.
#
# The Rattle dialect is a Rust subset, so `cargo check` over a mirror of src/
# catches type, borrow and name errors in seconds while the Rattle bootstrap is
# still running. It proves nothing about the Rattle compiler: the host standard
# library is a superset, so a clean check here is necessary, never sufficient.
#
#   scripts/rustc-check.sh          cargo check --tests
#   scripts/rustc-check.sh --test   cargo test
#
# Environment: RUSTUP_TOOLCHAIN (defaults to the toolchain antt pins).

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIRROR="${MIRROR:-/tmp/buddy-rustc-check}"
MODE="check"
for arg in "$@"; do
  case "$arg" in
    --test) MODE="test" ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

if [ -z "${RUSTUP_TOOLCHAIN:-}" ]; then
  RATTLE_SRC="${RATTLE_SRC:-/workspace/rattle-src}"
  pinned="$(cat "$RATTLE_SRC/antt/rust-toolchain.toml" 2>/dev/null | sed -En 's/^channel *= *"([^"]+)".*/\1/p' || true)"
  if [ -n "$pinned" ] && [ -d "$HOME/.rustup/toolchains/$pinned-x86_64-unknown-linux-gnu" ]; then
    export RUSTUP_TOOLCHAIN="$pinned-x86_64-unknown-linux-gnu"
  fi
fi

rm -rf "$MIRROR"
mkdir -p "$MIRROR/src"
cat > "$MIRROR/Cargo.toml" <<'EOF'
[package]
name = "buddy-mirror"
version = "0.1.0"
edition = "2024"

[[bin]]
name = "buddy-mirror"
path = "src/main.rs"
EOF

python3 - "$HERE" "$MIRROR" <<'PY'
import os, sys
here, mirror = sys.argv[1], sys.argv[2]
src = os.path.join(here, 'rattle', 'src')
for name in sorted(os.listdir(src)):
    if not name.endswith('.rt'):
        continue
    text = open(os.path.join(src, name)).read()
    text = text.replace('#![dialect(Rust)]\n', '')
    open(os.path.join(mirror, 'src', name[:-3] + '.rs'), 'w').write(text)
PY

cd "$MIRROR"
if [ "$MODE" = "test" ]; then
  cargo test 2>&1 | tail -20
else
  cargo check --tests 2>&1 | tail -20
fi
