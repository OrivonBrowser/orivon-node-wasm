#!/bin/bash
# all.sh <a command that runs node> <empty folder>: snapshots, cached data, compile caches and a single executable; prints what must be the same on each engine. DISK=<folder>: node's files lie there (a tab's disk).
here=$(cd "$(dirname "$0")" && pwd) node=$1 d=$2; mkdir -p "$d"; cd "$d" || exit 1; cp "$here"/*.cjs .; lay () { [ -z "${DISK:-}" ] || { mkdir -p "$DISK$PWD"; cp *.cjs "$DISK$PWD/"; }; }; lay; run () { echo "== $*"; timeout -k 5 ${LIMIT:-200} "$@" 2>&1; echo "-- $?"; }
[ -n "${SNAP_ONLY:-}" ] || { run $node scripts.cjs; for t in 1 2 3 4 5; do run $node cache.cjs "$PWD/c" $t; done; }
run $node --snapshot-blob s.blob --build-snapshot entry.cjs; run $node --snapshot-blob s.blob x 1 y; run $node --snapshot-blob s.blob --no-opt other.js; run $node --max-old-space-size=300 --stack-size=700 --snapshot-blob s.blob
echo 'require("v8").startupSnapshot.setDeserializeMainFunction(() => { console.log("again", globalThis.kept.get("a").b) }); globalThis.kept = new Map([["a", { b: 1 }]])' > two.cjs; lay; run $node --snapshot-blob t.blob --build-snapshot two.cjs; run $node --snapshot-blob t.blob
