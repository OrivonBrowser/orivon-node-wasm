# Moving to a newer Node release

Take a release, never Node's main branch.

1. **Pins.** In `deps.json`, set `node`'s `commit`, `url` and `sha256`. A new V8 in it may need a newer `googletest` (the commit V8's `DEPS` names). Rename the version in `README.md` and `plugin/`.
2. **Series.** Run `scripts/sources.sh` into a new folder (`NW_SRC=<folder>`). It stops at the first patch that does not apply. Mend it in that tree, commit, and keep it with `scripts/save-patch.sh --again <number>`; go on until all apply without fuzz.
   The big one is `patches/v8/0001-wasm-target.patch`, V8's WebAssembly target: if [v8-wasm](https://github.com/BrowserPorts/v8-wasm) has moved to a V8 closer to the new one, start from its change.
   A patch that adds a file (`1001`, `0884`) needs `scripts/configure.sh` run again. Check the list of names that add-ons find (`tools/orivon/symbols.py`, `1060`): it must never name `alarm`, `setitimer`, `timer_create`,
   `shmat`, `shm_open` or `sem_open`, which make the C library mark the program, and every loop or load is then rewritten.
3. **List what changed in V8**: `scripts/port-list.py <old v8> <new v8> <patched v8> --check patches/v8/OPERATIONS.md` names every Maglev node, operation, builtin and assembler function that is new, gone or changed and has no line in
   `patches/v8/OPERATIONS.md`. Handle each and write its line. `scripts/port-labels.py <patched v8>/src` finds Maglev nodes that give up compiling in silence.
4. **Numbers that were measured, not chosen**: the charges of the engine's stack in `builtin-abi-wasm.h` (see [how-it-works.md](how-it-works.md)) go with V8's frames. Measure again if `tests/compilers/` or `tests/stack/` shows the depth changed. New C++ in V8 that calls itself as deep as its input says has to ask for a fresh
   stack (`fresh-stack-wasm.h`, `0941`).
5. **Build**: `scripts/build.sh -k node d8` goes on past errors, so one build shows them all. Patch `0153`'s flag (`-fno-optimize-sibling-calls`) must stay.
6. **Run first**: `tests/smoke/run.sh`, then `tests/compilers/run.sh <d8>`, and Node's `test/parallel/*stack*` and `*deep*`. Then `tests/libs/run.sh` for the libraries Node ships. After a new OpenSSL, and after a new compiler too, `tests/libs/review/run.sh ct`: it finds a branch or an address that a key decides, which no answer shows.
7. **Native answers.** The suites are judged by the same Node for Linux: `scripts/native.sh` builds it (hours), then `tests/run.sh <suite> 1 1 --record` for each suite writes `tests/native/`. Never write an expectation by hand.
8. **Suites**: `tests/addons/build.sh` first, once for a tree, or the tests with add-ons find none. Then `tests/run.sh <suite> <k> <of>`, one share of each first, then all (`tests/batch262.py` is much faster for test262). Read `tests/limits.tsv` again: a test that was removed or renamed leaves a line that excuses nothing.
9. **What ships**: `scripts/ship.mjs` on `node`; `scripts/addon-files.sh <program folder>` puts Node's headers and the names for add-ons where the plugin's `program/` is made; `tests/addons/packages.sh` and `tests/npm/run.sh`.
10. **The notices**: `node scripts/notices.mjs --check --release <out/Release>` names what the new tree compiles that `packaging/licences.json` does not.
11. **The page**: `plugin/test/`, on a real Orivon as well as headless.

## At each new engine

The charges of the engine's stack also go with the engine's own compilers: how much of a frame they take for a value that is used twice, or over a call (`1550`, `1551`). So at each new Electron in Orivon, without a new Node:

1. Measure the frames again with `tests/stack/frames/`, as [its README](../tests/stack/frames/README.md) says. None may be charged less than it takes: a program would then end the tab in place of throwing its `RangeError`.
2. Run `tests/parts/stacks/large-frames-*.js` and `tests/compilers/` in the tab, with the sandbox as a visitor has it.
