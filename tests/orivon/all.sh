#!/bin/bash
# all.sh <folder for the results>: every part of the compilers in Orivon itself, in the tab of an installed site, with Chromium's sandbox on. $W/browser is a checkout of the browser, built with the host that is judged:
#   cd $W/browser && npm ci && cp -r <orivon-shim, after npm run build:dist> node_modules/orivon-shim && ORIVON_FORCE_BUILD=1 node scripts/build/build-e2e.mjs      (as an ordinary user; needs the local nodes' files, scripts/build/fetch-local-nodes.mjs)
# NW_PROGRAMS: d8, node, icudt.dat; NW_SRC: a tree with V8's tests (tests/fetch.sh); ORIVON_NODE_DIST: as visits.sh. LAB, LAB_USER: as lab.sh. MINUTES of the background tab (10).
set -u; here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; R=$(mkdir -p "$1" && cd "$1" && pwd); export LAB=${LAB:-/tmp/orivon-lab} LAB_SANDBOX=1; export LAB_INFO=$LAB/lab.json; rc=0; node=$NW_ROOT/bin/node24
fresh () { "$here/lab.sh" stop > /dev/null 2>&1; sleep 5; "$here/lab.sh" start > "$R/start.log" 2>&1 || { tail -3 "$R/start.log"; exit 1; }; chmod a+rx "$LAB"; chmod a+r "$LAB_INFO"; }
# A tab keeps what heavy programs mapped: each part gets a new one.
for part in smoke compilers direct parts; do fresh; "$node" "$here/list.mjs" "$R/$part.json" --most-tiers "${TIERS:-2}" $part; echo "== $part"; "$node" "$here/batch.mjs" "$R/$part.json" "$R/$part.tsv" --jobs ${JOBS:-2} | tee "$R/$part.log" | grep -E "^(WRONG|orivon)" | cut -c1-300; [ ${PIPESTATUS[0]} = 0 ] || rc=1; done
fresh; "$here/engine-probe.sh"; "$here/lab.sh" files > "$R/files.log" 2>&1; export NW_DISK; NW_DISK=$(jq -r .files "$LAB_INFO"); (cd "$NW_REPO"
  echo "== mjsunit"; tests/run.sh mjsunit ${SHARE:-3} 10 --engine orivon --jobs ${JOBS:-2} > "$R/mjsunit.log" 2>&1; tail -1 "$R/mjsunit.log"
  echo "== test262"; python3 tests/batch262.py ${SHARE262:-7} 40 --engine orivon --jobs ${JOBS:-2} --results "$R/262.txt" --rest "$R/262.rest" 2> "$R/262.log"; cut -f1 "$R/262.rest" > "$R/262.names"; tests/run.sh test262 1 1 --engine orivon --jobs ${JOBS:-2} --only "@$R/262.names" --run-skipped > "$R/262-rest.log" 2>&1; tail -1 "$R/262-rest.log")
echo "== visits"; "$here/visits.sh" > "$R/visits.log" 2>&1 || rc=1; grep -E "✓|×" "$R/visits.log" | sort -u
echo "== background"; "$here/background.sh" ${MINUTES:-10} | tee "$R/background.log" || rc=1; exit $rc
