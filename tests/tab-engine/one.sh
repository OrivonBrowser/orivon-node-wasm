#!/bin/bash
# one.sh d8|node [args]: one program in a tab, over the disk of the tests ($W/root), in this folder. A file that is not on that disk is copied to it from its path here first, with the folder it is in.
. "$(dirname "$0")/../../scripts/env.sh"; p=$1; shift; D=${NW_DISK:-${W:-$NW_ROOT}/root}
for a in "$@"; do case $a in /*) [ -f "$a" ] && { [ ! -e "$D$a" ] || [ "$a" -nt "$D$a" ]; } && mkdir -p "$D$(dirname "$a")" && cp -r "$(dirname "$a")/." "$D$(dirname "$a")/" ;; esac; done
mkdir -p "$D$PWD"; exec "$NW_ROOT/bin/node24" "$(dirname "$0")/serve.mjs" run --cwd "$PWD" ${NW_TAB_ENV:-} "$D" "$D/usr/bin/$p" /usr/bin/$p "$@"
