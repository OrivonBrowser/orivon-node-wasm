#!/bin/bash
# record-node.sh: what Node.js 24 prints on this Linux for the cases of ../smoke, into node/, from the folder /w that the program finds them in too. They name that folder, so run it where /w may be made.
set -euo pipefail; here=$(cd "$(dirname "$0")" && pwd); node=${NODE_NATIVE:-$(command -v node)}; mkdir -p /w "$here/node"; rm -rf /w/cases; cp -r "$here/../smoke/cases" /w/; cd /w
for f in cases/*.js; do c=$(basename "$f" .js); [ "$c" != fork-child ] || continue
  out=$(env -i HOME=/tmp PATH=/usr/bin timeout -k 5 60 "$node" "$f" 2> /dev/null < /dev/null; echo "status $?"); printf '%s\n' "$out" > "$here/node/$c.txt"; done
