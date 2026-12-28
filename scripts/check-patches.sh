#!/bin/bash
# check-patches.sh [folder]: does every patch apply, in order, to the Node.js that deps.json names? Fetches that source alone (150 MB) into <folder>, or a temporary one that goes again, and keeps no commits. Needs git, curl and Python 3.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd); at=${1:-$(mktemp -d)}; [ -n "${1:-}" ] || trap 'rm -rf "$at"' EXIT; mkdir -p "$at/tree"
read -r url sum < <(python3 -I -c 'import json,sys;d=json.load(open(sys.argv[1]))["sources"]["node"];print(d["url"],d["sha256"])' "$repo/deps.json")
[ -f "$at/node.tar.gz" ] || { curl -sSfL --retry 4 --retry-all-errors -m 1200 "$url" -o "$at/node.part"; mv "$at/node.part" "$at/node.tar.gz"; }
echo "$sum  $at/node.tar.gz" | sha256sum -c --quiet
tar xf "$at/node.tar.gz" -C "$at/tree" --strip-components=1; git -C "$at/tree" init -q
applied=0 refused=0
while read -r patch; do
  if git -C "$at/tree" apply --whitespace=nowarn "$patch"; then applied=$((applied + 1)); else refused=$((refused + 1)); echo "refused: ${patch#"$repo"/}"; fi
done < <(find "$repo/patches" -name '[0-9]*.patch' -printf '%f %p\n' | sort | cut -d' ' -f2)
echo "applied $applied, refused $refused"; [ $refused = 0 ]
