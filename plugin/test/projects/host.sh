#!/bin/bash
# host.sh lay <disk> <program folder> <project>...   lays node, npm and the projects, as a site ships them, on a disk in a folder
# host.sh run <disk> <project> <arguments of node>   runs node there on the WASIX host in this computer's Node.js; ENVS="A=1 B=2" adds variables
# host.sh npm <disk> <project> <arguments of npm>
# host.sh ask <seconds> "<addresses>" <command>...   starts a server, waits for the first address, prints what each answers, runs HOLD, says the most memory it took and ends it
# Wants scripts/env.sh sourced. A file that a program outside the family changes is not seen by its watchers: beside.cjs changes one from inside.
set -u
here=$(cd "$(dirname "$0")" && pwd); what=$1; shift
NODE=("$NW_ROOT/bin/node24" --experimental-wasm-exnref --wasm-lazy-validation --max-old-space-size=4096 "$NW_HOST/scripts/wasix-run.mjs")
start () { # start <disk> <folder> <program> args
  local disk=$1 at=$2 program=$3 e=(); shift 3; for v in ${ENVS:-}; do e+=(--env "$v"); done
  exec env -i "PATH=$NW_ROOT/bin:/usr/bin:/bin" "${NODE[@]}" --dir "$disk" --unmarked --cwd "$at" --env "PATH=$at/node_modules/.bin:/usr/bin:/bin" --env HOME=/tmp --env NODE_ICU_DATA=/usr/lib/node --env NAPI_RS_FORCE_WASI=1 "${e[@]}" --argv0 "$program" --path "$program" "$disk$program" "$@"; }
case $what in
lay)
  disk=$1 program=$2; shift 2; mkdir -p "$disk"/{usr/bin,usr/lib/node,usr/lib/node_modules,tmp,p}; disk=$(cd "$disk" && pwd)
  mark () { (start "$disk" / /usr/bin/mark); }
  orivon-cc -O1 "$here/mark.c" -o "$disk/usr/bin/mark"; cp "$program/node.wasm" "$disk/usr/bin/node"; cp "$program/icudt.dat" "$disk/usr/lib/node/"; rm -rf "$disk/usr/lib/node_modules/npm"; cp -r "$program/npm" "$disk/usr/lib/node_modules/"
  for c in npm npx; do printf "#!/usr/bin/node\nprocess.argv[1] = '/usr/lib/node_modules/npm/bin/$c-cli.js'\nrequire('node:module').runMain()\n" > "$disk/usr/bin/$c"; done
  printf '#!/bin/sh\necho "musl libc (wasm32)" >&2\nexit 1\n' > "$disk/usr/bin/ldd"; printf '/usr/bin/%s\n' node npm npx ldd | mark
  cp "$here/../../runtime/plain-headers.cjs" "$here/beside.cjs" "$disk/tmp/"
  for p in "$@"; do "$NW_ROOT/bin/node24" "$here/lay.mjs" "$p" "$disk" "$disk.run"; mark < "$disk.run"; rm "$disk.run"; done ;;
run) disk=$(cd "$1" && pwd) p=$2; shift 2; cd /; start "$disk" "/p/$p" /usr/bin/node "$@" ;;
npm) disk=$(cd "$1" && pwd) p=$2; shift 2; cd /; start "$disk" "/p/$p" /usr/bin/node /usr/lib/node_modules/npm/bin/npm-cli.js "$@" ;;
ask)
  s=$1 urls=$2; shift 2; o=$(mktemp); a=$(date +%s%N); ok=no
  setsid timeout -k 5 $((s + 60)) "$@" > "$o" 2>&1 & pid=$!
  read -ra urls <<< "$urls"
  for _ in $(seq $((s * 5))); do curl -s --noproxy '*' -o /dev/null -m 60 "${urls[0]}" && { ok=yes; break; }; kill -0 $pid 2> /dev/null || break; sleep 0.2; done
  echo "first answer: $ok after $((($(date +%s%N) - a) / 1000000)) ms"
  [ $ok = yes ] && for u in "${urls[@]}"; do curl -s --noproxy '*' -m 60 -w "$u %{http_code} %{content_type} %{size_download} bytes, %{time_total} s, sum " -o "$o.body" "$u"; md5sum < "$o.body" | cut -c1-8; done
  [ -z "${HOLD:-}" ] || eval "$HOLD"
  echo "most memory: $(ps -o pid= -g $pid | while read -r p; do awk '/VmHWM/{print int($2 / 1024)}' /proc/$p/status 2> /dev/null; done | sort -rn | head -1) MB"
  kill -TERM -- -$pid 2> /dev/null; sleep 1; kill -KILL -- -$pid 2> /dev/null; echo "--- its output"; tail -c "${TAIL:-1500}" "$o"; rm -f "$o" "$o.body"; [ $ok = yes ] ;;
esac
