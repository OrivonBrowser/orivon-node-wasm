#!/bin/bash
# readlink-calls.sh: readlink asks the host once, as Linux's is one call: tools that resolve paths (webpack, Next.js) read a link's text tens of
# thousands of times, and each question is a turn to the host and back. NODE_WASM as tests/smoke/run.sh takes it.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; wasm=${NODE_WASM:-$SRC/out/Release/node}
NW_ICU=${NW_ICU:-$(ls $SRC/deps/icu-tmp/icudt*l.dat $(dirname "$wasm")/icudt.dat 2>/dev/null | head -1)}
t=$(mktemp -d /tmp/readlink-calls.XXXXXX); trap 'rm -rf "$t"' EXIT
cat > "$t/t.js" <<'JS'
const fs = require('fs'); fs.writeFileSync('f', 'x'); const said = new Set()
for (let i = 0; i < 200; i++) try { fs.readlinkSync('f') } catch (e) { said.add(e.code) }
try { fs.readlinkSync('none') } catch (e) { said.add(e.code) }
console.log([...said].join())
JS
(cd "$t" && ORIVON_WASIX_COUNT=1 timeout -k 5 120 $NW_ROOT/bin/node24 --experimental-wasm-exnref $NW_HOST/scripts/wasix-run.mjs --unmarked --dir / --cwd "$t" --env NODE_ICU_DATA=$NW_ICU "$wasm" t.js) > "$t/out" 2>&1
grep -qx EINVAL,ENOENT "$t/out" || { echo "FAIL readlink-calls: what readlink said"; head -5 "$t/out"; exit 1; }
looks=$(sed -n 's/^calls: .*"syscall 79":\([0-9]*\).*/\1/p' "$t/out")
[ "${looks:-0}" -lt 50 ] || { echo "FAIL readlink-calls: $looks questions about a file beside 201 readlinks"; exit 1; }
echo "ok   readlink-calls (${looks:-0})"
