#!/bin/bash
# packages.sh: installs better-sqlite3, bcrypt and bufferutil from npm, compiles their add-ons as `orivon-node-wasm rebuild` does, and compares what packages.js prints on this computer's
# Node.js, with the packages' own machine code, and on the WebAssembly node. Needs npm's registry.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; unset ORIVON_BUILD
export PATH=$NW_ROOT/node24/bin:$PATH; w=$NW_REPO/out/packages; disk=${NW_DISK:-${W:-$NW_ROOT}/root}; mkdir -p "$w"; cd "$w"
[ -d node_modules/bcrypt ] || { echo '{"private":true}' > package.json; npm install --ignore-scripts --no-audit --no-fund better-sqlite3@13.2.0 bcrypt@6.0.0 bufferutil@4.3.0; }
bash "$NW_REPO/scripts/addon-files.sh" "$w/program"; ln -sfn "$SRC/deps/npm" "$w/program/npm"
ORIVON_NODE_PROGRAM=$w/program node "$NW_REPO/plugin/addons/cli.js" rebuild
engine=$(bash "$here/../engine.sh" wasm node | tail -1); to=$disk/tmp/nw-packages; rm -rf "$to"; mkdir -p "$to"
cp -r node_modules "$to/"; cp -r node_modules/.orivon-addons/node_modules/. "$to/node_modules/"; rm -rf "$to"/node_modules/.orivon-addons "$to"/node_modules/*/prebuilds; cp "$here/packages.js" "$to/"; cp "$here/packages.js" .
node packages.js > native.txt 2>&1; (cd /tmp; env -i PATH="$PATH" "$engine" /tmp/nw-packages/packages.js) > wasm.txt 2>&1 || true
rm -f a*.db*; diff native.txt wasm.txt && echo "the same: $(wc -l < native.txt) lines"
