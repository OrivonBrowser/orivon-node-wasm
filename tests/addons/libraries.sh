#!/bin/bash
# libraries.sh <new folder>: the libraries of the system that the packages `canvas` (with JPEG and GIF) and `zeromq` need, compiled with the kit into <folder>/prefix, from the sources Ubuntu 24.04 publishes. Then
#   ORIVON_PREFIX=<folder>/prefix npx orivon-node-wasm rebuild canvas zeromq
# Wants curl, make, python3 with pip, gperf. About ten minutes on four cores.
set -euo pipefail
. "$(dirname "$0")/../../scripts/env.sh"; unset RUSTFLAGS
to=$(mkdir -p "${1:?a folder}" && cd "$1" && pwd); at=http://archive.ubuntu.com/ubuntu/pool/main
export ORIVON_BUILD=pic ORIVON_PREFIX=$to/prefix PYTHONPATH=$to/python; mkdir -p "$to"/{dl,src,python,prefix/lib/pkgconfig,done}
[ -d "$to/python/mesonbuild" ] || python3 -m pip install -q --target "$to/python" meson==1.9.1 2> /dev/null
# What a build finds out by running a program, it runs on the host.
mkdir -p "$to/bin"; printf '#!/bin/sh\nexec %s --experimental-wasm-exnref %s "$@"\n' "$NW_ROOT/bin/node24" "$NW_HOST/scripts/wasix-run.mjs" > "$to/bin/wasix-run"; chmod +x "$to/bin/wasix-run"; export PATH=$to/bin:$PATH
get () { # get <name> <path below $at> <sha256>: unpacks it into src/<name>
  local f=$to/dl/${2##*/}; [ -d "$to/src/$1" ] && return; [ -f "$f" ] || curl -fsSL --retry 4 "$at/$2" -o "$f"
  echo "$3  $f" | sha256sum -c --quiet; mkdir -p "$to/src/$1"; tar xf "$f" -C "$to/src/$1" --strip-components=1; }
once () { local n=$1; shift; [ -e "$to/done/$n" ] && return; echo "$n"; ( cd "$to/src/$n"; "$@" ) > "$to/$n.log" 2>&1 || { echo "$n failed:"; tail -25 "$to/$n.log"; exit 1; }; touch "$to/done/$n"; }
auto () { orivon-configure --prefix="$ORIVON_PREFIX" --enable-static --disable-shared "$@" && make -j"$JOBS" && make install; }
mes () { rm -rf build; python3 -m mesonbuild.mesonmain setup build --cross-file "$KIT/share/orivon.meson" --prefix="$ORIVON_PREFIX" --libdir=lib --default-library=static --buildtype=release --wrap-mode=nodownload "$@" && ninja -C build -j"$JOBS" install; }
# GObject calls a handler of a signal through libffi where it has no function of C for its arguments, which nothing that draws text does. No libffi knows this processor: these say so and stop.
ffi () { mkdir -p "$ORIVON_PREFIX/include"; cat > "$ORIVON_PREFIX/include/ffi.h" <<'C'
#pragma once
#include <stddef.h>
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef unsigned long ffi_arg; typedef signed long ffi_sarg;
typedef enum { FFI_OK, FFI_BAD_TYPEDEF, FFI_BAD_ABI, FFI_BAD_ARGTYPE } ffi_status;
typedef enum { FFI_FIRST_ABI, FFI_DEFAULT_ABI = FFI_FIRST_ABI } ffi_abi;
typedef struct _ffi_type { size_t size; unsigned short alignment, type; struct _ffi_type **elements; } ffi_type;
typedef struct { ffi_abi abi; unsigned nargs; ffi_type **arg_types; ffi_type *rtype; unsigned bytes, flags; } ffi_cif;
typedef struct { ffi_cif *cif; void (*fun)(ffi_cif *, void *, void **, void *); void *user_data; } ffi_closure;
extern ffi_type ffi_type_void, ffi_type_uint8, ffi_type_sint8, ffi_type_uint16, ffi_type_sint16, ffi_type_uint32, ffi_type_sint32, ffi_type_uint64, ffi_type_sint64, ffi_type_float, ffi_type_double, ffi_type_pointer;
#define ffi_type_uchar ffi_type_uint8
#define ffi_type_schar ffi_type_sint8
#define ffi_type_ushort ffi_type_uint16
#define ffi_type_sshort ffi_type_sint16
#define ffi_type_uint ffi_type_uint32
#define ffi_type_sint ffi_type_sint32
#define ffi_type_ulong ffi_type_uint32
#define ffi_type_slong ffi_type_sint32
#define FFI_TYPE_STRUCT 13
#define FFI_FN(f) ((void (*)(void))f)
ffi_status ffi_prep_cif(ffi_cif *, ffi_abi, unsigned, ffi_type *, ffi_type **);
void ffi_call(ffi_cif *, void (*)(void), void *, void **);
void *ffi_closure_alloc(size_t, void **); void ffi_closure_free(void *);
ffi_status ffi_prep_closure_loc(ffi_closure *, ffi_cif *, void (*)(ffi_cif *, void *, void **, void *), void *, void *);
#ifdef __cplusplus
}
#endif
C
  cat > ffi.c <<'C'
#include <ffi.h>
#include <stdio.h>
#include <stdlib.h>
#define T(name, bytes) ffi_type ffi_type_##name = { bytes, bytes, 0, 0 };
T(void, 1) T(uint8, 1) T(sint8, 1) T(uint16, 2) T(sint16, 2) T(uint32, 4) T(sint32, 4) T(uint64, 8) T(sint64, 8) T(float, 4) T(double, 8) T(pointer, 4)
static void none(void) { fputs("libffi: not for this processor\n", stderr); abort(); }
ffi_status ffi_prep_cif(ffi_cif *a, ffi_abi b, unsigned c, ffi_type *d, ffi_type **e) { none(); return FFI_BAD_ABI; }
void ffi_call(ffi_cif *a, void (*b)(void), void *c, void **d) { none(); }
void *ffi_closure_alloc(size_t a, void **b) { return 0; }
void ffi_closure_free(void *a) {}
ffi_status ffi_prep_closure_loc(ffi_closure *a, ffi_cif *b, void (*c)(ffi_cif *, void *, void **, void *), void *d, void *e) { return FFI_BAD_ABI; }
C
  orivon-cc -O2 "-I$ORIVON_PREFIX/include" -c ffi.c -o ffi.o; mkdir -p "$ORIVON_PREFIX/lib"; orivon-ar rcs "$ORIVON_PREFIX/lib/libffi.a" ffi.o
  printf 'prefix=%s\nName: libffi\nDescription: none\nVersion: 3.4.6\nLibs: -L${prefix}/lib -lffi\nCflags: -I${prefix}/include\n' "$ORIVON_PREFIX" > "$ORIVON_PREFIX/lib/pkgconfig/libffi.pc"; }
zlib () { orivon-configure --static --prefix="$ORIVON_PREFIX" && make -j"$JOBS" libz.a && make install; }
expat () { cd expat; ./buildconf.sh; auto --without-docbook --without-examples --without-tests; }
jpeg () { cmake -S . -B build -G "Unix Makefiles" "-DCMAKE_TOOLCHAIN_FILE=$KIT/share/orivon.cmake" -DORIVON_BUILD=pic "-DCMAKE_INSTALL_PREFIX=$ORIVON_PREFIX" "-DCMAKE_INSTALL_LIBDIR=$ORIVON_PREFIX/lib" -DCMAKE_BUILD_TYPE=Release -DENABLE_SHARED=0 -DWITH_SIMD=0 && make -C build -j"$JOBS" install; }
gif () { make CC=orivon-cc AR=orivon-ar RANLIB=orivon-ranlib CFLAGS="-O2 -std=gnu99" libgif.a && cp libgif.a "$ORIVON_PREFIX/lib/" && cp gif_lib.h "$ORIVON_PREFIX/include/"; }
zeromq () { cmake -S . -B build -G "Unix Makefiles" "-DCMAKE_TOOLCHAIN_FILE=$KIT/share/orivon.cmake" -DORIVON_BUILD=pic "-DCMAKE_INSTALL_PREFIX=$ORIVON_PREFIX" "-DCMAKE_INSTALL_LIBDIR=$ORIVON_PREFIX/lib" -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED=OFF -DBUILD_TESTS=OFF -DWITH_PERF_TOOL=OFF -DENABLE_DRAFTS=ON -DWITH_LIBSODIUM=OFF -DWITH_DOCS=OFF && make -C build -j"$JOBS" install; }
get zeromq ../universe/z/zeromq3/zeromq3_4.3.5.orig.tar.gz 6c972d1e6a91a0ecd79c3236f04cf0126f2f4dfbbad407d72b4606a7ba93f9c6
get zlib z/zlib/zlib_1.3.dfsg.orig.tar.xz 5eea0322c1c21c75cad3b607ac1c43ff5c71e014b8ac4a34300b5e2b80d02e70
get libpng libp/libpng1.6/libpng1.6_1.6.43.orig.tar.gz fecc95b46cf05e8e3fc8a414750e0ba5aad00d89e9fdf175e94ff041caf1a03a
get pixman p/pixman/pixman_0.42.2.orig.tar.gz ea1480efada2fd948bc75366f7c349e1c96d3297d09a3fe62626e38e234a625e
get expat e/expat/expat_2.6.1.orig.tar.gz 14113ed69357172a0bf5a268793c8b5b01afc77c7a2e5fb8dd0b06cb87c02c4a
get freetype f/freetype/freetype_2.13.2+dfsg.orig.tar.xz 48c78a4194adfcd15a4d089f3206dab8454c311f5577f3ef7eaef95f777f86e6
get fontconfig f/fontconfig/fontconfig_2.15.0.orig.tar.xz 63a0658d0e06e0fa886106452b58ef04f21f58202ea02a94c39de0d3335d7c0e
get fribidi f/fribidi/fribidi_1.0.13.orig.tar.xz 7fa16c80c81bd622f7b198d31356da139cc318a63fc7761217af4130903f54a2
get harfbuzz h/harfbuzz/harfbuzz_8.3.0.orig.tar.xz 109501eaeb8bde3eadb25fab4164e993fbace29c3d775bcaa1c1e58e2f15f847
get pcre2 p/pcre2/pcre2_10.42.orig.tar.gz c33b418e3b936ee3153de2c61cc638e7e4fe3156022a5c77d0711bcbb9d64f1f
get glib g/glib2.0/glib2.0_2.80.0.orig.tar.xz 8228a92f92a412160b139ae68b6345bd28f24434a7b5af150ebe21ff587a561d
get cairo c/cairo/cairo_1.18.0.orig.tar.xz 243a0736b978a33dee29f9cca7521733b78a65b5418206fef7bd1c3d4cf10b64
get pango p/pango1.0/pango1.0_1.52.1+ds.orig.tar.xz 12d67d8182cbb2ae427406df9bab5ce2ff5619102bf2a0fc6331d80a9914b139
get jpeg libj/libjpeg-turbo/libjpeg-turbo_2.1.5.orig.tar.gz 254f3642b04e309fee775123133c6464181addc150499561020312ec61c1bf7c
get gif g/giflib/giflib_5.2.2.orig.tar.gz be7ffbd057cadebe2aa144542fd90c6838c6a083b5e8a9048b8ee3b66b29d5fb
mkdir -p "$to/src/ffi"; once ffi ffi
once zlib zlib
once libpng auto --disable-tools
once jpeg jpeg
once gif gif
once zeromq zeromq
once pixman mes -Dtests=disabled -Dgtk=disabled -Dlibpng=disabled -Dopenmp=disabled
once expat expat
once freetype mes -Dharfbuzz=disabled -Dbrotli=disabled -Dbzip2=disabled -Dpng=enabled -Dzlib=system
# Fonts and settings are read where Linux has them.
once fontconfig mes -Dtests=disabled -Dtools=disabled -Ddoc=disabled -Dnls=disabled -Dcache-build=disabled --sysconfdir=/etc --localstatedir=/var --datadir=share
once fribidi mes -Dtests=false -Ddocs=false -Dbin=false
once pcre2 auto --enable-jit=no --disable-pcre2grep-callout
# A program that loads add-ons cannot fork: GLib hears so where it would. It has posix_spawn too.
printf '#include <errno.h>\n#include <unistd.h>\nstatic inline pid_t orivon_no_fork(void) { errno = ENOSYS; return -1; }\n#define fork orivon_no_fork\n' > "$to/no-fork.h"
once glib mes "-Dc_args=-include $to/no-fork.h" -Dtests=false -Dselinux=disabled -Dlibmount=disabled -Dman-pages=disabled -Dintrospection=disabled -Dnls=disabled -Dglib_debug=disabled -Dxattr=false -Dbsymbolic_functions=false
once harfbuzz mes -Dtests=disabled -Ddocs=disabled -Dutilities=disabled -Dglib=disabled -Dgobject=disabled -Dcairo=disabled -Dfreetype=enabled -Dbenchmark=disabled -Dicu=disabled
once cairo mes -Dtests=disabled -Dxlib=disabled -Dxcb=disabled -Dglib=enabled -Dspectre=disabled -Dgtk_doc=false -Dsymbol-lookup=disabled -Dfontconfig=enabled -Dfreetype=enabled
once pango mes -Dintrospection=disabled -Dgtk_doc=false -Dinstall-tests=false -Dxft=disabled -Dfontconfig=enabled -Dcairo=enabled -Dfreetype=enabled
echo "ready: ORIVON_PREFIX=$ORIVON_PREFIX"
