#!/bin/bash
# run.sh <d8> [--record]: WebAssembly that goes to the engine nearly as it came (V8's flag --wasm-direct). Each program here runs as it does by itself, with every module direct at once, and with none, and says what
# the native d8 says (`<name>.txt`, written by --record; `nested.txt` and `dispatch.txt` by Node.js 24 of this computer). `tools/` holds programs to measure with: `tools/get.sh` fetches their packages.
set -u
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; d8=$(realpath "$1"); cd "$SRC/deps/v8" || exit 1; bad=0
# The engine of a tab has 984 KB of stack, and this host gives 8 MB where nobody says otherwise.
flags="--expose-gc --allow-natives-syntax"
if [ "${2:-}" = --record ]; then for f in "$here"/*.js; do "$NW_ROOT/native/out/Release/d8" $flags "$f" 2>&1 | sed "s,$here/,,g" > "${f%.js}.txt"; done; exit; fi
# run.sh <node>: the programs of node/, which need its Workers, and what Node.js 24 of this computer says of them.
if [[ $(basename "$1") = node* ]]; then for f in "$here"/node/*.cjs; do for way in --wasm-direct-eager --no-wasm-direct; do
  got=$(timeout -k 5 ${LIMIT:-300} "$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=4096 "$NW_HOST/scripts/wasix-run.mjs" --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA="$(dirname "$d8")/icudt.dat" "$d8" $way "$f" 2>&1 < /dev/null)
  if [ "$got" = "$("$NW_ROOT/bin/node24" "$f" 2>&1)" ]; then echo "ok   $(basename "$f") $way"; else echo "BAD  $(basename "$f") $way"; head -5 <<< "$got"; bad=1; fi; done; done; exit $bad; fi
for f in "$here"/*.js; do for way in "" --wasm-direct-eager --no-wasm-direct; do
  all=$(timeout -k 5 ${LIMIT:-300} "$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=4096 "$NW_HOST/scripts/wasix-run.mjs" --engine-stack 1 --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA="$(dirname "$d8")/icudt.dat" "$d8" $flags --trace-wasm-direct $way "$f" 2>&1 < /dev/null | sed "s,$here/,,g")
  # A build that makes no direct code at all would say all the rest right too.
  made=$(grep -c "^\[direct code: [0-9]" <<< "$all"); got=$(grep -v "^\[direct code: " <<< "$all")
  case $way in --wasm-direct-eager) [ "$made" != 0 ] || got="no direct code was made" ;; --no*) [ "$made" = 0 ] || got="direct code was made" ;; esac
  if [ "$got" = "$(cat "${f%.js}.txt")" ]; then echo "ok   $(basename "$f") $way"; else echo "BAD  $(basename "$f") $way"; diff <(echo "$got") "${f%.js}.txt" | head -12; bad=1; fi
done; done; exit $bad
