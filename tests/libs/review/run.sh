#!/bin/bash
# run.sh ct [secrets] [name] | shipped <folder of a kit> [secrets] [name] | build | wasm <program> [args] | timing [runs] [name] | page [runs] [name]: the checks of README.md. Needs an env.sh sourced or found, and
# scripts/build.sh openssl zlib zlib_adler32_simd zlib_data_chunk_simd simdutf. OUT is where programs go. OPT=0 leaves out the wasm-opt -Os that a shipped program gets.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../../scripts/env.sh"; out=${OUT:-/tmp/nw-review}; mkdir -p "$out"; O=$SRC/out/Release/obj; B=$KIT/toolchain/binaryen/bin; cd "$here"
features=(); for f in threads bulk-memory bulk-memory-opt simd exception-handling tail-call reference-types multivalue mutable-globals nontrapping-float-to-int sign-ext extended-const call-indirect-overlong; do features+=("--enable-$f"); done
crypto=(-O2 -pthread -Wno-deprecated-declarations "-I$SRC/deps/openssl/openssl/include"); mapfile -t zlib < <(find "$O/deps/zlib" -name '*.a'); node=(timeout -k 5 "${LIMIT:-3600}" "$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=3000)
library=("$O/deps/openssl/libopenssl.a" "${zlib[@]}")
shipped () { if [ "${OPT:-1}" = 1 ]; then "$B/wasm-opt" "${features[@]}" -Os --skip-pass=inlining-optimizing --skip-pass=inlining -g "$1" -o "$2"; else cp "$1" "$2"; fi; }
what=${1:-ct}; shift || true
case $what in
  ct) orivon-cc "${crypto[@]}" ct.c "${library[@]}" -Wl,--export=ct,--export=ct_name -o "$out/ct.raw" && shipped "$out/ct.raw" "$out/ct.wasm" && "$B/wasm-opt" "${features[@]}" --instrument-memory --log-execution -g "$out/ct.wasm" -o "$out/ct.traced" || exit 1
    "${node[@]}" trace.mjs "$out/ct.traced" "${1:-8}" "${2:-}" ;;
  # The same operations by the code of the file a site ships: node and node.names of that folder. Its memory is node's, so a run takes some GB and minutes.
  shipped) p=${1:?a folder with node and node.names}; S=$SRC/deps/openssl/openssl
    ORIVON_BUILD=pic orivon-cc -shared "${crypto[@]}" -fPIC "-I$S/crypto/ec" "-I$S" ct.c ct-side.c -Wl,--export=ct,--export=ct_name -Wno-unused-command-line-argument -o "$out/ct.so" && "${node[@]}" named-exports.mjs "$p/node" "$p/node.names" "$out/shipped.wasm" "$out/ct.so" &&
      "$B/wasm-opt" "${features[@]}" --enable-gc --instrument-memory --log-execution -g "$out/shipped.wasm" -o "$out/shipped.traced" || exit 1
    rm "$out/shipped.wasm"; SIDE=$out/ct.so "${node[@]}" --max-old-space-size=6000 trace.mjs "$out/shipped.traced" "${2:-8}" "${3:-}" ;;
  timing | page) orivon-cc "${crypto[@]}" timing.c "${library[@]}" -o "$out/timing.raw" && shipped "$out/timing.raw" "$out/timing.wasm" || exit 1
    [ $what = timing ] && "${node[@]}" timing.mjs "$out/timing.wasm" "${1:-1000000}" "${2:-}" || "${node[@]}" timing-page.mjs "$out/timing.wasm" "${1:-1000000}" "${2:-}" ;;
  build) for p in ciphers numbers kat wiped; do orivon-cc "${crypto[@]}" $p.c "${library[@]}" -o "$out/$p.wasm" || exit 1; done
    orivon-cc -O2 -pthread "-I$SRC/deps/zlib" streams.c "${zlib[@]}" -o "$out/streams.wasm" || exit 1
    S=$SRC/deps/v8/third_party/simdutf; mkdir -p "$out/plain"; sed -E '/^ *# *(ifndef|define|endif)/s/SIMDUTF_([A-Z0-9_]*)H\b/PLAIN_\1H/' "$S/simdutf.h" > "$out/plain/plain.h"; sed 's/#include "simdutf.h"/#include "plain.h"/' "$S/simdutf.cpp" > "$out/plain/plain.cpp"
    orivon-c++ -std=c++20 -O2 -Dsimdutf=simdutf_plain "-I$out/plain" "-I$S" -c "$out/plain/plain.cpp" -o "$out/plain/plain.o" && orivon-c++ -std=c++20 -O2 -pthread "-I$S" "-I$out/plain" text.cpp "$out/plain/plain.o" "$(find "$O" -name libsimdutf.a)" -o "$out/text.wasm" ;;
  wasm) p=$1; shift; "${node[@]}" "$NW_HOST/scripts/wasix-run.mjs" --unmarked --dir / --cwd "$PWD" "$out/$p.wasm" "$@" ;;
  *) sed -n 2,3p "$0"; exit 64 ;;
esac
