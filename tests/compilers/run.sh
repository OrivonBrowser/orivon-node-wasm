#!/bin/bash
# run.sh <command that runs d8>...: the tests here with d8, compared with what native Node.js prints for them (<name>.txt).
# run.sh --record: writes those files with node24 (and the flags of a line "// Native: "), or with the native d8 for what Node 24 has no flag for. A test that loads V8's own helpers has none and names its own answer.
cd "$(dirname "$0")"; . ../../scripts/env.sh; NODE=$NW_ROOT/bin/node24; rc=0; t=$(mktemp -d); trap 'rm -rf $t' EXIT
for f in *.js; do n=${f%.js}; grep -q "^load(" $f && continue
  flags=$(sed -n '1s/^.. Flags: //p' $f)
  if [ "$1" = --record ]; then case $flags in *wasmfx* | *deopt-every*) $NW_ROOT/native/out/Release/d8 $flags $PWD/$f > $n.txt; continue ;; esac
    { echo 'const print = (...a) => console.log(a.join(" "));'; cat $f; } > $t/$n.cjs; $NODE --allow-natives-syntax --expose-gc $(sed -n 's/^.. Native: //p' $f) $t/$n.cjs > $n.txt; continue; fi
  timeout -k 5 ${LIMIT:-300} "$@" $flags $PWD/$f > $t/$n.txt 2> $t/$n.err; r=$?
  if cmp -s $t/$n.txt $n.txt && [ $r = 0 ]; then echo "ok $n"; else echo "FAILED $n rc $r"; diff $t/$n.txt $n.txt | head -8 | cut -c1-300; head -c 1200 $t/$n.err; rc=1; fi
done; exit $rc
