#!/bin/bash
# measure-idle.sh [workers]: idle-stacks.cjs in the tab (`node-tab`), and what the largest process below it holds (Private of smaps_rollup) while the Workers rest in each part: one line a part, the last of its seconds that were looked at.
n=${1:-4}; o=$(mktemp); node-tab --expose-gc "$(cd "$(dirname "$0")" && pwd)/idle-stacks.cjs" $n > $o 2>&1 & p=$!
below () { local c; for c in $(cat /proc/$1/task/*/children 2> /dev/null); do echo $c; below $c; done; }
last=
while kill -0 $p 2> /dev/null; do m=0; for c in $(below $p); do v=$(awk '/^Private/ {s += $2} END {print int(s / 1024)}' /proc/$c/smaps_rollup 2> /dev/null); [ "${v:-0}" -gt $m ] && m=$v; done
  l=$(grep -v ^Chrome $o | tail -n 1); [ "$l" = "$last" ] || { [ -z "$last" ] || echo "$last: $held MB, $most at the most"; last=$l; most=0; }; held=$m; [ $m -gt ${most:-0} ] && most=$m; sleep 0.5; done
echo "$last: $held MB, $most at the most"; wait $p; r=$?; l=$(grep -v ^Chrome $o | tail -n 1); [ "$l" = "$last" ] || echo "$l"; rm -f $o; exit $r
