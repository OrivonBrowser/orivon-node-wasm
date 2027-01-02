#!/bin/bash
# inspect.sh [host|tab]: node --inspect with a client outside, over the socket: a person's session (inspect-client.mjs) says what native node says, and a debugger that leaves
# a program with breakpoints in it (inspect-leave.mjs) lets it end as natively. NW_NODE24 is the native node.
set -u; here=$(cd "$(dirname "$0")" && pwd); node=node-${1:-host}; n24=${NW_NODE24:-node}; tmp=$(mktemp -d); bad=0; port=$((9600 + RANDOM % 300))
[ ${1:-host} = tab ] && { mkdir -p ${NW_TAB_DISK:?the folder that is the disk of the programs in the tab}$here; cp $here/inspect*target.js ${NW_TAB_DISK:?the folder that is the disk of the programs in the tab}$here/; }
session () { # session <node> <client> <target> [how]
  port=$((port + 1)); timeout -k 5 200 $1 --inspect-brk=127.0.0.1:$port $here/$3 > $tmp/target 2>&1 & local p=$!
  timeout 150 $n24 $here/$2 $port ${4:-} > $tmp/client 2>&1; wait $p; echo "target rc $?" >> $tmp/client; grep -a -e '^later\|^outer\|^end\|Check failed' $tmp/target >> $tmp/client; }
session $n24 inspect-client.mjs inspect-target.js; cp $tmp/client $tmp/want
session $node inspect-client.mjs inspect-target.js; diff $tmp/want $tmp/client && echo "ok session" || { echo "DIFF session"; bad=1; }
for how in break remove; do session $n24 inspect-leave.mjs inspect-leave-target.js $how; grep -v breakpointId $tmp/client > $tmp/want
  session $node inspect-leave.mjs inspect-leave-target.js $how; diff $tmp/want <(grep -v breakpointId $tmp/client) && echo "ok leave $how" || { echo "DIFF leave $how"; bad=1; }; done
rm -rf $tmp; exit $bad
