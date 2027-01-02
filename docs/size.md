# The program's size and its start

`scripts/ship.mjs <linked> <out>` makes what a site ships; `scripts/size/parts.py <program> [<linker's map>]` says where the bytes are; `scripts/size/bench.js` times a loop of each part.

What ships is 57.7 MB, 19.8 MB as the gzip copy that the plugin makes and 15.7 MB with zstd. What that saves, measured on a program of 55 MB:

| Part of the program, MB | As linked | Shipped | What does it |
|---|---|---|---|
| Names of functions | 16.7 | 0 | They go to a file beside the program |
| Debug sections | 1.2 | 0 | `ship.mjs` |
| Exports | 0.6 (9,187 of them) | 0.04 (1,402) | C++ and Rust names go; C names stay, since `dlopen(null)` of `node:ffi` finds them |
| Code | 53.3 | 42.2 | Binaryen `-Os` with nothing inlined; 1.8 MB of it is the host's rewriting |
| Data | 28.4 | 12.9 | No second copy of the builtins' code (`0960`); Node's JavaScript and its code cache packed with zstd (`0961`) |

Code by library, before Binaryen, MB: V8 without its optimizing compilers 18.6, those 10.7, the builtins 5.7, Node 5.0, OpenSSL 2.5, LIEF 2.3, SQLite 1.8, ICU 1.8, Temporal (Rust) 1.3, the C++ library 0.6, zstd 0.5, brotli and ada 0.4 each.

## What is not used, and why

- **Binaryen with its inlining**: 0.8 MB smaller still, and V8's own compilers then take the engine two to three times as long to optimize.
- **Without `-rdynamic` and `--whole-archive`**: 35 KB. Nearly everything is reachable.
- **`-Os` and `-Oz` in the compiler**: 10 and 37 percent of a file of Node's, 14 percent of LIEF's. Binaryen takes part of the same.
- **LIEF** (2.4 MB): only `--build-sea` wants it, and `0820` writes a section of a WebAssembly file itself.

## The start

What a start does before the program's first instruction depends on the size: the file crosses to the page, its SHA-256 is taken, it is copied into shared memory, the engine checks it.

- **The engine's cache of compiled code never hits in Orivon.** Chromium keeps what it optimized of a `.wasm` it fetched itself, when the answer comes out of the HTTP cache. It asks for that at the next visit, but `Session.protocol.handle` of Electron gives each answer another response time, and Chromium takes code only for the same one. So each
  visit compiles anew what it calls. In plain Chromium the cache takes a file of an eighth of its own size at the most.
- **ICU's data** (33 MB) is read by blocks of 64 KiB, the items a process asks for (`0962`): 5 of 32 pieces of 1 MiB at a start, which the plugin names in `ahead`.
- **Threads**: three at a start of `-p 1+1` (`0781`).

A tab that holds the program at rest takes about 240 MB: the program twice (53 MB of the engine's, 53 MB shared for `/usr/bin/node`), compiled code, the page.
