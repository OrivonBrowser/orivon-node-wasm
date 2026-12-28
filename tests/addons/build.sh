#!/bin/bash
# build.sh [<folder of test/>[/<add-on>]...]: compiles the add-ons and libraries of Node's own tests for the WebAssembly program, with the kit and the node-gyp of deps/npm, their build
# files as they are. `napi` are the benchmark's. They lie in $SRC/test/*/*/build, as a build of Node leaves them, from where tests/engine.sh takes them to the tests' disk. ADDONS_LOG=info shows the compiler.
set -euo pipefail
. "$(dirname "$0")/../../scripts/env.sh"; unset ORIVON_BUILD
H=$NW_REPO/out/addons; mkdir -p "$H/bin"; ln -sfn "$NW_ROOT/bin/node24" "$H/bin/node"
rm -rf "$H/headers"; (cd "$SRC"; python3 tools/install.py install --silent --headers-only --prefix / --dest-dir "$H/headers")
export CC="$NW_ROOT/bin/node24 $NW_REPO/plugin/addons/cc.js" CXX="$NW_ROOT/bin/node24 $NW_REPO/plugin/addons/cc.js --c++" AR=orivon-ar npm_config_arch=wasm32 GYP_DEFINES=OS=linux JOBS=1
cd "$SRC"; rc=0
for what in "${@:-addons js-native-api node-api ffi sqlite napi}"; do for w in $what; do
  from=test; [ "${w%%/*}" != napi ] || from=benchmark
  python3 tools/build_addons.py "$from/${w%%/*}" --headers-dir "$H/headers" --out-dir "$H/bin" --loglevel "${ADDONS_LOG:-silent}" $(case $w in */*) echo --only-tests "${w#*/}" ;; esac) || rc=1
done; done
rm -f "${W:-$NW_ROOT}/root.stamp"; exit $rc
