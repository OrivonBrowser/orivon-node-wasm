#!/bin/bash
# tab.sh <folder for the output> [first] [count]: the programs of this folder in a page of $CHROME, and on the host in Node.js with an engine's stack as small as a tab's. Every shape must be there and end in a RangeError
# that is caught, as with NATIVE, a d8 for this computer. The one exception is a promise that ends in nothing, natively too and by chance: the error comes once more where the shape catches it, and the promise keeps it.
# Depths are no answer: the one where a shape settles is compared between the two, and what differs is printed.
set -u; here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; mkdir -p "$1"; t=$(realpath "$1") first=${2:-0} count=${3:-200} bad=0; : "${CHROME:?}" "${NATIVE:?}"
"$here/../engine.sh" wasm --files > /dev/null; "$here/../engine.sh" wasm d8 > /dev/null
tab () { timeout -k 5 ${LIMIT:-600} "$here/../tab-engine/one.sh" d8 "$@" < /dev/null; }
host () { timeout -k 5 ${LIMIT:-600} "$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=4096 "$NW_HOST/scripts/wasix-run.mjs" --engine-stack 1 --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA="$SRC/out/Release/icudt.dat" "$SRC/out/Release/d8" "$@" < /dev/null; }
s=$t/shapes-$first-$count.js; node24 "$here/shapes.mjs" $first $((first + count)) > "$s" # Its second argument is where it ends.
# Without compilers there is no WebAssembly object: the shapes that go through it call straight.
sed 's/^const wasmCall = .*/const wasmCall = (f) => f();/; /^  return (f) => new WebAssembly/d' "$s" > "$s.jitless"
said () { grep -E '^[0-9]+-[a-zA-Z]+-' "$1"; }
otherwise () { said "$1" | grep 'ENDED WITH' | grep -vE '^[0-9]+-(promise|async)-.* ENDED WITH nothing$'; }
"$NATIVE" "$s" > "$s.native" 2>&1; echo "native: rc $?, $(said "$s.native" | wc -l) of $count shapes, $(said "$s.native" | grep -c 'ENDED WITH') promises ended in nothing, otherwise: $(otherwise "$s.native" | wc -l)"
one () { # one <name> <arguments>: both, side by side
  local n=$t/$1 a b; shift; tab "$@" > "$n.tab" 2> "$n.tab.err" & a=$!; host "$@" > "$n.host" 2> "$n.host.err" & b=$!; wait $a; a=$?; wait $b; b=$?
  echo "$(basename "$n"): tab rc $a, host rc $b; lines $(wc -l < "$n.tab"), $(wc -l < "$n.host"); $(tail -n 1 "$n.tab" | cut -c1-80)"; [ $a = 0 ] || grep -q 'unhandled Promise rejection' "$n.tab" "$n.tab.err" || { bad=1; tail -n 4 "$n.tab.err" | cut -c1-400; }; }
for way in "" --stress-maglev "--no-maglev --invocation-count-for-turbofan=4 --minimum-invocations-after-ic-update=2 --no-lazy-feedback-allocation" --jitless; do
  n=shapes-$first-$(cut -c3- <<< "${way%% *}"); p=$s; [ "$way" != --jitless ] || p=$s.jitless; one $n $way "$p"
  for e in tab host; do grep -qx 'all done' "$t/$n.$e" && [ "$(said "$t/$n.$e" | wc -l)" = $count ] && [ -z "$(otherwise "$t/$n.$e")" ] && continue; [ $e = host ] || bad=1
    echo "  $e: $(said "$t/$n.$e" | wc -l) of $count shapes, $(otherwise "$t/$n.$e" | wc -l) end otherwise:"; otherwise "$t/$n.$e" | head -n 8 | cut -c1-200; done
  join -j 1 <(said "$t/$n.tab" | awk 'NF==4{print $1, $4}' | sort) <(said "$t/$n.host" | awk 'NF==4{print $1, $4}' | sort) > "$t/$n.depths"
  awk '{n++; if ($2 != $3) {d++; r = $2 / $3; if (r < 0.9 || r > 1.1) {far++; if (far <= 8) print "  " $0}}} END {print "  settled depth (tab, host): " n " shapes, " d+0 " differ, " far+0 " by over a tenth"}' "$t/$n.depths"
done
for f in deep syntax cpp re; do one $f "$here/$f.js"; done
exit $bad
