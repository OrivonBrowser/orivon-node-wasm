#!/bin/bash
# site.sh <folder with node and icudt.dat> <new folder>: the site page.mjs opens, <new folder>/site/dist-orivon, and the root host.mjs runs, <new folder>/root, of one program.
# ORIVON_SDK: a checkout of orivon-sdk with its packages; NW_APP: a folder with node_modules that holds express; NW_HOST: the host's checkout.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); repo=$(cd "$here/../.." && pwd); from=$(cd "$1" && pwd); mkdir -p "$2"; to=$(cd "$2" && pwd)
mkdir -p "$to"/{program,root/usr/bin,root/usr/lib/node,root/app,root/tmp,site/site,site/node_modules}
cp "$from/node" "$to/program/node.wasm"; cp "$from/icudt.dat" "$to/program/"
# A stand-in of the papers: this site is opened here alone.
echo "SHA-256 $(sha256sum < "$to/program/node.wasm" | cut -d' ' -f1)" > "$to/program/SOURCE.txt"; echo . > "$to/program/THIRD-PARTY-NOTICES"; echo . > "$to/program/COPYING.AGPL-3.0"
ln -f "$to/program/node.wasm" "$to/root/usr/bin/node"; ln -f "$to/program/icudt.dat" "$to/root/usr/lib/node/icudt.dat"
cp "$here"/{child-worker,phases,script,server}.js "$to/root/app/"; cp -r "$NW_APP/node_modules" "$NW_APP/package.json" "$to/root/app/"
cp -r "$NW_APP/node_modules/." "$to/site/node_modules/"; cp "$here"/{child-worker,phases,script,server}.js "$to/site/"; cp "$here"/page/* "$to/site/site/"
echo '{ "name": "starts", "version": "1.0.0", "dependencies": { "express": "*" }, "devDependencies": { "orivon-sdk": "*", "orivon-node-wasm": "*" } }' > "$to/site/package.json"
echo '{ "framework": "html", "out": "dist-orivon", "plugins": { "orivon-node-wasm": { "start": "node script.js", "connect": "127.0.0.1:*", "memory": "2GiB" } } }' > "$to/site/orivon.json"
ln -sfn "$ORIVON_SDK/packages/orivon-sdk" "$to/site/node_modules/orivon-sdk"; ln -sfn "$repo/plugin" "$to/site/node_modules/orivon-node-wasm"
cd "$to/site"; ORIVON_NODE_PROGRAM=$to/program ORIVON_SHIM_ROOT=$NW_HOST "$NW_ROOT/bin/node24" "$ORIVON_SDK/packages/sdk/bin/orivon-sdk.js" build
