#!/bin/bash
# bad.sh: compiles the add-ons of bad.c and runs bad.js on the WebAssembly node: wrong add-ons end in an error with their name.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; unset ORIVON_BUILD
engine=$(bash "$here/../engine.sh" wasm node | tail -1); disk=${NW_DISK:-${W:-$NW_ROOT}/root}; to=$disk/tmp/nw-bad; mkdir -p "$to"; cp "$here/bad.js" "$to/"
for name in $(sed -n 's/.*defined(BAD_\([a-z]*\)).*/\1/p' "$here/bad.c" | sort -u); do
  "$NW_ROOT/bin/node24" "$NW_REPO/plugin/addons/cc.js" -shared -O1 -Wno-everything "-DBAD_$name" "-I$SRC/src" "$here/bad.c" -o "$to/$name.node"; done
cd /tmp; exec env -i PATH="$PATH" "$engine" /tmp/nw-bad/bad.js /tmp/nw-bad
