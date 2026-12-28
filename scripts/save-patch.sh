#!/bin/bash
# save-patch.sh <number> "<subject>": keeps what changed in $SRC since its last commit as patches/<number>-<subject>.patch, and commits it there. Numbers: INTERFACES N4.
# save-patch.sh --again <number>: writes the patch of that number anew with what changed since added to it.
set -euo pipefail
. "$(dirname "$0")/env.sh"
g () { git -C $SRC -c user.name=Orivon -c user.email=noreply@localhost -c core.autocrlf=false -c gc.auto=0 "$@"; }
if [ "$1" = --again ]; then f=$(ls "$NW_REPO"/patches/*/$2-*.patch); c=$(g log --format='%h %s' | awk -v n="$2-" 'index($2, n) == 1 {print $1; exit}'); [ -n "$c" ] || { echo "no commit $2"; exit 1; }
  g add -A; g diff --cached --quiet && { echo "nothing changed"; exit 0; }; g commit -q --fixup="$c"; # The later patches are laid again, and what they touch would be compiled again: a file that says what it said before keeps its time.
  names=$(mktemp); g log -m --name-only --format= "$c~1..HEAD" | sort -u > "$names"; look () { (cd $SRC; while read -r p; do [ ! -f "$p" ] || echo "$(stat -c %.9Y "$p") $(sha256sum < "$p" | cut -c1-64) $p"; done < "$names"); }; was=$(look)
  GIT_SEQUENCE_EDITOR=true g rebase -q -i --autosquash "$c~1"
  while read -r at sum p; do [ "$(sha256sum < "$SRC/$p" | cut -c1-64)" != "$sum" ] || touch -d "@$at" "$SRC/$p"; done <<< "$was"; rm -f "$names"
  c=$(g log --format='%h %s' | awk -v n="$2-" 'index($2, n) == 1 {print $1; exit}'); g diff --binary "$c~1" "$c" > "$f"; echo "$f"; exit 0; fi
s=$1-$(echo "$2" | tr 'A-Z ' 'a-z-' | tr -cd 'a-z0-9-' | cut -c1-60); case $1 in 03* | 02*) d=node ;; *) d=v8; g diff HEAD --name-only | grep -q "^deps/v8/" || d=node ;; esac; f=$NW_REPO/patches/$d/$s.patch
g add -A; g diff --cached --quiet && { echo "nothing changed"; exit 0; }
g diff --cached --binary > "$f"; g commit -qm "$s"; echo "$f"
