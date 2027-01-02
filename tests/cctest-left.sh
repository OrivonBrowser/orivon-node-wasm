#!/bin/bash
# cctest-left.sh <command that runs v8_cctest>...: the tests of V8's back end that V8's own list (test/cctest/cctest.status) skips on every processor, so that no suite asks them: raw machine code for each instruction, held to C++.
# In a tab: cctest-left.sh "$PWD/tests/tab-engine/one.sh" v8_cctest (its program at $NW_DISK/usr/bin). ONLY=<regular expression> takes some; JOBS side by side. Exit 1 when one is red without a reason below.
set -u; t=$(mktemp -d); trap 'rm -rf $t' EXIT; export T=$t
# What cannot pass, and why. V8's graph builder for Turboshaft reads no such node, on any processor:
graph='RunFloat64Select(ImmediateIntCompare|ImmediateOnRightFloatCompare|RegFloatCompare)|RunInt32PairMul\w*|RunWord32Pair(Sar|Shl|Shr)\w*|Float64SelectCombineInt(32|64)CompareZero'
# It calls a C function that returns nothing as one that returns an integer, which WebAssembly refuses.
void='RunWord32SelectWithMemoryInput'
# It rounds a uint64 to a float32: only WebAssembly has that, and its words of 64 bits are pairs before instructions are chosen, so the selector ends the program there.
round='Float32SelectCombineInt64CompareZero'
one () { local n=$1 r; shift; timeout -k 5 ${LIMIT:-300} "$@" "$n" > "$T/${n//\//_}" 2>&1; r=$?; if [ $r = 0 ]; then echo "ok $n"; elif [[ $n =~ /($known)$ ]]; then echo "known $n"; else echo "FAILED $n rc $r"; grep -v '^#* *$' "$T/${n//\//_}" | head -5 | cut -c1-200; fi; }
export -f one; export known="$graph|$void|$round"
"$@" --list 2> /dev/null | grep -oE "test-(run-machops|run-load-store|select-combine)/\w+" | grep -E "${ONLY:-.}" | sort -u > $t/list; [ -s $t/list ] || { echo "no test: does $* --list answer?"; exit 1; }
xargs -a $t/list -P ${JOBS:-2} -I{} bash -c 'one {} "$@"' _ "$@" > $t/out; grep -v '^ok ' $t/out; echo "$(grep -c '^ok ' $t/out) ok, $(grep -c '^known ' $t/out) known, $(grep -c '^FAILED ' $t/out) FAILED of $(wc -l < $t/list)"; ! grep -q '^FAILED ' $t/out
