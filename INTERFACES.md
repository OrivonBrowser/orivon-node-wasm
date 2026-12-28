# What the parts agree on

Patches, scripts, plugin and host each rely on what stands here: a change to it changes all of them in one commit.

## N1. Code made while a program runs (`orivon-shim`, module `orivon_32v1`)

Four calls let a program add WebAssembly to itself while it runs. No released orivon-shim has them yet: 0.12.1, the newest, has not, and the next one brings them. [`port/include/orivon_code.h`](port/include/orivon_code.h) declares them for C and says what each answers.

```c
#define ORV(name) __attribute__((import_module("orivon_32v1"), import_name(#name)))
ORV(code_slots)   int code_slots(int count);
ORV(code_fill)    int code_fill(int first, int count, void *function);
ORV(code_install) int code_install(const void *bytes, int length, const unsigned *imports, int import_count, const unsigned *slots, int slot_count);
ORV(code_keep)    int code_keep(const void *bytes, int length);
```

- **`code_slots`** adds `count` slots to the function table, at the same numbers in every thread, and answers the first. **`code_fill`** puts one function of the program in `count` slots of the calling thread's table.
- **`code_install`** compiles a module and puts its exports `"0"`, `"1"`, ... in the slots named, in the calling thread. From `"e"` a module imports the memory (`"m"`), the function table (`"t"`) and, as `"0"`, `"1"`, ..., what the table holds at `imports[0]`, `imports[1]`, ...
- **Module `"x"`**: a module given to `code_install` or `code_keep` may import from it, by name, anything the program itself exports (functions, globals, tables, the memory, tags), and
  anything a module kept by `code_keep` in this thread exports. The latest kept wins, then the program. A name nobody exports is `-EINVAL`, and one console line says which.
- **`code_keep`**: compiles the bytes and instantiates them **in the calling thread alone**, and keeps their exports under `"x"` for as long as the thread runs. It puts nothing in the
  function table. It is for typed function tables, tags and globals that a C++ compiler cannot declare. A table it exports may be grown and written by later modules through their own
  instructions (`table.grow`, `table.set`): the host does not look into it.
- An installed module may also have a start function that calls what it imports, as long as it does not suspend. V8 fills its typed tables that way.
- Results as `code_install`: 0, `-EINVAL`, `-ENOMEM`, `-EFAULT`, `-ENOTSUP`.
- **Is it there?** the answer of `orivon_32v1.syscall(1000000)` has the value 16 in it (`& 16`; `& 8` is `code_install`). Without it V8 runs with `--jitless`.

## N2. The processor and the system

- Node is configured with `--dest-cpu=wasm32 --dest-os=linux`; gyp's `target_arch` is `wasm32` and `v8_target_arch` is `wasm`. `V8_TARGET_ARCH_WASM` and `V8_HOST_ARCH_WASM` are V8's names.
- In C and C++ `__wasm__` says what depends on the processor, `__orivon__` what depends on this system. The compiler defines `__linux__`, and Linux's code is what is compiled.
  `__EMSCRIPTEN__` is never defined. A line of the port that tests it, or `V8_OS_EMSCRIPTEN`, for what comes from the **processor** (no code in linear memory, 64 KiB pages, no guard pages)
  tests `V8_HOST_ARCH_WASM` instead; one that is Emscripten's own way is dropped, or gets its `__orivon__` twin.
- `V8_OS_LINUX` and `V8_OS_POSIX` are true. `V8_TARGET_OS_LINUX` is the target.
- `process.arch` is `wasm32`, `process.platform` is `linux`.
- The compiler is `orivon-wasix` 0.1.1 ("the kit"), which orivon-shim gives out with its releases, with `ORIVON_BUILD=eh`: no `fork`, no `dlopen`. `uv_spawn` uses `posix_spawn`.
- Pointers are 32 bits; there is no pointer compression and no sandbox. The memory may grow to 4 GiB: every pointer is unsigned.

## N3. The build

- One toolset. Everything, the build's own tools too (`torque`, `mksnapshot`, `node_js2c`, `node_mksnapshot`), is compiled to WebAssembly and run on the host:
  `--no-cross-compiling --emulator="$NW_ROOT/run-tool"`. `run-tool` is a script written by `scripts/configure.sh`; it gives a program the whole disk at its real paths.
- `NW_ROOT` holds all of it, `build/` of this repository unless the environment names another folder. The build files name `run-tool` in it, so a configured tree stays where it is: `src/` (Node with `patches/` applied, a git tree; `NW_SRC` names another place, so that a machine holds several), `kit/` (the compiler), `host/` (what runs
  programs), `native/` (Node of the same commit for this computer's Linux: the judge).
- `scripts/sources.sh` lays that out, `scripts/configure.sh` configures, `scripts/build.sh <target>` builds (`d8`, `node`, or a library's gyp name).
- `embedded.S` is what `mksnapshot` writes the builtins to on other processors. The port writes an object file itself (`embedded.o`): the gyp action takes that name for `wasm`.

## N4. The numbers of the patches

Patches are made with `scripts/save-patch.sh <area> "<subject>"` from commits in `$SRC`. They are applied in the order of their numbers, whichever of the two folders they lie in:

| Range | What | Files |
|---|---|---|
| 0001, 0002 | The base: v8-wasm's target, moved to this V8; `wasm32` in the build files | |
| 0100 to 0149 | V8 on this C library and this host | `deps/v8/src`, `deps/v8/include`, `tools/v8_gypfiles` |
| 0150 to 0199 | V8's compilers | `deps/v8/src/{compiler,maglev,baseline,regexp,wasm}` |
| 0200 to 0249 | Node's libraries and build files | `configure.py`, `common.gypi`, `node.gyp*`, `deps/*` but V8 and libuv |
| 0250 to 0299 | Vectors, and code that takes no time by a secret | OpenSSL, zlib, simdutf, simdjson |
| 0300 to 0399 | libuv and Node on this system | `src/`, `deps/uv` |
| 0400 to 0499 | What the suites need | `test/`, `tools/test.py`, `deps/v8/test`, `deps/v8/tools/testrunner` |
| 0500 to 0649 | Faults of the compilers that V8's tests found | V8 |
| 0650 to 0699 | WebAssembly that waits for a promise, continuations | V8 |
| 0700 to 0859 | What Node's own tests found | |
| 0860 to 0939 | What V8's own tests found | |
| 0940 and up | Everything later: depth of calls, size, speed, memory, add-ons, starts, limits | |

A patch that changes V8 belongs in `patches/v8/`, whose licence is another ([README.md](README.md)).

## N5. What "it works" means

- The judge is `native/`: Node of the same commit, compiled for Linux. A test that passes there passes here. `tests/run.sh <suite> <k> <of>` runs share `k` of `of` and compares with
  `tests/native/<suite>.tsv`, which `tests/run.sh --record` wrote from the native program. **An expectation is never written by hand.**
- A test nobody can pass here is a line of `tests/limits.tsv`: `suite`, `test`, `reason` (one of `native-addon`, `memory-over-4gb`, `other-processor`, `no-such-thing-in-a-tab`), and a sentence.
- `slow`, `flaky` and `later` are not reasons. A red test is run again alone, three times, before it is called flaky, and then its cause is looked for.
- Coverage of the compilers: a build with `NW_COUNT=1` counts, for every builtin, Maglev node and backend instruction, how often it was emitted and how often it was run. `tests/coverage.sh` names each with a zero.

## N6. What a site ships

`orivon-plugins/orivon-node-wasm/` holds `node.wasm` (one file up to 64 MiB, parts or a gzip of it above that), `icudt.dat` (language data), Node's own `npm` and `THIRD-PARTY-NOTICES`, `SOURCE.txt` and `COPYING.AGPL-3.0` (written by `scripts/notices.mjs` from the build), and `node.json`, which names each with its `sha256`; the project lies in archives.

```js
import { setProgram } from 'orivon-node-shim/programs'
setProgram('node', { url /* or a list of parts */, sha256, path: '/usr/bin/node',
  files: [{ path: '/usr/lib/node/icudt.dat', url, sha256 }],
  archives: [{ url, sha256, files: [{ path: '/orivon/app/server.js', offset, size, mode }] }],
  env: { NODE_ICU_DATA: '/usr/lib/node' } })
```

- `setProgram` too comes with the next orivon-shim. After it `spawn('node', args)`, `fork`, `exec`, `#!/usr/bin/env node` and `process.execPath` start that program (orivon-shim, `src/shim/child-process/README.md`).
- `process.execPath` is `/usr/bin/node`. What a program brings lies below `/usr/`, read only; the project below `/orivon/app`.
- A thread of a program that makes code has at least 984 KB of the engine's stack, in a tab's worker too.
- Nothing that ships names a folder of the build: `scripts/check-pack.mjs` says so.
