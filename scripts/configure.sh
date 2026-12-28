#!/bin/bash
# configure.sh [configure's own options]: configures $SRC for WebAssembly, build files in out/Release. A tree that is configured already is left alone with --if-needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/env.sh"
configured=no; [ "${1:-}" = --if-needed ] && { shift; [ ! -f $SRC/out/Release/build.ninja ] || configured=yes; }
# What gyp calls the emulator: runs a tool of the build, itself WebAssembly, on the host with this computer's files at their real paths.
[ $configured = yes ] && [ -x $NW_ROOT/run-tool ] && exit 0
cat > $NW_ROOT/run-tool.$$ <<R
#!/bin/bash
host="\${NW_HOST:-$NW_ROOT/host}/scripts/wasix-run.mjs" program=\$1 at=(--unmarked --dir /) here=\$PWD; shift
# orivon-shim up to 0.12.1 looks at every file of the disk it is given before a program starts: there the disk is the tree of sources alone.
if ! grep -q -- --unmarked "\$host"; then at=(--dir "$SRC") here=\${PWD#"$SRC"}; set -- "\${@/#"$SRC"/}"; fi
# ICU's data is a file the programs read, which the build leaves where the tools run.
icu=(); [ ! -f "\$PWD/icudt.dat" ] || icu=(--env "NODE_ICU_DATA=\$here/icudt.dat")
# A build that counts (NW_COUNT=1): mksnapshot writes there what it emitted.
[ -z "\${NW_COUNT_DIR:-}" ] || icu+=(--env "NW_COUNT_DIR=\$NW_COUNT_DIR")
exec $NW_ROOT/bin/node24 --experimental-wasm-exnref --max-old-space-size=4096 "\$host" "\${at[@]}" --cwd "\${here:-/}" \${icu[@]+"\${icu[@]}"} "\$program" "\$@"
R
chmod +x $NW_ROOT/run-tool.$$; mv $NW_ROOT/run-tool.$$ $NW_ROOT/run-tool
[ $configured = no ] || exit 0
cd $SRC
export CC=orivon-cc CXX=orivon-c++ AR=orivon-ar NM=orivon-nm RANLIB=orivon-ranlib
unset CC_host CXX_host
python3 configure.py --ninja --dest-cpu=wasm32 --dest-os=linux --no-cross-compiling --emulator="$NW_ROOT/run-tool" --openssl-no-asm --enable-d8 --enable-v8-tests "$@"
# NW_CLUSTER=1: V8 is compiled several files at a time, a third of the compiling or less.
[ "${NW_CLUSTER:-0}" = 0 ] || python3 "$here/cluster.py" "$SRC"
