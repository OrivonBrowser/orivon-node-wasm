# orivon-node-wasm

Node.js as one WebAssembly program with the real V8 inside, whose compilers emit WebAssembly while the program runs, and the plugin that puts it in an [Orivon](https://github.com/OrivonBrowser) site.

A site ships an ordinary Node project, `node_modules` included and nothing changed. It runs in the visitor's tab, with real sockets and files under the permissions the visitor gives that site:

```bash
npm create fastify@latest my-app && cd my-app && npm install
npm install orivon-node-wasm orivon-sdk
npx orivon-sdk build                 # dist-orivon/ is the site
```

- **Node.js 27** (V8 15.6), not a rewrite of its API. It is an alpha, 27.0.0-alpha.0.5.0, and calls itself v27.0.0. These are Node's own code: `http`, `net`, `fs`, `child_process`, `worker_threads`, `vm`, `node:sqlite`, npm and npx.
- **V8 with all its compilers**: Sparkplug, Maglev, TurboFan, Liftoff and the regular expression compiler write WebAssembly modules, which the browser's engine compiles.
- **WebAssembly inside it**, with promise integration, and **native add-ons** compiled from their source for this system.

V8's WebAssembly target comes from [**v8-wasm**](https://github.com/BrowserPorts/v8-wasm) by Ryan Wilson, moved here to a newer V8. Without it this project would not exist.

## Where it stands

It works, and it is young: version 0.1.0. A project on Express, Fastify, NestJS, Next.js or Vite starts as it is, and the program answers the suites of Node.js and V8 as Node.js on Linux does, but for the tests named below.

| It needs | Version |
|---|---|
| [`orivon-sdk`](https://www.npmjs.com/package/orivon-sdk), which builds the site | 0.11.0 or later |
| [`orivon-shim`](https://www.npmjs.com/package/orivon-shim), the host that runs the program. It comes with the SDK | 0.16.3 or later |
| [Orivon](https://github.com/OrivonBrowser/orivon-mvp/releases), for whoever opens the site | 0.2.2 or later |
| Node.js on your computer, for the build | 22.18 or later |

What does not work, in short ([docs/limits.md](docs/limits.md) has all of it):

- **Machine code.** A package with a native add-on needs a WebAssembly build or one that you compile; `next` builds with webpack, not Turbopack; TypeScript 7 gives way to 6.
- **Speed and size.** See the tables below. A program has 4 GB at most, and all programs of one tab 8 GB together.
- **The browser's own limits**: 64 programs at once, about 3,800 calls that wait for a promise at once inside one WebAssembly program, no address of the computer's network.
- **Mostly tried on Linux on x64**, where every number here is from. In a tab of Orivon two small servers, one of them Express with a child process, answer on Windows on x64 and on a Mac with an Apple chip too. Outside a browser, in Node.js, this repository's own tests (`tests/machines`, 1,408 runs) pass on Linux on ARM, on a Mac with an Apple chip and on Windows on x64 and ARM. Not tried: a phone, an Intel Mac.

## What runs

Everything here is held to the same Node.js, or the same V8, built for Linux: a test that passes there is expected to pass here. In Orivon's engine, with the browser's sandbox on, on the program that is released:

| Suite | Answers otherwise than on Linux |
|---|---|
| test262, whole (103,849 runs) | 0 |
| V8's `wasm-spec-tests` (280) and `wasm-js` (139), each with four settings of the compilers | 0 |
| V8's `mjsunit`: `compiler`, modules and regular expressions (1,279) | 0 |
| V8's `mjsunit`: `wasm`, `maglev`, `regress` (5,307) | 11, beside the eight that [`tests/limits.tsv`](tests/limits.tsv) names: nine that V8's own list leaves out on this processor, two that map one memory at two addresses |
| Node's tests of streams, WASI, links and paths (505) | 0 |
| Node's tests of workers, `vm` and garbage collection (364) | 2: `pummel/test-vm-memleak` and `addons/cppgc-object` ([docs/limits.md](docs/limits.md)) |
| This repository's own: `tests/parts` in every tier of the compilers (1,264 runs), `tests/direct` (64), `tests/compilers` (48), `tests/smoke` (21) | 3, which want over 3,800 calls or continuations to wait at once |

Whole suites. Node's own ran on the program that is released; the others on a build of this source before its last repairs, which concern calls through tables, references in WebAssembly, the frames of hot functions, and memory that grows or rests:

| Suite | Passes here, of what passes on Linux |
|---|---|
| Node's own suite, in Orivon's engine | 7,546 of 7,581 |
| V8's `mjsunit`, by default | 8,945 of 8,969 |
| The same with `stress_maglev`; `turbolev`; `always_turbofan` | 8,843 of 8,867; 8,900 of 8,924; 8,240 of 8,262 |
| test262 with `always_turbofan`; `turbolev` | All |
| V8's `cctest`, 6,399 tests | All but 36 |
| V8's `unittests`, 6,454 tests | All but 34 |
| V8's `debugger`, `webkit`, `intl` | All |
| V8's `message` (373) | All but 4 ([`tests/limits.tsv`](tests/limits.tsv)) |
| V8's `inspector` (462), libuv's tests (507) | All but 2; all but 16, of the 18 that [`tests/libuv/differences.tsv`](tests/libuv/differences.tsv) names |

Of Node's 35, 25 cannot pass in a tab: [`tests/limits.tsv`](tests/limits.tsv) names each with its reason, such as a `Buffer` over 2 GB or the registers of another processor. The other ten fail for reasons that are known ([docs/limits.md](docs/limits.md)), three of them for time alone.
Of `mjsunit`'s 24, 14 want more memory than 32 bits address, 8 ask for something of another processor, and 2 map one memory at two addresses.

Seconds until the first right answer, from the address typed into Orivon's bar, against the same project in Node 24 on the same Linux machine. Measured on an earlier build of this source. Beside that one, on one machine in turns, the released one starts NestJS as fast, Express 4 to 6 % later, and Vite's page up to 10 % later at a later visit; Ghost's later visits are 14 % quicker:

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

**It is slow to start and it is large.** Of the 16 projects measured, most of them in the table, and `next build` aside, a first visit takes 3 to 39 s and a later one 2 to 23 s where Node takes 0.2 to 5.8 s, and a tab holds 0.5 to 3 GB. A visitor downloads about 40 MB before the project's own files, 19.8 of them Node.js.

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
without debug sections, smaller, and already rewritten for the host. The names of its functions go to `<out.wasm>.names`. That wants `esbuild` beside the host,
and the suites in `tests/` want a checkout of orivon-shim, since its npm package leaves out some of its scripts:

```bash
git clone --branch v0.16.3 --depth 1 https://github.com/OrivonBrowser/orivon-shim && npm ci --prefix orivon-shim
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
| `packaging/` | What the built program is made of, with the licence of each part, and how a release is made ([RELEASE.md](packaging/RELEASE.md)) |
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
