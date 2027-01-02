#!/bin/bash
# run.sh <d8> [--record]: WebAssembly that goes to the engine nearly as it came (V8's flag --wasm-direct). Each program here runs as it does by itself, with every module direct at once, the same with nearly every function in parts, and with none, and says what
# the native d8 says (`<name>.txt`, written by --record; `nested.txt` and `dispatch.txt` by Node.js 24 of this computer). `tools/` holds programs to measure with: `tools/get.sh` fetches their packages.
# run.sh --tab d8|node: the same in a page of $CHROME (tests/tab-engine/one.sh), with the stack that the engine gives there.
set -u
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; tab=; [ "$1" != --tab ] || { tab=1; shift; "$here/../engine.sh" wasm --files > /dev/null; "$here/../engine.sh" wasm "$1" > /dev/null; set -- "$SRC/out/Release/$1"; }
d8=$(realpath "$1"); cd "$SRC/deps/v8" || exit 1; bad=0
# The engine of a tab has 984 KB of stack, and this host gives 8 MB where nobody says otherwise.
flags="--expose-gc --allow-natives-syntax ${EXTRA:-}"
if [ "${2:-}" = --record ]; then for f in "$here"/*.js; do "$NW_ROOT/native/out/Release/d8" $flags "$f" 2>&1 | sed "s,$here/,,g" > "${f%.js}.txt"; done; exit; fi
start () { # start <options of the host> -- <arguments>: the program, on the host in Node.js or in a tab. What one.sh says itself, the browser and the time, is its last line.
  local own=(); while [ "$1" != -- ]; do own+=("$1"); shift; done; shift
  if [ -n "$tab" ]; then timeout -k 5 ${LIMIT:-300} "$here/../tab-engine/one.sh" "$(basename "$d8")" "$@" 2>&1 < /dev/null | grep -v "^Chrome/[0-9.]*: 0 after [0-9]* ms$"; return; fi
  timeout -k 5 ${LIMIT:-300} "$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=4096 "$NW_HOST/scripts/wasix-run.mjs" "${own[@]}" --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA="$(dirname "$d8")/icudt.dat" "$d8" "$@" 2>&1 < /dev/null; }
# run.sh <node>: the programs of node/, which need its Workers, and what Node.js 24 of this computer says of them.
if [[ $(basename "$1") = node* ]]; then for f in "$here"/node/*.cjs; do for way in --wasm-direct-eager --no-wasm-direct; do
  got=$(start -- $way "$f")
  if [ "$got" = "$("$NW_ROOT/bin/node24" "$f" 2>&1)" ]; then echo "ok   $(basename "$f") $way"; else echo "BAD  $(basename "$f") $way"; head -5 <<< "$got"; bad=1; fi; done; done; exit $bad; fi
for f in "$here"/${ONLY:-*}.js; do for way in "" --wasm-direct-eager "--wasm-direct-eager --wasm-code-max-whole-joins=20 --wasm-code-part-joins=8" --no-wasm-direct; do
  all=$(start --engine-stack 1 -- $flags --trace-wasm-direct $way "$f" | sed "s,$here/,,g")
  # A build that makes no direct code at all would say all the rest right too.
  made=$(grep -c "^\[direct code: [0-9]" <<< "$all"); got=$(grep -v "^\[direct code: " <<< "$all")
  case $way in --wasm-direct-eager*) [ "$made" != 0 ] || got="no direct code was made" ;; --no*) [ "$made" = 0 ] || got="direct code was made" ;; esac
  if [ "$got" = "$(cat "${f%.js}.txt")" ]; then echo "ok   $(basename "$f") $way"; else echo "BAD  $(basename "$f") $way"; diff <(echo "$got") "${f%.js}.txt" | head -12; bad=1; fi
done; done; exit $bad
