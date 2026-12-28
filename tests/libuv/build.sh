#!/bin/bash
# build.sh [wasm] [linux]: libuv's own tests from $SRC/deps/uv, with the kit and for this computer, in $UVT/{wasm,linux}/run-tests.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; UVT=${UVT:-/tmp/libuv-tests}; cd "$SRC/deps/uv"
list () { sed -n "/^$1/,/)/p" CMakeLists.txt | grep -oE '(src|test)/[A-Za-z0-9_/.-]*\.c' | sort -u; }
lib="$(list 'set(uv_sources') $(printf 'src/unix/%s.c ' async core dl fs getaddrinfo getnameinfo loop-watcher loop pipe poll process proctitle random-devurandom signal stream tcp thread tty udp linux procfs-exepath random-getrandom random-sysctl-linux)"
tests="test/runner-unix.c $(sed -n '/list(APPEND uv_test_sources$/,/)/p' CMakeLists.txt | grep -oE 'test/[A-Za-z0-9_-]*\.c' | sort -u)"
flags="-g1 -O2 -std=gnu11 -Iinclude -Isrc -Itest -D_GNU_SOURCE -D_FILE_OFFSET_BITS=64 -D_LARGEFILE_SOURCE -fno-strict-aliasing -Wno-unused-parameter"
mk () { # mk <compiler> <ar> <folder> <what linking takes>
  local s o a= t= f; mkdir -p "$3"; echo "all: $3/run-tests"
  for s in $lib $tests; do o=$3/$(echo "${s%.c}" | tr / _).o; f=
    [ "$1" = orivon-cc ] && case $s in test/runner-unix.c) f=-Dfork=vfork ;; test/test-fork.c | test/test-pipe-close-stdout-read-stdin.c) f="-Dfork=orivon_no_fork -include sys/types.h -Wno-implicit-function-declaration" ;; esac
    printf '%s: %s\n\t@%s %s %s -c $< -o $@\n' "$o" "$s" "$1" "$flags" "$f"; case $s in src/*) a="$a $o" ;; *) t="$t $o" ;; esac; done
  [ "$1" = orivon-cc ] && { printf '%s/extra.o: %s/extra.c\n\t@%s -O2 -c $< -o $@\n' "$3" "$here" "$1"; t="$t $3/extra.o"; }
  printf '%s/libuv.a:%s\n\t@%s crs $@ $^\n%s/run-tests:%s %s/libuv.a\n\t@%s -o $@ $^ %s\n' "$3" "$a" "$2" "$3" "$t" "$3" "$1" "$4"; }
clang -O1 -o $UVT/lo-up "$here/lo-up.c" 2>/dev/null || { mkdir -p $UVT; clang -O1 -o $UVT/lo-up "$here/lo-up.c"; }
rc=0; for k in ${@:-wasm linux}; do mkdir -p $UVT/$k
  case $k in wasm) mk orivon-cc orivon-ar $UVT/wasm "-Wl,-z,stack-size=8388608" > $UVT/wasm.mk ;; linux) mk clang ar $UVT/linux "-lpthread -ldl -lrt -lutil" > $UVT/linux.mk ;; esac
  make -k -j$JOBS -f $UVT/$k.mk > $UVT/$k.log 2>&1 || { rc=1; grep -E 'error|undefined|multiple' $UVT/$k.log | cut -c1-240 | head -20; }; done; exit $rc
