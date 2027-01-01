#!/bin/bash
# run.sh <folder of the host> <folder with d8 and icudt.dat> [how much, 1]: what made code promises other threads, for a machine whose processor orders memory weakly. Needs node 24 as `node24` or in NW_NODE24.
# One line for each question; the last says how many runs went wrong. In litmus.js the lines `free` should be above 0 on ARM: they show that the processor does reorder.
set -u; here=$(cd "$(dirname "$0")" && pwd); H=$(cd "$1" && pwd) P=$(cd "$2" && pwd) N=${3:-1} bad=0; echo "$(uname -sm), $N"
d8 () { "${NW_NODE24:-node24}" --experimental-wasm-exnref --wasm-lazy-validation --max-old-space-size=4096 --no-wasm-code-gc "$H/scripts/wasix-run.mjs" --unmarked --dir / --cwd "$here" --env NODE_ICU_DATA="$P/icudt.dat" "$P/d8" "$@"; }
run () { echo "== $*"; d8 "$@" || { bad=$((bad + 1)); echo "WRONG, ends with $?: $*"; }; }
for t in '' '--always-sparkplug --no-maglev --no-turbofan' '--jit-fuzzing --no-turbofan' '--jit-fuzzing --no-maglev' '--liftoff-only' '--no-liftoff --no-wasm-lazy-compilation' '--wasm-direct-eager'; do run $t "$here/litmus.js" -- $((400 * N)); done
S='--allow-natives-syntax --expose-gc --harmony-struct --shared-string-table'
for t in '' '--jit-fuzzing --concurrent-recompilation --stress-incremental-marking' '--turbolev --jit-fuzzing --concurrent-recompilation' '--no-liftoff --no-wasm-lazy-compilation' '--wasm-direct-eager'; do run $S $t "$here/publish.js" -- $((10 * N)); done
for t in '--liftoff-only' '--no-liftoff --no-wasm-lazy-compilation' '--wasm-direct-eager'; do run $t "$here/grow.js"; done
echo "$bad runs wrong"; [ $bad = 0 ]
