# The judge

Every test of Node.js and of V8 that passes in the same Node.js built for this computer's Linux passes in the WebAssembly program. `run.sh` runs a share of a suite on the one and compares it with what the other answered.

```bash
. scripts/env.sh
tests/fetch.sh                                   # once: test262, the WebAssembly specification's tests, the user `nwtest` that the tests run as
tests/run.sh mjsunit 3 40                        # share 3 of 40 on the WebAssembly d8, compared with tests/native/mjsunit.tsv.gz
tests/run.sh mjsunit 3 40 --variants jitless,stress_maglev
tests/run.sh node 1 1 --only 'parallel/test-fs-*' --all
scripts/native.sh                                # only to record anew: builds the judge, hours on four cores
tests/run.sh node 1 1 --record                   # what the native program answers, into tests/native/
```

The suites want a checkout of orivon-shim 0.16.3 or later as the host: `NW_HOST` names it.

It ends with 0 when nothing differs. A red line is a test that passes natively and does not here; they are listed by the message they failed with, one cause below another, and the last 30 lines of each are in `out/fail/<suite>/`. A red test is run again alone, up to
three times, before it counts (above 60 red ones none is). What failed at first and then passed is printed as `unsteady`, with the file that keeps its first words (`....first`): find out why.

| File | What it is |
|---|---|
| `run.py`, `suites/` | The runner. V8's suites and Node's are read by their own harnesses (`deps/v8/tools/testrunner`, `tools/test.py`): lists, `.status` files, flags, what an output means. Only the starting is ours |
| `engine.sh` | The file that stands for a program: the native one, or the WebAssembly one on the host, on a disk of its own (`$W/root`) where node is `/usr/bin/node` |
| `warm.mjs` | Runs many programs, one after another, in one process of the host: `run.sh ... --warm`, for a first look |
| `tab-engine/` | `run.sh ... --engine tab`: the same tests in a page of headless Chromium, as a site runs a program: the engine's own V8, a kernel in a Worker, each file and socket a message away. `serve.mjs` has one browser for each job and many programs, one after another, in its page. `NW_TAB_SANDBOX=1` keeps Chromium's sandbox on, as a visitor has it (as root the browser runs as `nwtest`); what is red is run again in a browser of its own. `--engine site` starts each program as a site does (`setProgram`, `startProgram`), through the package's own Worker, pipes and file calls. `one.sh d8|node [args]` runs one program, `compilers/run.sh $PWD/tests/tab-engine/one.sh d8` a folder of them. `CHROME` names the browser, `electron/dist/electron` of the browser's packages too, whose engine is the one a visitor has, `NW_TAB_JS_FLAGS` flags of its V8 |
| `direct/run.sh --tab d8`, `stack/tab.sh <folder>` | WebAssembly that goes to the engine nearly as it came, and 200 shapes of recursion, in a tab |
| `orivon/` | The same tests in Orivon itself, in the tab of an installed site, and what a person does to one: [orivon/README.md](orivon/README.md) |
| `machines/run.mjs`, `machines/pack.sh` | The programs on an ARM processor, Windows and macOS: the thread questions of `parts/threads/arm`, `compilers/`, `direct/` and every tier of `parts/`, on the host, against the recorded native answers. `.github/workflows/machines.yml`, started by hand, runs it there on files of a pre-release, named by their sum: the packed npm package, whose `node.wasm` is asked the cases of `smoke/`, and the .tar.gz of `pack.sh` |
| `tab-engine.test.mjs` | That this engine tells a program that crashes from a page that dies, and that `NW_TAB_SANDBOX=1` gives its page the limits of a visitor's |
| `programs/python3.c` | What stands on that disk as `python3`: the terminal of `tools/pseudo-tty.py`, nothing else of Python. `/bin/bash` there is the host's `sh` |
| `addons/build.sh` | Compiles the add-ons and libraries of Node's own tests (`addons`, `node-api`, `js-native-api`, `ffi`, `sqlite`, the benchmark's) for the WebAssembly node, with the kit. Run it before `run.sh`, once for a tree: without it those tests find no add-on |
| `addons/packages.sh` | better-sqlite3, bcrypt and bufferutil from npm, compiled from the source they bring: they say what this computer's Node.js says with their own machine code |
| `addons/many.sh`, `many.js` | Twenty-six packages with C, C++ or Rust in them, by their README's example and the calls people make most, on both nodes. `rebuild` first makes those that need a checkout or a library: [docs/addons.md](../docs/addons.md) says how. `plugin/test/packages/run.mjs <folder> addons-many` is the same in a tab |
| `addons/libraries.sh` | The libraries of the system that `canvas` and `zeromq` need, compiled with the kit |
| `addons/bad.sh` | Add-ons that crash, lack a function, ask for memory there is not, or are no add-on: each ends in an error with its name |
| `addons/handoff.sh` | Two threads of an add-on take turns in one V8, each in the middle of its own calls, as `isolated-vm` does |
| `memory/idle-stacks.cjs` | Four Workers recurse deep, collect their heaps and rest, then recurse again: right as on this computer, and what the renderer holds while they rest is what it is run for (in a tab 1,376 MB after the recursion and 1,167 after the collections with `1810`; before it that did not fall) |
| `memory/given-back.cjs` | The engine's stacks are given back and taken again a hundred times, in JavaScript and WebAssembly, on the main thread and in a Worker: as deep as before each time |
| `memory/small-worker.cjs` | Workers of Node.js with the smallest heaps that a program can ask for, down to half a MB: each runs its lines, as on this computer's Node.js |
| `npm/run.sh` | npm and npx of `deps/npm` on both nodes, with a registry of this computer: they must say the same and leave the same files |
| `node-stack/` | Programs that recurse deep in Workers and through the inspector: `node <file>` prints a line for each kind and never ends early. `worker-nested.cjs`: text nested deep, compiled in a Worker |
| `files/readlink-calls.sh` | How often `readlink` asks the host: once, as on Linux |
| `files/linux.js` | What `fs` says of files where Linux has rules of its own; `linux.txt` is what Linux says: `node linux.js | diff linux.txt -` |
| `windows/` | A project to build and open on Windows or macOS: PASS or FAIL for each thing Linux does with names that differ by case |
| `v8-build-config.py` | The `v8_build_config.json` that V8's build would write |
| `native/` | What the native programs answered: test, variant, result, milliseconds. Written by `--record`, never by hand |
| `batch262.py`, `compare262.py` | test262 whole in minutes, a realm a test, on the one engine or the other; and what one variant's answers here differ in from native's in the same variant |
| `hot262.py` | test262 as food for the compilers: the text of each test is a function called eight times, and what each call did must be the same on both engines |
| `shares.tsv` | How many shares a suite needs for one to end in about a minute on four cores |
| `sandbox.tsv` | Tests that a cloud machine cannot judge (no IPv6, no open internet): to be recorded on another computer |
| `check-docs.test.mjs` | `README.md` and `docs/` against the files: links, paths and patch numbers (`scripts/check-docs.mjs`). `node --test tests/*.test.mjs` |
| `limits.tsv` | Tests that nobody can pass in a tab, each with its reason |
| `cctest-left.sh` | The 292 tests of single instructions that V8's own list skips on every processor (`test-run-machops`, `test-run-load-store`, `test-select-combine`): `v8_cctest` against C++, on the host or in a tab |
| `coverage.sh` | Which builtins, Maglev nodes and backend instructions a run of a build with `NW_COUNT=1` never emitted or never ran |
| `coverage-run.sh`, `coverage-join.py` | Runs all that `coverage.sh` is asked about on such a build, in parts, some 14 hours on four cores: V8's suites in seven variants, WebAssembly by V8's own compilers, `compilers/`, `direct/`, random programs, test262. After a move to a newer V8, `coverage-run.sh /count own` first: these tests reach what V8's own do not |

A second build is judged beside the first with folders of its own: `NW_SRC`, `NW_DISK`, `NW_OUT`, and `NW_NATIVE` for the native one it is compared with. A build with debug checks and V8's test features
(`configure.py --v8-with-dchecks -Dv8_enable_test_features=1 -Dv8_enable_verify_heap=1`, for the one and for the other) has answers of its own, recorded as `debug_<variant>`. `--variants gc_stress` runs on such a build
alone: elsewhere V8 takes `--gc-interval` without a word and collects nothing. What the lists for debug checks say is asked with `--only`.

The suites are `node` (all folders of `test/`), `node-cctest`, `uv`, and V8's `mjsunit`, `intl`, `webkit`, `message`, `inspector`, `debugger`, `wasm-js`, `wasm-spec-tests`, `cctest`, `unittests`, `test262`.

Without googlemock (node ships googletest alone; V8's DEPS names it) 93 of the 450 files of V8's unit tests are not built: `out/v8-tests-left-out.*.txt` of a configured tree names them. With its folder at `deps/googletest/googlemock` they are.

A result is what the program did, before any list of expected failures: a test V8 expects to fail is `FAIL` on both. A test that is skipped here, by a `.status` line for `wasm` or by its own words, and passes natively is red like any other.

`NW_PROGRAMS=<folder>` runs the programs of that folder (`node`, `embedtest`, `icudt.dat`), so that the tests go on while `$SRC` is built anew.
