#!/bin/bash
# prof.sh [host|tab]: `node --prof` and `node --prof-process` as a person uses them: most ticks of a loop in JavaScript are JavaScript's, and the function is named.
set -u; here=$(cd "$(dirname "$0")" && pwd); node=node-${1:-host}; tmp=$(mktemp -d); cd $tmp
timeout -k 5 100 $node --prof --no-logfile-per-isolate --logfile=$tmp/v8.log $here/prof-target.js; timeout -k 5 200 $node --prof-process $tmp/v8.log > pp.txt 2> pp.err
js=$(awk '/\[Summary\]:/ {s = 1} s && $NF == "JavaScript" {print int($2); exit}' pp.txt); grep -a -A8 'Summary' pp.txt; grep -a -m3 'hotleaf' pp.txt
rm -rf $tmp; [ "${js:-0}" -ge 70 ] && echo "ok prof: JavaScript $js%" || { echo "WRONG prof: JavaScript ${js:-0}%"; exit 1; }
