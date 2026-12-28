#!/bin/bash
# native.sh: builds the judge, Node.js unchanged for this computer, in $NW_ROOT/native: node, d8, V8's and libuv's test programs, and the addons that node's tests load. About two hours on four cores, with two jobs in 16 GB; the logs are in its out/.
# The only things added are targets for the test programs (patches 0400, 0402 and 0411), which node's build files lack. Needs g++-14 (or g++-13) and cargo.
# NW_TARGETS="d8" scripts/native.sh: those targets alone, without the addons.
# native.sh --count: the same d8 and V8 test programs with NW_COUNT=1 (patch 0401), in $NW_ROOT/count.
set -euo pipefail
. "$(dirname "$0")/env.sh"; "$NW_REPO/scripts/sources.sh" --native
tree=$NW_ROOT/native patches=$(ls "$NW_REPO"/patches/v8/{0400,0402,0411}-*.patch) targets=${NW_TARGETS:-node d8 inspector-test v8_cctest v8_unittests uv_run_tests_a cctest embedtest overlapped-checker nop}
if [ "${1:-}" = --count ]; then
  tree=$NW_ROOT/count; patches=$(ls "$NW_REPO"/patches/v8/0401-*.patch) targets="d8 v8_cctest v8_unittests" 
  [ -d $tree ] || rsync -a --exclude=/out $NW_ROOT/native/ $tree/
  export NW_COUNT=1 NW_COUNT_DIR=$tree/out/nw-count; mkdir -p $NW_COUNT_DIR
fi
cd $tree
# This computer's compiler and its own Rust, not the kit's and not the port's.
unset CC_host CXX_host AR NM RANLIB; for v in 14 13; do command -v g++-$v > /dev/null && { export CC=gcc-$v CXX=g++-$v; break; }; done
if [ ! -x "$CARGO_HOME/bin/cargo" ]; then export CARGO_HOME=$HOME/.cargo RUSTUP_HOME=$HOME/.rustup; fi
# --batch: the hunks for the files that only the port has are passed over; any other that does not fit leaves a .rej.
for p in $patches; do [ -f .applied-$(basename $p) ] || { patch -p1 --batch --no-backup-if-mismatch < "$p" > .applied.log || true; ! find deps tools -name '*.rej' | grep . || exit 1; mv .applied.log .applied-$(basename $p); }; done
[ -f out/Release/build.ninja ] || { python3 configure.py --ninja --enable-d8 --enable-v8-tests > out.configure.log 2>&1 || { tail -5 out.configure.log; exit 1; }; python3 "$NW_REPO/scripts/cluster.py" .; }
rc=0; for t in $targets; do ninja -C out/Release -j$JOBS -k 0 $t > out/build-$t.log 2>&1 || { rc=1; echo "$t:"; grep -E ' error:|undefined reference' out/build-$t.log | sort | uniq -c | sort -rn | head -10 | cut -c1-240; }; done
[ $rc = 0 ] || exit 1; [ "${1:-}" != --count ] && [ -z "${NW_TARGETS:-}" ] || exit 0
for s in addons js-native-api node-api sqlite; do make -s test/$s/.buildstamp > out/build-$s.log 2>&1 || { rc=1; echo "$s:"; tail -3 out/build-$s.log; }; done
# make would build all of node again before the first.
for s in test/ffi benchmark/napi; do python3 tools/build_addons.py --loglevel=info --headers-dir out/Release/addons_headers "$PWD/$s" > out/build-$(basename $s).log 2>&1 || { rc=1; tail -3 out/build-$(basename $s).log; }; done
[ "$(id -u)" != 0 ] || ! id nwtest > /dev/null 2>&1 || chown -R nwtest:nwtest test benchmark
exit $rc
