#!/bin/bash
# run.sh [case]...: runs small programs with node.wasm (NODE_WASM, or $SRC/out/Release/node) and with a native Node (NODE_NATIVE, or native/'s, or the
# host's Node 24), and compares what they print and answer. FLAGS go to the WebAssembly one alone, such as FLAGS=--jitless.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; O=${O:-/tmp/node-smoke}; wasm=${NODE_WASM:-$SRC/out/Release/node}
native=${NODE_NATIVE:-$NW_ROOT/native/out/Release/node}; [ -x "$native" ] || native=$NW_ROOT/bin/node24
# The host rewrites a program as it starts, nine seconds for this one; a site ships it rewritten, and so it is here.
mkdir -p $O; if [ ! $O/node.run -nt "$wasm" ] || [ ! $O/node.run -nt $NW_HOST/src/shim/wasix/memory-bounds.ts ]; then $NW_ROOT/bin/node24 --max-old-space-size=6000 $NW_HOST/scripts/wasix-runnable.mjs "$wasm" $O/node.run.new > /dev/null && mv $O/node.run.new $O/node.run || exit 1; fi; wasm=$O/node.run
R=$O/root; mkdir -p $R/usr/bin $R/usr/lib/node $R/tmp $R/w $O/out; rm -rf $R/w/cases; cp -r "$here/cases" $R/w/; cp -lf "$wasm" $R/usr/bin/node 2>/dev/null || cp "$wasm" $R/usr/bin/node
[ -f $R/usr/lib/node/icudt.dat ] || cp $SRC/deps/icu-tmp/icudt*l.dat $R/usr/lib/node/icudt.dat
[ $# = 0 ] && set -- $(cd "$here/cases" && ls | sed 's/\.js$//' | grep -v fork-child)
bad=0; for c in "$@"; do
  (cd $R/w && timeout -k 5 60 "$native" $R/w/cases/$c.js > $O/out/$c.native 2>&1 < /dev/null; echo "status $?" >> $O/out/$c.native)
  s=$(date +%s%N); timeout -k 5 ${T:-120} $NW_ROOT/bin/node24 --experimental-wasm-exnref $NW_HOST/scripts/wasix-run.mjs --dir $R --cwd /w --path /usr/bin/node --argv0 /usr/bin/node --env HOME=/tmp --env PATH=/usr/bin ${NODE_OPTIONS_WASM:+--env NODE_OPTIONS="$NODE_OPTIONS_WASM"} "$wasm" ${FLAGS:-} cases/$c.js > $O/out/$c.wasm 2>&1 < /dev/null; echo "status $?" >> $O/out/$c.wasm
  if cmp -s $O/out/$c.native $O/out/$c.wasm; then echo "ok   $c $(( ($(date +%s%N) - s) / 1000000 )) ms"; else echo "FAIL $c"; diff $O/out/$c.native $O/out/$c.wasm | head -${LINES_SHOWN:-8}; bad=1; fi; done; exit $bad
