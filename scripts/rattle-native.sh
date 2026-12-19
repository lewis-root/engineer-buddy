#!/bin/bash
# rattle-native.sh — build Buddy Code with the real Rattle compiler.
#
#   scripts/rattle-native.sh interfaces     # library crates -> build/*.rti
#   scripts/rattle-native.sh build          # the program -> build/buddy-rattle
#   scripts/rattle-native.sh all            # both
#
# Needs a Rattle compiler (stage 1 is enough for --unproved) at $RATTLE_BIN, or
# $RATTLE_SRC/build/stage1/bootstrap. See docs/11-native-build.md.
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
src=${RATTLE_SRC:-/workspace/rattle-src}
RATTLE=${RATTLE_BIN:-$src/rattle/build/stage1/bootstrap}
lib=$src/rattle/library
out=$root/build/native
crate=buddy
mkdir -p "$out"

if [ ! -x "$RATTLE" ]; then
  echo "no Rattle compiler at $RATTLE" >&2
  echo "build it first: see docs/11-native-build.md" >&2
  exit 2
fi

# Dependency order, from rattle-src/rattle/library/*/BUILD.bazel.
crates=(core os access heap global alloc std)
declare -A deps=(
  [core]=""
  [os]="core"
  [access]="core,os"
  [heap]="core,os,access"
  [global]="core"
  [alloc]="core,global"
  [std]="core,os,access,heap,global,alloc"
)

build_interfaces() {
  local name below words
  for name in "${crates[@]}"; do
    below=${deps[$name]}
    words=(--crate-name "$name" --library-crates "${below:+$below,}$name")
    local interfaces=()
    local dep
    for dep in ${below//,/ }; do
      interfaces+=(--interface "$out/$dep.rti")
    done
    echo "interface $name"
    "$RATTLE" interface "${words[@]}" "${interfaces[@]}" \
      --output "$out/$name.rti" "$lib/$name/src/lib.rt" || return 1
  done
}

build_program() {
  local words=() args=() dep
  for dep in "${crates[@]}"; do
    words+=(--interface "$out/$dep.rti")
    args+=("$dep=$out/$dep.rti")
  done
  echo "build $crate"
  "$RATTLE" build --unproved --crate-name "$crate" \
    --library-crates "$(IFS=,; echo "${crates[*]}")" \
    --output "$out/$crate" "${words[@]}" \
    "${args[@]}" "$crate=$root/rattle/src/main.rt,core,std"
}

case ${1:-all} in
  interfaces) build_interfaces ;;
  build) build_program ;;
  all) build_interfaces && build_program ;;
  *) echo "usage: $0 [interfaces|build|all]" >&2; exit 2 ;;
esac
