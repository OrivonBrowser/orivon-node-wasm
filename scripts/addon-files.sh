#!/bin/bash
# addon-files.sh <program folder>: puts there what `orivon-node-wasm rebuild` compiles add-ons with: include/node (Node's headers, with the settings of this build) and symbols.txt (the
# names that the program gives an add-on, from the build of `node`) and runnable.mjs (the host's rewriting of a program, done once as an add-on is built). Node's own npm, whose node-gyp it runs, lies in that folder already.
set -euo pipefail
. "$(dirname "$0")/env.sh"; to=$(realpath -m "${1:?a folder}"); mkdir -p "$to"
rm -rf "$to/include"; (cd "$SRC"; python3 tools/install.py install --silent --headers-only --prefix / --dest-dir "$to")
cp "$SRC/out/Release/addon-symbols.txt" "$to/symbols.txt"
# From the folder of the host: esbuild writes the paths of its sources as they are from where it runs.
cd "$NW_HOST"; node_modules/.bin/esbuild src/shim/wasix/kernel/programs/prepare.ts --bundle --platform=node --format=esm --log-level=error --outfile="$to/runnable.mjs"
