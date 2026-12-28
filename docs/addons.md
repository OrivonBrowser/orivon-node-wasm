# Native add-ons

An add-on is a WebAssembly module (`-shared`, position independent, the kit's `pic` build) with the name it has on Linux, `x.node`. `dlopen` in node (`deps/uv/src/unix/dl-static.h`, `1060`) looks at the file's first bytes, says what Linux says of a wrong one, and asks the host, which links it in every
thread of the program: a libuv worker or a thread of the add-on calls its functions too. [plugin/README.md](../plugin/README.md) says how a developer compiles one; this page is for who works on it.

**What an add-on finds of node** is the list `__orivon_symbols`, written at each build from the objects by `tools/orivon/symbols.py`: some 11,000 functions of Node-API, `node::`, libuv, V8's public API, the C library, OpenSSL and zlib. No export is added for them, so a thread that loads nothing pays nothing but the
size of the table. `out/Release/addon-symbols.txt` has the names, against which `orivon-node-wasm rebuild` checks an add-on as it is built. C++'s own library is not node's: each add-on has its own copy, hidden (`plugin/addons/hide.js`).

## How a package is built

`plugin/addons/rebuild.js` runs a package's own install script, in a copy, with a folder of tools before everything else on `PATH`: `node-gyp` for this system, `node-gyp-build` and `node-pre-gyp` that compile, `prebuild-install` and its like that find nothing to fetch, `pkg-config` that sees what the kit built. A file loaded before every script
(`guise.cjs`) makes `process.arch`, `platform` and `versions` those of the program. What a script would do on Linux for a processor that nobody publishes a build for is then what happens. Where that made nothing, `node-gyp rebuild` is npm's own rule.

| What a package needs | For example | Where it is met |
|---|---|---|
| Its install script writes files the build reads, its build file lies further down, or CMake builds it | `cpu-features`, `ssh2`, `zeromq`, `sodium-native` | `rebuild.js`, `bare.js`, `addon.cmake` |
| Its sources know processors by name | `leveldown`, `classic-level`, `re2`, `@parcel/watcher` | `known.js`: rules by the file of a library that many packages carry |
| V8 changed a call in this version of Node.js, for every computer | `isolated-vm` | `known.js` |
| node-addon-api before version 7 with a new clang | `keccak` | `1062`, in Node's header |
| A header of Linux that the C library lacks | `@serialport/bindings-cpp` | `include/asm/termbits.h` |
| `forkpty` | `node-pty` | `include/pty.h`, over `vfork`; `1063` says where a thread's `vfork` comes back to |
| `syscall` | `re2` | `support.c` |
| `-fstack-protector`, which the compiler has not | `@parcel/watcher` | `cc.js` leaves it out |
| Libraries of the system | `canvas` (cairo, pango, pixman), `zeromq` (libzmq) | The developer compiles them with the kit; the line that says so names the library. `tests/addons/libraries.sh` does that for `canvas`, thirteen of them |

**`vfork` in an add-on.** `vfork()` is a macro: `setjmp` into a variable of each thread's own, which the program's `execve` and `_exit` jump back to. An add-on cannot name that variable, hence `1063`. The jump passes the frame the child ran in, and C++ destroys the variables of that frame on the way, which are the parent's: `pty.h` gives the
`exec` family and `_exit` a name of its own that is said not to throw, and the compiler then has nothing to run.

**Rust.** The kit's compiler has the target `wasm32-wasmer-wasi-dl` (position independent). `rust/link.js` stands for clang as its linker: it drops what shapes a module that stands alone, and adds a constructor that calls every `__napi_register__*`, which napi-rs leaves to its loader where the target is WebAssembly. `rust/emnapi.c` lies under the
name of the library napi-rs links there. `target_arch = "wasm32"` in a crate often means "a page, with neither files nor threads" (`lightningcss`): such a source is told `target_os = "unknown"` there instead, by a rule of `known.js`, in a copy of the checkout. `@swc/core` is built without its feature `plugin`, which brings a WebAssembly
engine of machine code: `rebuild @swc/core --rust <checkout>/bindings/binding_core_node -- --no-default-features --features swc_v1`.

**Which C library.** Some packages put its name into their files' (`detect-libc`: `linuxmusl-wasm32`), once as they build and again as they load. A site's `/usr/bin/ldd` says musl; `guise.cjs` lets a build read that file, `/proc/self/exe` and `process.report` as the site has them.

**Loading.** The host rewrites each library as it loads it, two thirds of the time: `rebuild` does that once (`program/runnable.mjs`, made with the program's own host). `sqlite3`, 2.4 MB, loads in about half a second.

## The packages' own tests

Each repository at the tag of the published version, on Node.js 24 for Linux and here with the add-on that `rebuild` made.

| Package | Linux | Here | What differs |
|---|---|---|---|
| `sqlite3` | 171 of 171 | 171 of 171 | |
| `classic-level` | 5,340 of 5,341 | 5,340 of 5,341 | The same one fails |
| `secp256k1` | 574 of 574 | 574 of 574 | |
| `argon2` | 34 of 34 | 34 of 34 | |
| `utf-8-validate` | 10 of 10 | 10 of 10 | |
| `@parcel/watcher` | 142 of 143 | 142 of 143 | The one wants the program `watchman` |
| `sodium-native` | 327 of 327 | 323 of 327 | Two expect a length over 4 GiB, two that `mprotect` stops a read or a write |
| `re2` | All files | All but `test-offsets.mjs` | `groups: 0xffffffff` overflows the package's own `2 * (1 + groups)` in 32 bits, and the process ends |
| `canvas` | 307 of 307 | 304 of 307 | The three want SVG, which is librsvg, in Rust, not built |

- **`canvas`.** What its libraries need said is in `tests/addons/libraries.sh`: GLib finds things out by running programs, so `wasix-run` is on `PATH`; it calls `fork`, which is answered with `ENOSYS`; it wants libffi, which knows no such processor, and gets one that stops the program, where drawing never comes.
- **`isolated-vm`.** To make a snapshot it takes its isolate out of Node's platform before it disposes of it, where `node.h` asks for the reverse; `known.js` puts the two in order. Each run in an isolate while all threads of its pool are busy starts a thread, and one costs about 35 MB and 40 to 50 ms here: 24 isolates at once stay at 1.8 GB.
- **`usb`** 3 is Rust over the kernel's own files of devices, brings no source to npm, and says "Cannot find native binding", as on any system it has no build for.
