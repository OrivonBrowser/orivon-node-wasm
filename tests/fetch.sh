#!/bin/bash
# fetch.sh: readies this computer for tests/run.sh: test262 and the WebAssembly specification's tests at the commits V8's tree names, a user without rights. Both trees, $NW_ROOT/native and $SRC, get them; what is there is left.
set -euo pipefail
. "$(dirname "$0")/../scripts/env.sh"
COMMIT=7ab7fafa0003f73fc85c1b95d88094d33f7eb8bd SHA=1d497a1e7430094a41d06f38db775df4a63db5d587b2a8b08aba6fad5de19585
[ "$(id -u)" != 0 ] || id nwtest > /dev/null 2>&1 || useradd -u 1999 -m -s /bin/bash nwtest
f=$NW_ROOT/dl/test262; mkdir -p $NW_ROOT/dl
[ -f $f ] || { curl -sSfL --retry 4 --retry-all-errors -m 1200 "https://codeload.github.com/tc39/test262/tar.gz/$COMMIT" -o $f.part; mv $f.part $f; }
echo "$SHA  $f" | sha256sum -c --quiet
for tree in ${NW_NATIVE:-$NW_ROOT/native} $SRC; do
  v8=$tree/deps/v8; [ -d "$v8" ] || continue
  grep -q "$COMMIT" "$v8/DEPS" || { echo "$v8/DEPS names another test262: change COMMIT here" >&2; exit 1; }
  [ -d "$v8/test/test262/data/test" ] || { rm -rf "$v8/test/test262/data.part"; mkdir -p "$v8/test/test262/data.part"; tar xf $f -C "$v8/test/test262/data.part" --strip-components=1; mv "$v8/test/test262/data.part" "$v8/test/test262/data"; }
  # The WebAssembly specification's tests: V8's tree names each archive by its hash, which is its name in V8's bucket too.
  for suite in wasm-js wasm-spec-tests; do
    [ -d "$v8/test/$suite/tests" ] && continue
    sha=$(cat "$v8/test/$suite/tests.tar.gz.sha1"); a=$NW_ROOT/dl/$suite
    [ -f $a ] || { curl -sSfL --retry 4 --retry-all-errors -m 1200 "https://storage.googleapis.com/v8-wasm-spec-tests/$sha" -o $a.part; mv $a.part $a; }
    echo "$sha  $a" | sha1sum -c --quiet; tar xf $a --no-same-owner -C "$v8/test/$suite"; chmod -R a+rX "$v8/test/$suite/tests"
  done
  # What the tests write beside themselves;
  [ "$(id -u)" != 0 ] || { chown -R nwtest:nwtest "$tree/test" "$tree/benchmark" "$tree/deps/uv" "$v8/test"; chown nwtest:nwtest "$v8" "$tree"; }
done
echo "tests: ready"
