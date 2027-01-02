# Modules that others write

| File | What it is |
|---|---|
| `run.mjs`, `modules.js` | Random modules of `wasm-smith` (`cargo install wasm-tools --no-default-features --features smith,...`) and of Binaryen's `wasm-opt --translate-to-fuzz`, each run in several tiers and held to the native d8. `node24 run.mjs --maker smith --from 0 --count 1000 --tiers liftoff,direct,cutturbo` |
| `modules-threads.js` | `run.mjs --program modules-threads.js`: each module in two threads, which the second gets by `postMessage`, before, while or after the first runs it |
| `packages.mjs` | What twenty packages of npm with WebAssembly in them compute, a hash a line, the same under node24 and ours: `node packages.mjs <folder with node_modules and a font.ttf> <name>...` |
| `node-streaming.cjs`, `node-more.mjs` | node: modules by streaming, whole and broken, over HTTP; one module in many threads, over ports and channels, in a context, by `import`, through `node:wasi`. The `.txt` beside each is what node24 prints |
| `testsuite.mjs` | WebAssembly's own test suite, with its proposals, as programs that print what each command gives. The programs go in a folder beside `tests/parts/wasm` of a copy of this repository, with what the native d8 prints as `<name>.txt`, and `run.mjs` of `tests/parts` runs them |

What compares nothing: the end of the stack, a memory over 512 MB, an array or a memory that a program of 4 GB cannot hold. An atomic access that is both unaligned and out of bounds is told as the one or the other, natively by the first check of that processor.
