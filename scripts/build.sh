#!/bin/bash
# build.sh <ninja target>...: builds in $SRC/out/Release. -k as the first argument goes on past errors. The whole log is out/build.log.
set -uo pipefail
. "$(dirname "$0")/env.sh"; "$(dirname "$0")/configure.sh" --if-needed || exit 1
k=; [ "${1:-}" = -k ] && { k="-k 0"; shift; }
[ -d "$NW_REPO/scripts/pch" ] && export PATH=$NW_REPO/scripts/pch:$PATH
# ninja does not see that RUSTFLAGS changed: crates that name a folder of this machine are from before, and are made again.
c=$SRC/out/Release/gen/wasm32-wasmer-wasi/release/libnode_crates.a; [ ! -f "$c" ] || ! grep -aqF "$NW_ROOT" "$c" || rm "$c"
cd $SRC; ninja -C out/Release -j$JOBS $k "$@" > out/build.log 2>&1; rc=$?
grep -E ' (fatal )?error:|undefined symbol|FAILED:' out/build.log | sort | uniq -c | sort -rn | head -${ERRORS:-30} | cut -c1-260; tail -1 out/build.log | cut -c1-200; echo "build rc $rc"; exit $rc
