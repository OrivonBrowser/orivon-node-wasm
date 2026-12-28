#!/bin/bash
# engine.sh native|wasm <program>: prints the path of a file that starts <program> (node, d8, v8_cctest, v8_unittests, inspector-test, cctest, uv_run_tests_a...) as this computer starts any other,
# and writes it first. native: the program built in $NW_ROOT/native. wasm: the one built in $SRC, on the WASIX host.
# engine.sh wasm --files: lays out the disk the WebAssembly programs see, $W/root: copies of the sources at their own paths, /tmp, /etc, and node at /usr/bin/node, where process.execPath
# says it is. A disk of its own, because the host keeps what a real disk cannot say (the mode of a file, a link) in a folder beside the files.
# NW_NATIVE names another native tree, NW_FAULT a regular expression: a native program whose arguments match it answers wrongly (exit 1), to prove that the runner sees it.
set -euo pipefail
. "$(dirname "$0")/../scripts/env.sh" 
which=$1 program=$2; OUT=${NW_OUT:-$NW_REPO/out}/engine/$which; mkdir -p "$OUT"
NATIVE=${NW_NATIVE:-$NW_ROOT/native}; ROOT=${NW_DISK:-${W:-$NW_ROOT}/root}
if [ "$which" = native ]; then
  real=$NATIVE/out/Release/$program; [ "$program" = node ] && [ -n "${NW_NODE:-}" ] && real=$NW_NODE
  [ -x "$real" ] || { echo "engine.sh: $real is not built" >&2; exit 1; }
  if [ -z "${NW_FAULT:-}" ]; then echo "$real"; exit; fi
  # The regular expression goes into the file: a test may start the program with an environment of its own.
  printf '#!/bin/bash\nfault=%q\n[[ "$*" =~ $fault ]] && { echo "deliberate fault" >&2; exit 1; }\nexec %q "$@"\n' "$NW_FAULT" "$real" > "$OUT/$program.$$"
  chmod +x "$OUT/$program.$$"; mv "$OUT/$program.$$" "$OUT/$program"; echo "$OUT/$program"; exit
fi
[ "$which" = wasm ] || { echo "engine.sh: native or wasm" >&2; exit 1; }
# The host reads who may run a file from its own record, which `chmod` on the host writes.
host=("$NW_ROOT/bin/node24" --experimental-wasm-exnref --max-old-space-size=4096 --no-wasm-code-gc "$NW_HOST/scripts/wasix-run.mjs")
made () { local out=$NW_REPO/out/$1.wasm; [ "$out" -nt "$2" ] || orivon-cc "$2" -o "$out"; echo "$out"; } # made <name> <source in C>
executable () { # executable <path on the disk>...
  mkdir -p "$NW_REPO/out"; local c=$NW_REPO/out/mark.c
  [ -f "$c" ] || printf '#include <stdio.h>\n#include <sys/stat.h>\nint main(int c, char **v) { for (int i = 1; i < c; i++) if (chmod(v[i], 0755)) { perror(v[i]); return 1; } return 0; }\n' > "$c"
  "${host[@]}" --dir "$ROOT" --unmarked "$(made mark "$c")" "$@" >&2
  [ "$(id -u)" != 0 ] || find "$ROOT" -maxdepth 1 -name '.*' -newer "$c" -exec chown -R 1999:1999 {} +; }
if [ "$program" = --files ]; then
  # Laid out again only when the sources changed: shares that run side by side use one disk.
  mkdir -p "$ROOT"; exec 9> "$ROOT.lock"; flock 9
  # run.py makes these two on this computer; the program looks for them on its own disk.
  mkdir -p "$ROOT"/tmp/nw-{home,test}; chmod 1777 "$ROOT"/tmp "$ROOT"/tmp/nw-{home,test}
  stamp="$(git -C "$SRC" rev-parse HEAD) $( (git -C "$SRC" diff HEAD -- . ; git -C "$SRC" status --short) | sha256sum) $(ls -d "$SRC"/deps/v8/test/{test262/data/test,wasm-js/tests} 2> /dev/null | wc -l || true)"
  [ "$(cat "$ROOT.stamp" 2> /dev/null)" = "$stamp" ] && { echo "$ROOT"; exit; }
  mkdir -p "$ROOT"/{tmp,etc,usr/bin,usr/lib,bin,dev,home/nwtest} "$ROOT$SRC"; chmod 1777 "$ROOT/tmp"; mkdir -p "$ROOT/tmp/nw-test"
  cp /etc/{services,protocols} "$ROOT/etc/" 2> /dev/null || true
  # The host's own, as in a tab: this computer's may say nothing of ::1, name servers a tab does not have, and other accounts than every Linux has.
  rm -f "$ROOT"/etc/{hosts,resolv.conf,passwd,group}
  mkdir -p "$ROOT/usr/lib/node"; cp -u "${NW_PROGRAMS:-$SRC/out/Release}/icudt.dat" "$ROOT/usr/lib/node/"  # N6
  rsync -a --delete --exclude=/.git --exclude=/out --exclude='.tmp.*' "$SRC/" "$ROOT$SRC/"
  if [ "$(id -u)" = 0 ]; then chown 1999:1999 "$ROOT" "$ROOT/home/nwtest" "$ROOT/tmp/nw-test"; chown -R 1999:1999 "$ROOT$SRC/test" "$ROOT$SRC/benchmark" "$ROOT$SRC/deps/uv" "$ROOT$SRC/deps/v8/test"; chown 1999:1999 "$ROOT$SRC/deps/v8" "$ROOT$SRC"; fi
  # tests/addons/build.sh compiles the add-ons of the tests. Without it, the tests that one is refused before it is looked into have that of this computer's Linux.
  a=$ROOT$SRC/test/addons; mkdir -p "$a/no-addons/build/Release"
  [ -f "$a/no-addons/build/Release/binding.node" ] || c++ -shared -fPIC -std=c++20 -DNODE_GYP_MODULE_NAME=binding "-I$SRC"/{src,deps/v8/include,deps/uv/include} "$a/hello-world/binding.cc" -o "$a/no-addons/build/Release/binding.node"
  # What the tests start by its name: the scripts among the sources, and the one thing that they ask of Python.
  cp "$(made python3 "$NW_REPO/tests/programs/python3.c")" "$ROOT/usr/bin/python3"
  # The fixtures of `node --run` that say #!/bin/bash hold nothing that a plain sh lacks.
  gunzip -c "$NW_HOST/src/shim/wasix/programs/dash.wasm.gz" > "$ROOT/bin/bash"
  (cd "$ROOT"; find ".$SRC" -type f -perm -u+x ! -name '*.bat' ! -name '*.cmd' -printf '/%P\0' | sed -z "s,^,$SRC,"; printf '/usr/bin/python3\0/bin/bash\0') | { mapfile -d '' -t files; executable "${files[@]}"; }
  echo "$stamp" > "$ROOT.stamp"; echo "$ROOT"; exit
fi
# NW_PROGRAMS: another folder that holds the built programs, so that the tests run while $SRC is built anew.
module=${NW_PROGRAMS:-$SRC/out/Release}/$program; [ -f "$module" ] || { echo "engine.sh: $module is not built" >&2; exit 1; }
inside=/usr/bin/$program; mkdir -p "$ROOT/usr/bin"
# The host rewrites a program as it starts, seconds for one of this size, unless that was done before: once here, for all starts.
lay () { # lay <program> <path on the disk>
  local module=${NW_PROGRAMS:-$SRC/out/Release}/$1 to=$ROOT$2 state
  state="$(stat -c '%s %Y' "$module") $(sha256sum < "$NW_HOST/src/shim/wasix/kernel/programs/runnable.ts")"
  [ "$(cat "$OUT/$1.made" 2> /dev/null)" = "$state" ] && [ -f "$to" ] && return
  mkdir -p "$(dirname "$to")"; "$NW_ROOT/bin/node24" --max-old-space-size=8000 "$NW_HOST/scripts/wasix-runnable.mjs" "$module" "$to.$$" >&2; mv "$to.$$" "$to"; echo "$state" > "$OUT/$1.made"; }
lay "$program" "$inside"
# What Node's tests start from beside node, as in a build: the C programs, the one that embeds node, and OpenSSL's, without which the tests of its command line skip.
if [ "$program" = node ]; then
  for c in overlapped-checker/main_unix nop/nop; do p=/usr/bin/${c%/*}; [ -f "$ROOT$p" ] || orivon-cc "$SRC/test/$c.c" -o "$ROOT$p"; executable "$p"; done
  for p in embedtest openssl-cli; do [ ! -f "${NW_PROGRAMS:-$SRC/out/Release}/$p" ] || { lay $p /usr/bin/$p; executable /usr/bin/$p; }; done
fi
executable "$inside"
# The host keeps what it builds of itself in the temporary folder: one that the user of the tests and this one may both write to.
mkdir -p "$OUT/tmp"; [ "$(id -u)" != 0 ] || chmod 1777 "$OUT/tmp"
{ printf '#!/bin/bash\n# Written by tests/engine.sh. Every variable of the caller goes to the program but the ones of this computer.\nargs=()\nwhile IFS= read -r -d "" v; do case $v in NW_COUNT_DIR=*) args+=(--env "$v") ;; PATH=* | HOME=* | PWD=* | OLDPWD=* | SHLVL=* | _=* | LD_* | ORIVON_* | NW_*) ;; *) args+=(--env "$v") ;; esac; done < <(env -0)\nterminal=()\n[ -t 0 ] && [ -t 1 ] && terminal=(--tty)\n'
  printf 'TMPDIR=%q exec %q --experimental-wasm-exnref --wasm-lazy-validation --max-old-space-size=4096 --no-wasm-code-gc %q --members --dir %q --unmarked "${terminal[@]}" --cwd "$PWD" --env PATH=/usr/bin:/bin --env HOME=/home/nwtest "${args[@]}" --argv0 %q --path %q %q "$@"\n' \
    "$OUT/tmp" "$NW_ROOT/bin/node24" "$NW_HOST/scripts/wasix-run.mjs" "$ROOT" "$inside" "$inside" "$ROOT$inside"; } > "$OUT/$program.$$"
chmod +x "$OUT/$program.$$"; mv "$OUT/$program.$$" "$OUT/$program"; echo "$OUT/$program"
