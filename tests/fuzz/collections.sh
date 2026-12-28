#!/bin/bash
# collections.sh <side>...: how many collections each side of run.mjs makes in one program, small and full, counted by --trace-gc. The same program without the flags is the first line: a side with
# collections that says no more than it collects nothing (--gc-interval does so, without a word, in a build that lacks V8's test features).
set -u; here=$(cd "$(dirname "$0")" && pwd); t=$(mktemp); trap 'rm -f $t' EXIT
echo 'let k = []; function f(n) { return { n, a: [n, n + 0.5], s: "x" + n }; } for (let i = 0; i < 20000; i++) k[i % 50] = f(i); print(k.length);' > $t
for side in tiers "$@"; do out=$(timeout -k 5 600 $(node24 $here/run.mjs --command $side) --trace-gc $t 2>&1); rc=$?
  echo "$side: $(grep -c Scavenge <<< "$out") small, $(grep -c Mark-Compact <<< "$out") full, rc $rc"; done
