#!/bin/bash
# run.sh [name...]: builds each program here against the libraries Node's build made for WebAssembly and against the same
# libraries built for Linux, runs both and compares what they print. NATIVE is a tree of the same Node.js, configured
# with --openssl-no-asm --experimental-quic and its library targets built. Where a tree is configured apart for them:
# SRC_ICU and NATIVE_ICU (full ICU, targets icui18n icuucx icudata), SRC_TEMPORAL and NATIVE_TEMPORAL (Temporal, target
# gen/<rust target>/release/libnode_crates.a).
here=$(cd "$(dirname "$0")" && pwd)
. "$here/../../scripts/env.sh"
NATIVE=${NATIVE:-$NW_ROOT/native}
out=${OUT:-/tmp/nw-libs}; mkdir -p $out
inc () { local d=$1/deps v=$1/deps/v8/third_party
  echo "-I$d/zlib -I$d/brotli/c/include -I$d/zstd/lib -I$d/cares/include -I$d/llhttp/include -I$d/nghttp2/lib/includes -I$d/ngtcp2/nghttp3/lib/includes -I$d/ngtcp2/ngtcp2/lib/includes -I$d/ngtcp2/ngtcp2/crypto/includes -I$d/openssl/openssl/include -I$d/sqlite -I$d/simdjson -I$v/simdutf -I$d/ada -I$d/nbytes/include -I$d/histogram/include -I$d/merve -I$d/ncrypto -I$v/highway/src -I$v/abseil-cpp -I$d/LIEF/include -I$d/uvwasi/include -I$d/uv/include -I$d/icu-small/source/common -I$d/icu-small/source/i18n -DU_STATIC_IMPLEMENTATION -I$d/crates/vendor/temporal_capi-v0_2/bindings/cpp"
}
libs () { local n; for n in zlib llhttp_sse42 zlib_data_chunk_simd zlib_adler32_simd zlib_crc32_simd zlib_arm_crc32 brotli zstd cares llhttp nghttp2 nghttp3 ngtcp2 sqlite simdjson simdutf ada nbytes histogram merve ncrypto highway abseil liblief uvwasi uv openssl icui18n icuucx icudata icustubdata node_crates; do
  find $1/out/Release/obj $1/out/Release/gen -name "lib$n.a" -o -name "$n.a" 2> /dev/null | head -1; done; }
# libuv is another part's: where its archive does not link yet (process.c), the objects that compiled make one.
uvpart () { [ -f $SRC/out/Release/obj/deps/uv/libuv.a ] || { rm -f $out/libuv.a; # process.c needs fork(); what else it defines is stood in for here.
  printf 'int uv__process_init(void *a) { return 0; }\nvoid uv__process_close(void *a) {}\n' > $out/uvstub.c; orivon-cc -c $out/uvstub.c -o $out/uvstub.o
  find $SRC/out/Release/obj/deps/uv -name '*.o' | xargs orivon-ar rcs $out/libuv.a $out/uvstub.o; echo $out/libuv.a; }; }
flags () { case $1 in
  highway) [ $2 = wasm ] && echo -msimd128 ;;
  nghttp2) echo -DNGHTTP2_STATICLIB ;; quic) echo -DNGHTTP3_STATICLIB -DNGTCP2_STATICLIB ;;
  esac; }
one () { # one <name> <wasm|linux>
  local src tree cc cxx
  if [ $2 = wasm ]; then tree=$SRC; cc=orivon-cc; cxx=orivon-c++; else tree=$NATIVE; cc=${HOSTCC:-clang}; cxx=${HOSTCXX:-clang++}; fi
  case $1.$2 in icu.wasm) tree=${SRC_ICU:-$tree} ;; icu.linux) tree=${NATIVE_ICU:-$tree} ;;
    temporal.wasm) tree=${SRC_TEMPORAL:-$tree} ;; temporal.linux) tree=${NATIVE_TEMPORAL:-$tree} ;; esac
  [ $1.$2 != icu.wasm ] || cp $tree/out/Release/icudt.dat $out/ || return 1
  src=$(ls $here/$1.c $here/$1.cpp 2> /dev/null | head -1)
  local comp="$cc" std=; case $src in *.cpp) comp=$cxx; std=-std=c++20 ;; esac
  local obj=$out/$1.$2.o; mkdir -p $(dirname $obj)
  timeout 600 $comp $std -O1 -pthread $(flags $1 $2) $(inc $tree) -I$here -c $src -o $obj || return 1
  timeout 600 $cxx -pthread $obj -Wl,--start-group $(libs $tree) $([ $2 = wasm ] && uvpart) -Wl,--end-group -lm -lffi -o $out/$1.$2 2> $out/$1.$2.link || { grep -m5 'error\|undefined' $out/$1.$2.link; return 1; }
}
run () { # run <name> <wasm|linux>: stdout to $out/<name>.<system>.txt
  [ $1 = icu ] || rm -f $out/icudt.dat
  local args=; [ $1 = lief ] && args="/bin/true $out/lief.$2.elf"
  if [ $2 = wasm ]; then local data=; [ ! -f $out/icudt.dat ] || data="--env NODE_ICU_DATA=$out/icudt.dat"
    (cd $out && timeout -k 5 300 $NW_ROOT/bin/node24 --experimental-wasm-exnref $NW_HOST/scripts/wasix-run.mjs --unmarked --dir / --cwd $out $data $out/$1.$2 $args); else timeout -k 5 300 $out/$1.$2 $args; fi > $out/$1.$2.txt 2> $out/$1.$2.err
}
names=${*:-$(cd $here && ls *.c *.cpp | sed 's/\.c\(pp\)*$//' | grep -v '^temporal$\|^icu$')}
bad=0
for n in $names; do
  # bench/<name>: a speed, not an answer: Linux beside WebAssembly. FILTER keeps the lines that hold it.
  case $n in bench/*) if one $n wasm && one $n linux; then
      (cd $out && $out/$n.linux ${FILTER:-}) > $out/$n.linux.txt || bad=1
      if (cd $out && timeout -k 5 600 $NW_ROOT/bin/node24 --experimental-wasm-exnref $NW_HOST/scripts/wasix-run.mjs --unmarked --dir / --cwd $out $out/$n.wasm ${FILTER:-}) > $out/$n.wasm.txt 2> $out/$n.wasm.err; then :; else bad=1; tail -3 $out/$n.wasm.err; fi
      paste -d'|' $out/$n.wasm.txt $out/$n.linux.txt | awk -F'|' '{ split($1, a, /  +/); split($2, b, /  +/); w = a[2] + 0; l = b[2] + 0; printf "%-24s wasm %12.1f  linux %12.1f  %5.2f %s\n", a[1], w, l, l ? w / l : 0, substr(a[2], index(a[2], " ") + 1) }'
    else echo "FAIL $n (build)"; bad=1; fi; continue ;; esac
  if one $n wasm && one $n linux; then
    run $n wasm; w=$?; run $n linux; l=$?
    if [ $w = 0 ] && [ $l = 0 ] && cmp -s $out/$n.wasm.txt $out/$n.linux.txt; then echo "OK   $n ($(wc -l < $out/$n.wasm.txt) lines)"
    else echo "DIFF $n (exit $w, Linux $l)"; diff $out/$n.wasm.txt $out/$n.linux.txt | head -8; tail -3 $out/$n.wasm.err; bad=1; fi
  else echo "FAIL $n (build)"; bad=1; fi
done
exit $bad
