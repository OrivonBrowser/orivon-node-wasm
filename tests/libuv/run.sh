#!/bin/bash
# run.sh [test]...: runs each of libuv's tests alone, each in a network of its own with nothing but loopback, with the kit's build on the host and
# with this computer's. $UVT/results.tsv: test, what the host's run said, what Linux's said. Prints the tests that pass on Linux and not on the host and that
# differences.tsv does not explain.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; export UVT=${UVT:-/tmp/libuv-tests}; T=${T:-60}
one () { # one <wasm|linux> <test>
  local k=$1 t=$2 d; d=$UVT/run/$k/$t; rm -rf $d; mkdir -p $d/tmp $d/w/test; cp -r $SRC/deps/uv/test/fixtures $d/w/test/ 2>/dev/null; chmod -R a+rwX $d; cd $d/w || exit
  local cmd; if [ $k = wasm ]; then ln $UVT/wasm/run-tests $d/w/run-tests; cmd="$NW_ROOT/bin/node24 --experimental-wasm-exnref $NW_HOST/scripts/wasix-run.mjs --dir $d --cwd /w --env HOME=/tmp --env UV_RUN_AS_ROOT=1 --env UV_TEST_TIMEOUT_MULTIPLIER=${SLOW:-1} --argv0 /w/run-tests $UVT/wasm/run-tests $t"; else cmd="setpriv --reuid=65534 --regid=65534 --clear-groups $UVT/linux/run-tests $t"; fi
  local s=$(date +%s%N)
  HOME=/tmp UV_RUN_AS_ROOT=1 UV_TEST_TIMEOUT_MULTIPLIER=${SLOW:-1} timeout -k 5 $T unshare -n -- $UVT/lo-up $cmd > $d/out 2>&1 < /dev/null; local rc=$?
  local r=FAIL; [ $rc = 0 ] && r=ok; grep -qiE '^not ok|# exit code' $d/out && r=FAIL; grep -qE '# SKIP' $d/out && r=SKIP; [ $rc = 124 ] || [ $rc = 137 ] && r=TIMEOUT
  printf '%s\t%s\t%s\t%s\n' "$k" "$t" "$r" $(( ($(date +%s%N) - s) / 1000000 )) >> $UVT/raw.tsv; }
export -f one; export T
[ $# = 0 ] && set -- $(setpriv --reuid=65534 --regid=65534 --clear-groups $UVT/linux/run-tests --list | sed "/^(helpers/,\$d" | grep -v "^ ")
: > $UVT/raw.tsv; for t in "$@"; do [ -e $UVT/skip-linux ] || echo "linux $t"; echo "wasm $t"; done | xargs -P ${P:-4} -L1 bash -c 'one $0 $1'
awk -F'\t' '{r[$2,$1]=$3; m[$2,$1]=$4; n[$2]=1} END {for (t in n) printf "%s\t%s\t%s\t%s\t%s\n", t, r[t,"wasm"], r[t,"linux"], m[t,"wasm"], m[t,"linux"]}' $UVT/raw.tsv | sort > $UVT/results.tsv
awk -F'\t' 'NR == FNR {why[$1] = 1; next} $3 == "ok" && $2 != "ok" && !($1 in why) {print "NEW  " $0} $2 == "ok" && ($1 in why) {print "PASSES, in differences.tsv: " $1}' "$here/differences.tsv" $UVT/results.tsv; cut -f2,3 $UVT/results.tsv | sort | uniq -c
