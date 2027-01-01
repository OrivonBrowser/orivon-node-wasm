#!/bin/bash
# steps.sh: makes steps.cc with a memory of 4 GB and one of 1 GB, as it is linked and as ship.mjs makes it, and runs each three times. Needs a tree of sources ($SRC), the kit and the host.
set -uo pipefail; . "$(dirname "$0")/../../scripts/env.sh"; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT; bad=0 n=0
want=$'overlaps 0 dirty 0 backwards 0\nto the end: every page'
for most in 65536 16384; do
  orivon-c++ -std=c++20 -O2 -pthread -I"$SRC/deps/v8" -DV8_HOST_ARCH_WASM=1 -DMOST=$most -Wl,--max-memory=$((most * 65536)) "$NW_REPO/tests/memory/steps.cc" -o "$t/linked.wasm" || exit 1
  "$NW_ROOT/bin/node24" "$NW_REPO/scripts/ship.mjs" "$t/linked.wasm" "$t/shipped.wasm" --no-optimize | grep 'memory\.'
  for what in linked 'shipped own'; do for i in 1 2 3; do set -- $what; n=$((n + 1)); got=$(timeout -k 5 120 "$NW_ROOT/bin/node24" --experimental-wasm-exnref "$NW_HOST/scripts/wasix-run.mjs" "$t/$1.wasm" ${2:-}); rc=$?
    [ "$rc" = 0 ] && [ "$got" = "$want" ] || { bad=$((bad + 1)); echo "WRONG $1 of $most pages: ends with $rc: $got"; }; done; done; done
echo "steps: $n runs, $((n - bad)) right"; [ $bad = 0 ]
