#!/bin/bash
# sea.sh <empty folder>, with the env of a checkout: makes a single executable of each kind with the WebAssembly node on the Node host, and runs it. Each prints two lines; from a snapshot process.argv has the program twice more (Node.js does so) and require is that of the snapshot.
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; cd "$1" || exit 1; cp "$here/sea.cjs" .; P=${NW_PROGRAMS:?source the env first}; printf 'text \xe2\x82\xac' > t.txt; printf '\x00\x01\xff' > b.bin
run () { timeout -k 5 100 "$NW_NODE24" --experimental-wasm-exnref --wasm-lazy-validation --max-old-space-size=4096 --no-wasm-code-gc "$NW_HOST/scripts/wasix-run.mjs" --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA="$P/icudt.dat" "$@"; echo "-- $?"; }
for k in plain cache snap; do echo "{\"executable\":\"$P/node\",\"main\":\"sea.cjs\",\"output\":\"app-$k\",\"disableExperimentalSEAWarning\":true,\"useCodeCache\":$([ $k = cache ] && echo true || echo false),\"useSnapshot\":$([ $k = snap ] && echo true || echo false),\"assets\":{\"t\":\"t.txt\",\"b\":\"b.bin\"}}" > $k.json
  echo "== $k"; run "$P/node" --build-sea $k.json > $k.log 2>&1 || cat $k.log; run "$PWD/app-$k" a b 2>&1; rm -f app-$k; done
