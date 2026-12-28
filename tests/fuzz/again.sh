#!/bin/bash
# again.sh: the seeds that once found a fault, each on the sides that showed it. NW_D8 and NW_D8_GC as README.md says; the first column is the patch that mended it.
# A maker that changes gives other programs for these seeds: make a line anew then, or drop it.
cd "$(dirname "$0")"; rc=0
while read -r patch maker a b seed; do [[ $patch = [0-9]* ]] || continue
  out=$(node24 run.mjs --maker $maker --a $a --b $b --from $seed --count 1 --batch 1 --jobs 1 2>&1) && echo "ok $patch $maker $seed" || { echo "FAILED $patch $maker $seed"; grep -v '^#' <<< "$out" | head -3; rc=1; }
done <<'L'
1025 wasmfx wasmturbofx wasmturbofx-gc 7000062
1025 wasmfx wasmturbofx wasmturbofx-gc 7000072
1025 wasmfx wasmturbofx wasmturbofx-gc 7000109
1025 wasmfx wasmturbofx wasmturbofx-gc 7000113
1025 wasmfx wasmturbofx wasmturbofx-gc 7000120
L
exit $rc
