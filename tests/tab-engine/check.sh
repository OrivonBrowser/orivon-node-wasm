#!/bin/bash
# check.sh [k]: what a release is asked in a tab before it goes out, five to ten minutes on four cores: the engine's own test, the compilers' tests, and share k of 40 of Node's suite (1, which has nothing known to be red) and of V8's (3, the same), each program
# started as a site starts it. CHROME names the browser: the Electron of the release is the one to ask (tests/README.md). Ends with 1 where something differs from native.
. "$(dirname "$0")/../../scripts/env.sh"; cd "$NW_REPO"; node=${1:-1} v8=${1:-3}; rc=0; export NW_TAB_PAGE=site
tests/engine.sh wasm --files > /dev/null && tests/engine.sh wasm d8 > /dev/null || exit 1
node24 --test tests/tab-engine.test.mjs > /dev/null && echo 'ok the engine' || { echo 'FAILED the engine: node24 --test tests/tab-engine.test.mjs'; rc=1; }
tests/compilers/run.sh "$PWD/tests/tab-engine/one.sh" d8 || rc=1
f=$PWD/tests/node-stack/worker-deep.js; tests/engine.sh wasm node > /dev/null; diff <(node24 "$f") <(tests/tab-engine/one.sh node "$f" 2> /dev/null) && echo 'ok a deep Worker' || { echo 'FAILED a deep Worker'; rc=1; }
tests/run.sh node "$node" 40 --engine site 2>&1 || rc=1
tests/run.sh mjsunit "$v8" 40 --engine site --variants default,stress_maglev 2>&1 || rc=1
exit $rc
