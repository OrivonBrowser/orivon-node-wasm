#!/bin/bash
# visits.sh: runs visits.test.ts in the browser's checkout ($W/browser, built), headless, as LAB_USER. ORIVON_NODE_DIST: the folder of a node.wasm as the plugin's program/ is laid out, whose SOURCE.txt names its sum.
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; LAB=${LAB:-/tmp/orivon-lab} U=${LAB_USER:-person} B=${NW_BROWSER:-$W/browser} t=visits$$.local.test.ts
mkdir -p $LAB/{home,tmp}; [ "$(id -u)" != 0 ] || chown $U $LAB $LAB/{home,tmp}; cp "$here/visits.test.ts" $B/test/node-runtime/$t; trap 'rm -f $B/test/node-runtime/$t' EXIT; cd $B
run=(env -u NODE_EXTRA_CA_CERTS -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy -u ALL_PROXY -u all_proxy HOME=$LAB/home TMPDIR=$LAB/tmp HOT="$here/hot.cjs" ORIVON_NODE_PLUGIN="$NW_REPO/plugin" node scripts/run/run-headless.mjs npx vitest run --config test/vitest.e2e.config.ts test/node-runtime/$t "$@") # visits.sh -t "half written": one of them
if [ "$(id -u)" = 0 ]; then setpriv --reuid=$U --regid=$U --init-groups "${run[@]}"; else "${run[@]}"; fi
