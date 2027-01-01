# What a frame of the engine takes, and what is charged for it

V8 counts the engine's stack by a charge that it writes into each function. This holds the charge to what the engine really takes, without running anything to the end of a stack.

1. A host that keeps each module V8 makes: a copy of orivon-shim with the line of `keep-modules.diff` in `src/shim/wasix/`, where a module that a program made is compiled. It writes to `/tmp/made-modules` if that folder is there.
2. Programs run on it: `cat wasm-module-builder.js shapes.js > s.js; d8 --wasm-direct-eager s.js -- -1` (also with `--no-wasm-direct --liftoff-only` and `--no-wasm-direct --no-liftoff --no-wasm-lazy-compilation`), V8's tests, real modules.
3. `node fit.mjs <folder>` compiles each module with the native `d8` in both tiers of the engine, reads the size of each frame from its machine code and holds it to the charge. "under" has to be 0.

The larger part of a TurboFan frame is values of 8 bytes that the module computes twice: they are computed once and kept, over calls too. The charge is the locals, the operands, the most bytes of such values at a time (`BytesOfSharedValues`) and 1 byte for 48 of code.
