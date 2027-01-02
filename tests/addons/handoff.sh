#!/bin/bash
# handoff.sh [<engine>]: two threads of an add-on take turns in one V8, each in the middle of its own calls (handoff/): what handoff.js prints on this computer's Node.js, with its own machine code, and on the WebAssembly node (`node-host`, or `node-tab`).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; unset ORIVON_BUILD
to=$NW_REPO/out/handoff; mkdir -p "$to"; cd "$to"; cp "$here/handoff/handoff.js" .
[ -d headers ] || (cd "$SRC"; python3 tools/install.py install --silent --headers-only --prefix / --dest-dir "$to/headers")
g++ -std=c++20 -shared -fPIC -DNODE_GYP_MODULE_NAME=handoff -I"$NW_ROOT/node24/include/node" "$here/handoff/handoff.cc" -o native.node
"$NW_ROOT/bin/node24" "$NW_REPO/plugin/addons/cc.js" --c++ -std=c++20 -shared -O1 -Wno-everything -DNODE_GYP_MODULE_NAME=handoff -Iheaders/include/node "$here/handoff/handoff.cc" -o wasm.node
F="--allow-natives-syntax --no-concurrent-osr"
"$NW_ROOT/bin/node24" $F handoff.js ./native.node > native.txt
timeout -k 5 ${NW_LIMIT:-300} "${1:-node-host}" $F "$to/handoff.js" "$to/wasm.node" | grep -v "^Chrome/" > wasm.txt || echo "ended with $?" >> wasm.txt
diff native.txt wasm.txt && echo "handoff: as native ($(wc -l < native.txt) lines)"
