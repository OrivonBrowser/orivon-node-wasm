#!/bin/bash
# flags.sh [engine]: every flag that prints or traces code, in turn: none may end the program, and it prints what it prints without the flag. Says a line for each flag.
set -u; here=$(cd "$(dirname "$0")" && pwd); engine=${1:-tab}
[ $engine = tab ] && { mkdir -p ${NW_TAB_DISK:?the folder that is the disk of the programs in the tab}$here; cp $here/flags-work.js ${NW_TAB_DISK:?the folder that is the disk of the programs in the tab}$here/; }
tmp=$(mktemp -d); bad=0; want='1.5x 5n '
for f in --trace-opt --trace-deopt --trace-osr --trace-baseline --print-bytecode --print-code --print-opt-code --print-maglev-code --print-wasm-code --print-regexp-code --print-regexp-bytecode --trace-regexp-tier-up --trace-turbo --trace-turbo-graph \
  --trace-maglev-graph-building --print-maglev-graphs --trace-turbo-reduction --trace-wasm-compilation-times --trace-wasm-decoder --trace-wasm --trace-liftoff --turbo-profiling --turbo-stats --trace-gc --trace-ic --log-code --log-all --prof --perf-basic-prof --perf-prof --interpreted-frames-native-stack --trace-flush-code --trace-lazy-deopt-only --runtime-call-stats --gc-stats=1 --trace --trace-asm --stress-flush-code; do
  timeout -k 5 150 d8-$engine --jit-fuzzing $f $here/flags-work.js > $tmp/out 2> $tmp/err; rc=$?
  if [ $rc = 0 ] && grep -aq "^$want" <(tail -c 3000 $tmp/out); then r=ok; else r="rc $rc: $(grep -av '^ ' $tmp/err | head -3 | tr '\n' ' ' | cut -c1-200)"; grep -aq "^$want" $tmp/out && r="$r (answer printed)"; fi
  echo "$f $r, $(stat -c %s $tmp/out) bytes"
done
rm -rf $tmp
