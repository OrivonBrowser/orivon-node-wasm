#!/bin/bash
# pack.sh <folder with d8 and icudt.dat> <deps/v8 of the tree they were built from> <out.tar.gz>: what .github/workflows/machines.yml takes from a pre-release. Prints its SHA-256.
set -euo pipefail
P=$(cd "$1" && pwd) V=$(cd "$2" && pwd) out=$3; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
mkdir -p "$t/test/mjsunit/wasm"; cp "$P/d8" "$P/icudt.dat" "$t/"; cp "$V/test/mjsunit/wasm/wasm-module-builder.js" "$t/test/mjsunit/wasm/"
tar c --sort=name --owner=0 --group=0 --mtime=@0 -C "$t" d8 icudt.dat test | gzip -n -9 > "$out"
sha256sum "$out"
