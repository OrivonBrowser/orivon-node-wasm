#!/bin/bash
# run.sh [--record] [--engine tab|host|checks] [name...]: the scripts of the tools (debugger, profilers, traces) in d8, held to what the native d8 printed (<name>.txt).
set -u; here=$(cd "$(dirname "$0")" && pwd); record=; engine=tab
while [[ ${1:-} == --* ]]; do case $1 in --record) record=1 ;; --engine) engine=$2; shift ;; esac; shift; done
names=("$@"); [ $# = 0 ] && names=($(cd $here && ls *.js | sed 's/\.js$//' | grep -v '^lib\|-target$\|-work$'))
if [ $engine = tab ]; then disk=${NW_TAB_DISK:?the folder that is the disk of the programs in the tab}; mkdir -p $disk$here; cp $here/*.js $disk$here/; fi
bad=0; tmp=$(mktemp -d)
for n in "${names[@]}"; do
  flags=$(sed -n 's|^// Flags: ||p' $here/$n.js | head -1); load=$here/lib.js
  # load() takes the path as written: each script runs from its own folder.
  sed "s|load('lib.js')|load('$here/lib.js')|" $here/$n.js > $here/.$n.run.js; [ $engine = tab ] && cp $here/.$n.run.js $disk$here/
  if [ -n "$record" ]; then timeout -k 5 100 $NW_NATIVE_D8 $flags $here/.$n.run.js > $here/$n.txt 2>&1 || { echo "NATIVE FAILS $n"; bad=$((bad+1)); }
  else timeout -k 5 200 d8-$engine $flags $here/.$n.run.js > $tmp/$n.out 2> $tmp/$n.err; rc=$?
    grep -v '^Chrome/' $tmp/$n.out | diff - $here/$n.txt > $tmp/$n.diff; [ -s $tmp/$n.diff -o $rc != 0 ] && { echo "DIFF $n rc $rc: $tmp/$n.diff"; head -c 600 $tmp/$n.diff; head -c 400 $tmp/$n.err; bad=$((bad+1)); }; fi
  rm -f $here/.$n.run.js
done
echo "${#names[@]} scripts, $bad not right"; [ $bad = 0 ]
