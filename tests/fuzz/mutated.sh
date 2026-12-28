#!/bin/bash
# mutated.sh <folder> <how many>: programs from V8's js_fuzzer, over V8's own mjsunit tests, in <folder>/out for make-mutated.mjs. Its packages are the ones its package-lock.json pins.
set -euo pipefail
. "$(dirname "$0")/../../scripts/env.sh"; D=$(realpath -m "$1"); V8=$SRC/deps/v8; mkdir -p "$D"; export PATH=$NW_ROOT/node24/bin:$PATH
if [ ! -f "$D/ready" ]; then
  cp -r $V8/tools/clusterfuzz/js_fuzzer "$D/f"; (cd "$D/f" && npm ci --ignore-scripts --no-audit --no-fund > "$D/npm.log" 2>&1)
  # Tests that load other files or start threads do not fit in a realm. The other corpora are not in V8's tree: a few of the same files stand in for them.
  mkdir -p "$D"/in/v8/test "$D"/in/{chakra,spidermonkey,WebKit/JSTests,CrashTests} "$D"/app "$D"/f/db; cp -r $V8/test/mjsunit "$D/in/v8/test/"; rm -rf "$D/in/v8/test/mjsunit/wasm"
  grep -rlE 'wasm-module-builder|d8.file.execute|Worker|WebAssembly' "$D/in/v8/test/mjsunit" | xargs rm; for c in chakra spidermonkey WebKit/JSTests CrashTests; do cp "$D"/in/v8/test/mjsunit/array-s*.js "$D/in/$c/"; done
  cp $V8/tools/clusterfuzz/foozzie/*.js* "$D/app/"; echo '{"arch":"x64","is_debug":false}' > "$D/app/v8_build_config.json"
  (cd "$D/f" && node build_db.js -i "$D/in" -o db v8 > "$D/db.log" 2>&1; node validate_db.js -i db -o db/index.json >> "$D/db.log" 2>&1); touch "$D/ready"
fi
mkdir -p "$D/out"; cd "$D/f"; APP_NAME=v8_foozzie.py FUZZ_MODE=foozzie APP_DIR="$D/app" node run.js -i "$D/in" -o "$D/out" -n "$2" > "$D/run.log" 2>&1; ls "$D/out" | grep -c '^fuzz-'
