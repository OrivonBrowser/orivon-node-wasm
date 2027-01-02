#!/bin/bash
# lab.sh start|stop|files|do <path> [body]: Orivon, headless, with a site open whose tab runs `d8` and `node` (lab.test.ts). $W/browser is a built checkout of the browser (scripts/build/build-e2e.mjs) that has
# test/node-runtime/node-compilers-entry.ts, NW_PROGRAMS the programs. LAB_USER: who runs it, an ordinary user (person); LAB: a folder of theirs for its profile and log.
# files: lays the sources of V8's and Node's tests into the site's own storage, where ../run.sh <suite> <k> <of> --engine orivon looks for them (NW_DISK is that folder, NW_LANE_USER unset).
set -euo pipefail; here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; LAB=${LAB:-/tmp/orivon-lab} LAB_USER=${LAB_USER:-person} B=${NW_BROWSER:-$W/browser}; export LAB_PORT=${LAB_PORT:-4790} LAB_INFO=$LAB/lab.json
as () { if [ "$(id -u)" = 0 ]; then setpriv --reuid="$LAB_USER" --regid="$LAB_USER" --init-groups env -u NODE_EXTRA_CA_CERTS -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy -u ALL_PROXY -u all_proxy HOME="$LAB/home" USER="$LAB_USER" TMPDIR="$LAB/tmp" "$@"; else env TMPDIR="$LAB/tmp" "$@"; fi; }
case $1 in
  start) if curl -s -o /dev/null --max-time 2 --noproxy "*" "http://127.0.0.1:$LAB_PORT/none"; then echo "lab.sh: one is there already: lab.sh stop" >&2; exit 1; fi
    mkdir -p "$LAB"/{home,tmp}; [ "$(id -u)" != 0 ] || chown "$LAB_USER" "$LAB" "$LAB"/{home,tmp}; rm -f "$LAB_INFO"; cp "$here/lab.test.ts" "$B/test/node-runtime/lab.local.test.ts"; cd "$B"
    as ORIVON_NODE_PROGRAMS="${NW_PROGRAMS:-$SRC/out/Release}" LAB_INFO="$LAB_INFO" LAB_PORT="$LAB_PORT" setsid nohup node scripts/run/run-headless.mjs npx vitest run --config test/vitest.e2e.config.ts test/node-runtime/lab.local.test.ts > "$LAB/log" 2>&1 < /dev/null &
    for i in $(seq 180); do [ -s "$LAB_INFO" ] && { cat "$LAB_INFO"; echo; rm -f "$B/test/node-runtime/lab.local.test.ts"; exit; }; sleep 1; done; tail -20 "$LAB/log" >&2; exit 1 ;;
  do) curl -sS --noproxy '*' "http://127.0.0.1:$LAB_PORT$2" ${3+--data-binary "$3"} ;;
  stop) curl -sS --noproxy '*' "http://127.0.0.1:$LAB_PORT/quit" ;;
  files) export NW_DISK=$(jq -r .files "$LAB_INFO"); "$here/../engine.sh" wasm --files; "$here/../engine.sh" wasm "${2:-d8}" > /dev/null; [ "$(id -u)" != 0 ] || chown -R "$LAB_USER:" "$NW_DISK" ;;
  *) echo "lab.sh start|stop|files|do" >&2; exit 64 ;;
esac
