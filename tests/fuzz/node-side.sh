#!/bin/bash
# node-side.sh [flags] programs.js -- <file> <asm> [show]: programs.js on this computer's node24, an older V8, for when no native d8 is built: NW_NATIVE_D8=<this file>. A flag it does not know is left out.
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; node=$NW_ROOT/bin/node24; flags=()
while [ $# -gt 0 ] && [ "$1" != -- ]; do case $1 in *.js) ;; --single-threaded | --deopt-every* | --no-wasm-lazy-compilation) ;; *) flags+=("$1") ;; esac; shift; done; shift
exec "$node" --allow-natives-syntax --experimental-wasm-exnref "${flags[@]}" "$here/node-side.cjs" "$@"
