#!/bin/bash
# sources.sh [--native]: lays out $NW_ROOT: src/ or $NW_SRC (Node with patches/ applied, a git tree whose commits are the patches), kit/ (the compiler), host/ (what runs programs), bin/ (ninja, node24).
# --native also lays out native/, Node unchanged, to build for this computer. --tools-only leaves the sources out. What is there already is left alone.
set -euo pipefail
. "$(dirname "$0")/env.sh"; mkdir -p $NW_ROOT/{bin,dl}
pin () { python3 -I -c 'import json,sys;d=json.load(open(sys.argv[1]))["sources"][sys.argv[2]];print(d["url"],d["sha256"])' "$NW_REPO/deps.json" "$1"; }
get () { # get <name>: the archive, checked, in dl/
  exec 9> $NW_ROOT/dl/.$1.lock; flock 9
  local u h; read -r u h < <(pin "$1"); [ -f $NW_ROOT/dl/$1 ] || { curl -sSfL --retry 4 --retry-all-errors -m 1200 "$u" -o $NW_ROOT/dl/$1.part; mv $NW_ROOT/dl/$1.part $NW_ROOT/dl/$1; }
  echo "$h  $NW_ROOT/dl/$1" | sha256sum -c --quiet || { echo "$1: not the pinned file" >&2; exit 1; }
  exec 9>&-; } # Let go: --native calls this in the main shell, whose child then waits for the same lock.
tools () { [ -x $NW_ROOT/bin/ninja ] || { get ninja; python3 -m zipfile -e $NW_ROOT/dl/ninja $NW_ROOT/bin; chmod +x $NW_ROOT/bin/ninja; }
  [ -x $NW_ROOT/bin/node24 ] || { get node24; mkdir -p $NW_ROOT/node24; tar xf $NW_ROOT/dl/node24 -C $NW_ROOT/node24 --strip-components=1; ln -sfn $NW_ROOT/node24/bin/node $NW_ROOT/bin/node24; }; }
kit () { exec 8> $NW_ROOT/dl/.kit-setup; flock 8; [ -e $KIT/.ready ] || { get kit; mkdir -p $KIT; tar xf $NW_ROOT/dl/kit -C $KIT --strip-components=1; $KIT/bin/orivon-setup; touch $KIT/.ready; }
  # V8 takes Temporal from Rust: the kit's WASIX Rust compiler, run by this computer's own cargo.
  [ -x $KIT/toolchain/rust/bin/rustc ] || $KIT/bin/orivon-setup rust; }
host () { [ -f $NW_ROOT/host/package.json ] || { get host; mkdir -p $NW_ROOT/host; tar xf $NW_ROOT/dl/host -C $NW_ROOT/host --strip-components=1; }; }
g () { git -C $SRC -c user.name=Orivon -c user.email=noreply@localhost -c core.autocrlf=false -c gc.auto=0 "$@"; }
node () { get node
  if [ "${1:-}" = native ]; then [ -f $NW_ROOT/native/configure.py ] || { mkdir -p $NW_ROOT/native; tar xf $NW_ROOT/dl/node -C $NW_ROOT/native --strip-components=1; }; return; fi
  [ -e $SRC/.git/nw-base ] && return; mkdir -p $SRC; tar xf $NW_ROOT/dl/node -C $SRC --strip-components=1
  g init -q; g add -A -f .; g commit -qm base; local p; for p in $(find "$NW_REPO/patches" -name '[0-9]*.patch' -printf '%f %p\n' | sort | cut -d' ' -f2); do
    g apply --index --whitespace=nowarn "$p" || { echo "does not apply: $p" >&2; exit 1; }; g commit -qm "$(basename "$p" .patch)"; done; g rev-parse HEAD > $SRC/.git/nw-base; }
tools & a=$!; kit & b=$!; host & c=$!; d= e=
[ "${1:-}" = --tools-only ] || { node & d=$!; }
[ "${1:-}" = --native ] && { (get node); node native & e=$!; }
for p in $a $b $c $d $e; do wait $p 2>/dev/null || { echo "sources: a part failed" >&2; exit 1; }; done
# What 93 of V8's unit test files need and Node leaves out of its tree: laid beside it, in no patch and in nothing that ships.
mock () { get googletest; local t; for t in "$@"; do [ -d $t/deps/googletest/googlemock ] || tar xf $NW_ROOT/dl/googletest -C $t/deps/googletest --strip-components=1 --wildcards '*/googlemock/*'; done; }
[ "${1:-}" = --tools-only ] || { mock $SRC; [ "${1:-}" != --native ] || mock $NW_ROOT/native; grep -qs googlemock $SRC/.git/info/exclude || echo /deps/googletest/googlemock/ >> $SRC/.git/info/exclude; }
[ "${1:-}" = --tools-only ] && echo "tools ready in $NW_ROOT" || echo "sources ready in $SRC: $(g log -1 --format=%s)"
