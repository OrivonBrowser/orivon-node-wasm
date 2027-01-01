#!/bin/bash
# background.sh [minutes]: a program with timers, a Worker and work that compiles (background.cjs) in a tab of Orivon that nobody looks at. The browser is started as a person's is: no driver, so no switch of one (Playwright turns the throttling of a
# background tab off), the sandbox on, asked over the DevTools protocol alone. It takes the profile that lab.sh made, which has the site: `lab.sh start`, `lab.sh files` is not needed; it stops that browser first.
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; LAB=${LAB:-/tmp/orivon-lab} U=${LAB_USER:-person} B=${NW_BROWSER:-$W/browser} M=${1:-10}
F=$(jq -r .files $LAB/lab.json); P=$(jq -r .profile $LAB/lab.json); mkdir -p $F/bg; cp "$here"/{background,hot}.cjs $F/bg/; cp -r "$P" $LAB/bg-profile; "$here/lab.sh" stop; chown -R $U: $LAB/bg-profile; rm -f $LAB/bg-profile/{Singleton*,DevToolsActivePort}
cd $B; run=(env -u NODE_EXTRA_CA_CERTS -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy -u ALL_PROXY -u all_proxy -u ELECTRON_RUN_AS_NODE HOME=$LAB/home TMPDIR=$LAB/tmp ORIVON_INTRO=off ORIVON_DEFAULT_PROFILE=off ORIVON_TELEMETRY=off ORIVON_UPDATE_CHECK=off ORIVON_SECURE_DNS=off ORIVON_TELEMETRY_URL=http://127.0.0.1:9/ PULSE_SERVER=unix:/nonexistent
  node scripts/run/run-headless.mjs node_modules/electron/dist/electron . --user-data-dir=$LAB/bg-profile --password-store=basic --alsa-output-device=null --remote-debugging-port=0 '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1')
if [ "$(id -u)" = 0 ]; then run=(setpriv --reuid=$U --regid=$U --init-groups "${run[@]}"); fi
setsid "${run[@]}" > $LAB/bg.log 2>&1 < /dev/null & pid=$!
for i in $(seq 60); do [ -s $LAB/bg-profile/DevToolsActivePort ] && break; sleep 1; done
"$NW_ROOT/bin/node24" "$here/background.mjs" $LAB/bg-profile $M; code=$?; kill -- -$pid; exit $code
