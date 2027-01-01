#!/bin/bash
# coverage-run.sh <new folder on the disk of the programs> [<step>...]: runs on a build with NW_COUNT=1 everything that coverage.sh is asked about; each step cut in parts, so that a long one can be watched and gone on with.
#   . scripts/env.sh; NW_PROGRAMS=<folder with the counting d8 and icudt.dat> tests/coverage-run.sh /count; tests/coverage.sh $W/root/count
# NW_ENGINE=tab: every program in a page of the Electron that CHROME names (the suites by run.py --engine tab, the rest by tab-engine/one.sh over the same disk).
# The step makers runs every maker of fuzz/, NW_FUZZ programs each, against this computer's d8.
# A part that has its .done file is not run again. Steps: small mjsunit (mjsunit:<variant> for one) wasm own embedder fuzz test262 (all). JOBS programs run at once.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd); . "$here/../scripts/env.sh"
count=$1; shift; ROOT=${NW_DISK:-${W:-$NW_ROOT}/root}; log=${NW_COVER_LOG:-$NW_REPO/out/coverage}; mkdir -p "$log" "$ROOT$count"; chmod 1777 "$ROOT$count"; export NW_COUNT_DIR=$count PROGRAMS=${NW_PROGRAMS:-$SRC/out/Release}
steps=${*:-small mjsunit wasm own embedder fuzz test262}; ALL=default,jitless,stress,always_sparkplug,stress_maglev,always_turbofan,turbolev
part () { # part <name> <command>...
  local n=$1; shift; [ -e "$log/$n.done" ] && return; local t=$SECONDS
  "$@" > "$log/$n.log" 2>&1 < /dev/null; local rc=$?; python3 "$here/coverage-join.py" "$ROOT$count" > /dev/null; echo "$n rc $rc $((SECONDS - t)) s: $(tail -1 "$log/$n.log" | cut -c1-200)" | tee -a "$log/parts"; touch "$log/$n.done"; }
suite () { # suite <name of the step> <suite> <variants> <parts> [flags]
  local name=$1 s=$2 v=$3 of=$4; shift 4; local k
  for one in ${v//,/ }; do for k in $(seq "$of"); do part "$name-$s-$one-$k" "$here/run.sh" "$s" "$k" "$of" --warm --jobs "$JOBS" --variants "$one" --results "$log/$name-$s-$one-$k.tsv" ${NW_ENGINE:+--engine "$NW_ENGINE"} "$@"; done; done; }
d8_file () { # The program on this computer's own files, for what V8's runner does not start.
  printf '#!/bin/bash\nexec %q --experimental-wasm-exnref --max-old-space-size=4096 %q --unmarked --dir / --cwd "$PWD" --env NODE_ICU_DATA=%q --env NW_COUNT_DIR=%q %q "$@"\n' \
    "$NW_ROOT/bin/node24" "$NW_HOST/scripts/wasix-run.mjs" "$PROGRAMS/icudt.dat" "$ROOT$count" "$PROGRAMS/d8" > "$log/d8"
  [ "${NW_ENGINE:-}" != tab ] || { "$here/engine.sh" wasm --files > /dev/null && NW_PROGRAMS=$PROGRAMS "$here/engine.sh" wasm d8 > /dev/null || exit 1
    printf '#!/bin/bash\nNW_DISK=%q NW_TAB_ENV=%q exec bash %q d8 "$@"\n' "$ROOT" "--env NW_COUNT_DIR=$count" "$here/tab-engine/one.sh" > "$log/d8"; }
  chmod +x "$log/d8"; }
fuzz () { # fuzz <maker> <programs> <sides> <programs in a part> <the side they are compared with>
  local at; for at in $(seq 0 "$4" $(($2 - 1))); do part "fuzz-$1-$at" env NW_D8="$log/d8" NW_NATIVE_D8="$NW_ROOT/native/out/Release/d8" "$NW_ROOT/bin/node24" "$here/fuzz/run.mjs" --maker "$1" --from "$at" --count "$4" --batch $(($4 / JOBS)) --jobs "$JOBS" --a "$5" --b "$3"; done; }
for step in $steps; do case $step in
  small) for s in message intl webkit debugger wasm-js wasm-spec-tests; do suite small $s $ALL 1; done ;;
  mjsunit) for v in ${ALL//,/ }; do suite mjsunit mjsunit $v 6; done ;;
  mjsunit:*) suite mjsunit mjsunit "${step#*:}" 6 ;;
  # WebAssembly by V8's own compilers in place of the engine's: --no-wasm-direct.
  wasm) for s in wasm-js wasm-spec-tests; do suite nodirect $s default,stress,always_turbofan 1 -- --no-wasm-direct; suite tierup $s default 1 -- --no-wasm-direct --no-liftoff --no-wasm-lazy-compilation; done
    suite nodirect mjsunit default,stress 1 --only 'wasm/*' --only 'regress/wasm/*' --only 'compiler/*' -- --no-wasm-direct
    suite tierup mjsunit default 1 --only 'wasm/*' --only 'regress/wasm/*' -- --no-wasm-direct --no-liftoff --no-wasm-lazy-compilation
    suite direct mjsunit default 1 --only 'wasm/*' --only 'regress/wasm/*' -- --wasm-direct-eager ;;
  # The tests of this repository, and the two makers of random programs: with the compilers' own limits, and with nearly every function cut in parts.
  own) d8_file; for f in "" --no-wasm-direct "--wasm-code-max-whole-joins=12 --wasm-code-part-joins=12" --stress-maglev --turbolev --always-sparkplug; do n=$(tr -cd 'a-z0-9' <<< "$f"); part "own-compilers-${n:-plain}" env LIMIT=900 "$here/compilers/run.sh" "$log/d8" $f; done
    for f in "$here"/direct/*.js; do for w in "" --wasm-direct-eager --no-wasm-direct; do part "own-direct-$(basename "$f" .js)$w" env -C "$SRC/deps/v8" timeout -k 5 900 "$log/d8" --expose-gc --allow-natives-syntax $w "$f"; done; done ;;
  # What only a program around V8 leads to: a debugger, interceptors, functions made of templates. It wants a counting v8_cctest and inspector-test.
  embedder) suite embedder inspector default 1
    suite embedder cctest default 1 --only 'test-api*' --only 'test-torque/*' --only 'test-debug*' --only 'test-accessors/*' --only 'test-macro-assembler*' --only 'test-assembler-wasm/*' --only 'test-run-wasm-relaxed-simd/*' ;;
  fuzz) d8_file; fuzz js 3000 sparkplug,maglev,turbofan,turbolev,osr,default 100 jitless
    # Not with jitless, which has no WebAssembly.
    if [ -x "$NW_ROOT/native/out/Release/d8" ]; then fuzz wasm 3000 liftoff,wasmturbo,wasmtier,direct 100 native:liftoff; else fuzz wasm 3000 wasmturbo,wasmtier,direct 100 liftoff; fi ;;
  # Every maker: what it is compared with stands first, then the sides.
  makers) d8_file; n=${NW_FUZZ:-500}
    for m in js jslong jscalls jsinterrupt jswords jsbigint jsedge jsexact jsodd jswide jsrare jsshallow; do fuzz $m "$n" sparkplug,maglev,turbofan,turbolev,default 250 native:jitless; done
    fuzz regexp "$n" regexpint,regexpjit,regexpbig,regexptier 250 native:regexpint
    for m in wasm wasm64 wasmshared wasmjspi wasmplain wasmhost; do fuzz $m "$n" liftoff,wasmturbo,wasmtier,direct 250 native:liftoff; done
    fuzz wasmlink "$n" liftoff,wasmturbo,wasmtier,directfirst 250 native:liftoff
    fuzz wasmfx "$n" liftofffx,wasmturbofx,directfx 250 native:liftofffx
    fuzz worker "$n" default,maglev,turbolev 250 native:ignition ;;
  # Many tests in each program, a realm for each: an hour, not a day. What is red so, and what cannot run so, has a program of its own.
  test262) part test262-many python3 "$here/batch262.py" 1 1 --jobs "$JOBS" --results "$log/test262.tsv" --rest "$log/test262-rest.tsv"; part test262-rest "$here/run.sh" test262 1 1 --warm --jobs "$JOBS" --only "@$log/test262-rest.tsv" ;;
  # One suite alone: <suite>/<variants>/<parts>.
  */*/*) IFS=/ read -r s v of <<< "$step"; suite one "$s" "$v" "$of" ;;
  *) echo "no step $step"; exit 2 ;;
esac; done
