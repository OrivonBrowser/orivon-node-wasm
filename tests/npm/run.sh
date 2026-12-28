#!/bin/bash
# run.sh: npm and npx of deps/npm on the WebAssembly program and on this computer's node, with a registry of this computer (registry.js): each command must say the same, and leave the same files.
set -uo pipefail
. "$(dirname "$0")/../../scripts/env.sh"; here=$(cd "$(dirname "$0")" && pwd); unset NODE_OPTIONS
PORT=${PORT:-4874} OUT=$NW_REPO/out/npm ROOT=${NW_DISK:-${W:-$NW_ROOT}/root} HOST_NODE=$NW_ROOT/bin/node24 NPM=$SRC/deps/npm/bin
"$here/../engine.sh" wasm --files > /dev/null; engine=$("$here/../engine.sh" wasm node | tail -1); rm -rf "$OUT" "$ROOT/tmp/npm-run" "/tmp/npm-run"; mkdir -p "$OUT/bin" "$ROOT/tmp/npm-run/project" /tmp/npm-run/project; ln -s "$HOST_NODE" "$OUT/bin/node"
"$HOST_NODE" "$here/registry.js" $PORT > "$OUT/registry.log" & registry=$!; trap 'kill $registry' EXIT
on () { # on native|wasm <npm-cli.js|npx-cli.js> args: what it prints, without what is another at each run
  local who=$1 cli=$2; shift 2
  if [ $who = native ]; then (cd /tmp/npm-run/project; timeout -k 5 300 env -i "PATH=$OUT/bin:/usr/bin:/bin" HOME=/tmp/npm-run node "$NPM/$cli" "$@")
  # The engine takes PWD for the program's folder: /tmp/npm-run/project of its own disk.
  else timeout -k 5 ${LIMIT:-300} env -i "PATH=$PATH" bash -c 'PWD=/tmp/npm-run/project; . "$0"' "$engine" "$NPM/$cli" "$@"
  fi < /dev/null 2>&1 | sed -E 's/ in [0-9]+(ms|s)$/ in T/; s/[0-9T_:.-]+Z-debug-[0-9]+/LOG/'
}
red=0
same () { # same <name> <cli> args
  local name=$1; shift; on native "$@" > "$OUT/$name.native"; local at=$(date +%s%N); on wasm "$@" > "$OUT/$name.wasm"; local ms=$((($(date +%s%N) - at) / 1000000))
  if cmp -s "$OUT/$name.native" "$OUT/$name.wasm"; then echo "ok $name ($ms ms)"; else echo "RED $name ($ms ms)"; diff "$OUT/$name.native" "$OUT/$name.wasm" | head -20; red=1; fi; }
R="--registry http://127.0.0.1:$PORT/"
same version npm-cli.js --version
same init npm-cli.js init -y
same install npm-cli.js install $R scripted-pkg tool-pkg
same approve npm-cli.js install-scripts approve scripted-pkg
same rebuild npm-cli.js rebuild
same ls npm-cli.js ls --all
same npx npx-cli.js tool-pkg a b
same script npm-cli.js test
same exec npm-cli.js exec --yes $R -c 'tool-pkg from-sh | cat'
files () { (cd "$1" && find . -type f ! -path './node_modules/.bin/*' | sort | xargs sha256sum); }
diff <(files /tmp/npm-run/project) <(files "$ROOT/tmp/npm-run/project") > "$OUT/files.diff" && echo "ok files: $(files /tmp/npm-run/project | wc -l)" || { echo "RED files"; head "$OUT/files.diff"; red=1; }
exit $red
