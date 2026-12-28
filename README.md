# orivon-node-wasm

Node.js as one WebAssembly program with the real V8 inside, whose compilers emit WebAssembly while the program runs, and the plugin that puts it in an [Orivon](https://github.com/OrivonBrowser) site.

A site ships an ordinary Node project, `node_modules` included and nothing changed. It runs in the visitor's tab, with real sockets and files under the permissions the visitor gives that site:

```bash
npm create fastify@latest my-app && cd my-app && npm install
npm install <this repository>/plugin # from a checkout: there is no package on npm yet
npx orivon-sdk build                 # dist-orivon/ is the site
```

- **Node.js 27** (V8 15.6), not a rewrite of its API: `http`, `net`, `fs`, `child_process`, `worker_threads`, `vm`, `node:sqlite`, npm and npx are Node's own code.
- **V8 with all its compilers**: Sparkplug, Maglev, TurboFan, Liftoff and the regular expression compiler write WebAssembly modules, which the browser's engine compiles.
- **WebAssembly inside it**, with promise integration, and **native add-ons** compiled from their source for this system.

V8's WebAssembly target comes from [**v8-wasm**](https://github.com/BrowserPorts/v8-wasm) by Ryan Wilson, moved here to a newer V8. Without it this project would not exist.

## What there is today

| Part | State |
|---|---|
| The source: patches, build, tests, plugin | Here |
| A built `node.wasm`, and the package on npm | Not published yet: you build it. Until this line changes, a package named `orivon-node-wasm` on npm is not ours |
| The host that runs it with its compilers on | **Not released yet.** The program asks its host for calls (`code_slots`, `code_fill`, `code_install`, `code_keep`; [INTERFACES.md](INTERFACES.md), N1); no [orivon-shim](https://github.com/OrivonBrowser/orivon-shim) that is out has all of them |
| On orivon-shim 0.12.1, the newest release | Node.js runs on the command line (`run-tool`, below), and all 21 programs of `tests/smoke/` print what Linux prints: servers, child processes, Workers, WebAssembly. It has V8's interpreters alone: it turns `--jitless` on by itself, and a loop takes 10 to 70 times as long. The plugin does not run: it needs that host's `setProgram` |

So today you can read it, change it, and run it without the compilers. The numbers below were measured with that coming host, and every whole build so far was made with it too: on 0.12.1 a build is not proved, only its tool `torque` has run there. Please open an issue where it stops.

## What runs

"Of" counts the tests that pass in the same Node.js built for Linux; every one of them is expected to pass here.

| Suite | Passes here |
|---|---|
| Node's own suite, in the Chromium of Orivon (Electron 44) | 7,541 of 7,573 |
| Node's own suite, with Node 24 as the host | 7,550 of 7,581 |
| test262, whole: by default and with `always_turbofan` | 102,985 of 102,985; four more compiler settings had all but one test, before `1330` mended it |
| V8's `mjsunit`, by default | 8,945 of 8,969 |
| The same with `stress_maglev`; `turbolev`; `always_turbofan` | 8,843 of 8,867; 8,900 of 8,924; 8,240 of 8,262 |
| V8's `cctest`, 6,399 tests | All but 46 |
| V8's `unittests`, 6,454 tests | All but 33 |
| V8's `debugger`, `webkit`, `intl`, `wasm-js`, `wasm-spec-tests` | All |
| V8's `message` (373) | All but 4 ([`tests/limits.tsv`](tests/limits.tsv)) |
| V8's `inspector` (462), libuv's tests (507) | All but 2; all but 16 ([`tests/libuv/differences.tsv`](tests/libuv/differences.tsv)) |

The 24 of `mjsunit` are the same in each setting, but for two that fail natively too with `always_turbofan`: 14 want more memory than 32 bits address, 8 ask for something of another processor, and 2 map one memory at two addresses. With `always_turbofan`, `wasm/wasm-gc-inlining` counts as passed and fails four times in five: a function is optimised at another moment than the test expects, with no wrong value. In V8's settings `stress`, `always_sparkplug` and `jitless` an earlier build ran the suite too, with nothing left that has no known cause.

25 of Node's tests cannot pass in a tab. [`tests/limits.tsv`](tests/limits.tsv) names each with its reason: a `Buffer` over 2 GB, the registers of another processor, a list of memory mappings that a WebAssembly program does not have. The other seven, six with Node 24 as the host, fail for reasons that are known ([docs/limits.md](docs/limits.md)).

Seconds until the first right answer, from the address typed into Orivon's bar, against the same project in Node 24 on the same Linux machine:

| Project | First visit | A later visit | Node 24 |
|---|---|---|---|
| Express with 18 usual packages | 5.1 | 3.4 | 0.4 |
| Verdaccio | 6.5 | 4.8 | 0.6 |
| Node-RED | 8.3 | 5.7 | 0.6 |
| Uptime Kuma | 9.5 | 7.9 | 1.0 |
| Next.js, `next start` | 9.5 | 7.7 | 0.4 |
| NestJS, `nest start` | 15.1 | 13.3 | 1.8 |
| Ghost | 38.6 | 23.2 | 1.6 to 5.8 |
| Vite 8 with React, its page drawn | 11.9 | 9.6 | 0.9 |
| `next build --webpack`, to its end | 70.0 | 44.5 | 7 to 10 |

**It is slow to start and it is large.** A later visit to a server takes 2 to 23 s where Node takes 0.2 to 2.6, and a tab holds 0.5 to 3 GB. A visitor downloads about 39 MB before the project's own files, 19.6 of them Node.js.

| Once it runs | Here | Node 24 |
|---|---|---|
| Hot JavaScript (closures, calls, parsing, classes) | 2 to 3 times slower | |
| Compiling much new code | 7 to 8 times slower | |
| Another `node` started by the program | 83 ms | about 40 ms |
| `vite build` of a small project | 8.0 s | 0.4 s |
| `next build --webpack`, outside a tab | 62 s | 13 s |

[docs/limits.md](docs/limits.md) says what differs from Node on Linux, and what to do instead.

## Building it

On Linux x64, with Python 3, `curl`, `git`, `xz` and Rust (`rustup`, or `cargo` and `rustc`: V8's `Temporal` is Rust). It takes an hour or more on four cores, 16 GB of memory and about 25 GB of disk.

```bash
. scripts/env.sh                                   # 1: the folders and tools. NW_ROOT, build/ here unless you set it, holds all that follows
scripts/sources.sh                                 # 2: fetches the compiler, the host and Node (deps.json has their hashes), and applies patches/
scripts/build.sh node                              # 3: configures, then builds $SRC/out/Release/node
cd $SRC/out/Release                                # 4
$NW_ROOT/run-tool ./node -p 'process.versions.v8'  # 5: prints the version of V8
```

`NW_CLUSTER=1 scripts/configure.sh` before step 3 compiles several files of V8 at a time, which takes a third of the time. `node scripts/ship.mjs $SRC/out/Release/node <out.wasm>` makes the file a site ships:
without debug sections, smaller, and already rewritten for the host. The names of its functions go to `<out.wasm>.names`. That, and the suites in `tests/`, want a checkout of orivon-shim as the host, since its npm package leaves out the script that rewrites a program:

```bash
git clone --branch v0.12.1 --depth 1 https://github.com/OrivonBrowser/orivon-shim && npm ci --prefix orivon-shim
export NW_HOST=$PWD/orivon-shim
```

[tests/README.md](tests/README.md) says how the suites are run, and [plugin/README.md](plugin/README.md) how the plugin is used and tested.

## Where things are

| Path | What it is |
|---|---|
| [docs/how-it-works.md](docs/how-it-works.md) | How V8's compilers, the host, threads and the snapshot work here |
| [docs/limits.md](docs/limits.md) | What differs from Node on Linux, and what to do instead |
| [docs/patches.md](docs/patches.md) | Each patch, and what breaks without it |
| [docs/stacks.md](docs/stacks.md), [docs/addons.md](docs/addons.md), [docs/size.md](docs/size.md) | Promises and continuations of WebAssembly; native add-ons; where the bytes of the program are |
| [docs/moving-to-a-new-node.md](docs/moving-to-a-new-node.md) | Taking a newer Node release |
| `deps.json` | Every source with its hash, and where code taken from others comes from |
| `patches/` | What is changed in Node (`node/`) and in its V8 (`v8/`), applied in the order of their numbers |
| `port/` | The host's calls for made code, as a C header |
| `scripts/` | `sources.sh` fetches and patches, `configure.sh`, `build.sh <target>`, `save-patch.sh` keeps a change |
| `tests/` | Node's and V8's own suites, judged by the same Node built for Linux, and tests of this project's own |
| `plugin/` | The [`orivon-sdk`](https://www.npmjs.com/package/orivon-sdk) plugin and what it puts in the page |
| `packaging/` | What the built program is made of, with the licence of each part |
| [INTERFACES.md](INTERFACES.md) | What the parts agree on |

## Licence

| Files | Licence |
|---|---|
| `patches/v8/` | **GNU AGPL 3 or later** ([LICENSE.AGPL-3.0](LICENSE.AGPL-3.0)): v8-wasm, Copyright (C) 2026 Ryan Wilson ([NOTICE](patches/v8/NOTICE)), and this project's changes to it. Lines that are V8's keep V8's BSD licence |
| The program built from this, `node.wasm`, as a whole | **GNU AGPL 3 or later**, because of `patches/v8/`. Its parts keep their own licences: `scripts/notices.mjs` writes them all beside it, with where the source is |
| `patches/node/` | MIT for what this project wrote. A patch changes a source that keeps its own licence, and what is made from that source is under it: OpenSSL's (`0200`, `0201`, `0240`, `0251`, `0253`, `0254`) is Apache 2.0, Node's and libuv's MIT, ICU's Unicode, zlib's its own, SQLite's public domain |
| `tests/native/` | MIT. The names of tests in it are those of Node, libuv (MIT), V8, test262 and web-platform-tests (BSD 3-Clause) |
| `plugin/test/fixtures/windows-bin/bin.json` | Command files as npm's `cmd-shim` writes them (ISC) |
| `packaging/texts/` | Licence texts of others, each its own |
| Everything else | MIT ([LICENSE](LICENSE)) |

What `scripts/sources.sh` and `tests/fetch.sh` download is not in this repository and keeps its own licence. A site that serves `node.wasm` owes its visitors the source: the plugin puts the offer beside it. Your own project keeps the licence you give it.

Node.js is a trademark of the OpenJS Foundation. This project is not connected with it.
