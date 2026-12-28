#!/bin/bash
# many.sh [<package>...]: many.js for each package (all without a name), on this computer's Node.js with the package's own machine code and on the WebAssembly node with what `orivon-node-wasm rebuild`
# compiled, side by side. Prints a line for each: `same`, or `DIFFERENT` with the difference. Results in out/many/{native,wasm}. Needs npm's registry the first time.
#   MANY_BUILD=no    leaves out the compiling, MANY_PROJECT is a folder that has the packages installed and built already.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; unset ORIVON_BUILD RUSTFLAGS
export PATH=$NW_ROOT/node24/bin:$PATH; w=${MANY_PROJECT:-$NW_REPO/out/many/project}; out=$NW_REPO/out/many; disk=${NW_DISK:-${W:-$NW_ROOT}/root}; mkdir -p "$w" "$out"/{native,wasm} "$disk/usr/lib/node"
cd "$w"; [ -d node_modules ] || { echo '{"private":true}' > package.json; npm install --ignore-scripts --no-audit --no-fund $(cat "$here/many.txt"); }
if [ "${MANY_BUILD:-yes}" != no ]; then
  p=$out/program; [ -f "$p/symbols.txt" ] || { bash "$NW_REPO/scripts/addon-files.sh" "$p"; ln -sfn "$SRC/deps/npm" "$p/npm"; }
  ORIVON_NODE_PROGRAM=$p node "$NW_REPO/plugin/addons/cli.js" rebuild "$@" || true
fi
# This computer's own, in a folder of its own: the install scripts of the packages fetch or build it.
n=$out/native-project; [ -d "$n" ] || { mkdir -p "$n"; cp -r package.json node_modules "$n/"; rm -rf "$n/node_modules/.orivon-addons"; (cd "$n"; npm rebuild > "$out/native.log" 2>&1) || echo "npm rebuild failed: $out/native.log"; }
engine=$(bash "$here/../engine.sh" wasm node | tail -1); cp -u "${NW_PROGRAMS:-$SRC/out/Release}/icudt.dat" "$disk/usr/lib/node/"
mkdir -p "$disk/usr/bin"; node -e 'import(process.argv[1]).then(({ LDD }) => process.stdout.write(LDD.bytes))' "$NW_REPO/plugin/lib/program.js" > "$disk/usr/bin/ldd" # as a site has it, by which packages tell the C library
to=$disk/tmp/nw-many; mkdir -p "$to"; rsync -a --delete --delete-excluded --exclude='*.node' --exclude=/node_modules/.orivon-addons --exclude=/node_modules/*/prebuilds node_modules "$to/"; cp -r node_modules/.orivon-addons/node_modules/. "$to/node_modules/"; cp "$here/many.js" "$to/"; cp "$here/many.js" "$n/"
one () { # one <package>
  local f=${1//\//+} rc=0
  (cd "$n"; timeout -k 5 "${MANY_TIME:-90}" node --no-node-snapshot many.js "$1") > "$out/native/$f" 2>&1 < /dev/null || true
  local at=$SECONDS; (cd /tmp; env -i PATH="$PATH" timeout -k 5 "${MANY_TIME:-90}" "$engine" --no-node-snapshot /tmp/nw-many/many.js "$1") > "$out/wasm/$f" 2>&1 < /dev/null || rc=$?
  if [ "$(tail -1 "$out/native/$f")" != end ]; then echo "$1: does not run on this computer: $(grep -m1 -E 'ERR|Error' "$out/native/$f" | cut -c1-160)"
  # `orivon: ` begins what the host tells who runs a program of a call that does less here.
  elif diff "$out/native/$f" <(grep -v '^orivon: ' "$out/wasm/$f") > "$out/wasm/$f.diff"; then echo "$1: same, $((SECONDS - at)) s"; else echo "$1: DIFFERENT, $((SECONDS - at)) s, exit $rc"; head -${MANY_LINES:-8} "$out/wasm/$f.diff" | cut -c1-300 | sed 's/^/    /'; fi; }
export -f one; export n out engine; [ $# -gt 0 ] || set -- $(node "$here/many.js")
printf '%s\n' "$@" | xargs -P "${JOBS:-3}" -I{} bash -c 'one {}'
