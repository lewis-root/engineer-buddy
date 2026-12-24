#!/usr/bin/env bash
# End-to-end: Rattle core -> buddy-net -> local TLS -> JSON reply.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUDDY="${1:-$HERE/build/native/buddy}"
BUDDY_NET="${2:-$HERE/net/target/release/buddy-net}"

for path in "$BUDDY" "$BUDDY_NET"; do
    if [[ ! -x "$path" ]]; then
        echo "missing executable: $path" >&2
        exit 2
    fi
done

exec python3 "$HERE/tests/core_net_e2e.py" "$BUDDY" "$BUDDY_NET"
