# What a frame of the engine takes, and what is charged for it

V8 counts the engine's stack by a charge that it writes into each function. This holds the charge to what the engine really takes, without running anything to the end of a stack. The program does not know what it runs on, so the charge has to hold on every processor and engine that is asked here.

1. Programs run on the Node host with `node --require keep.cjs` in front of the host's `wasix-run.mjs`; `/tmp/made-modules` holds the name of the folder where each module that V8 makes is then written.
2. Which programs: `cat wasm-module-builder.js shapes.js > s.js; d8 --wasm-direct-eager s.js -- -1` (also with `--no-wasm-direct --liftoff-only` and `--no-wasm-direct --no-liftoff --no-wasm-lazy-compilation`), `tests/parts/stacks/large-frames-*.js`, V8's tests, real modules.
3. `node fit.mjs <folder>...` compiles each module in both tiers of the engine, reads the size of each frame from its machine code and holds it to the charge. "under" has to be 0. The native `d8` of this computer is asked, and every arm64 engine that `NW_ARM64` names.

An ARM processor on an x64 computer: `qemu-aarch64` (Ubuntu's `qemu-user-static`) with the arm64 files of libc and libstdc++ (`libc6-arm64-cross`, `libstdc++6-arm64-cross`) as `-L`. Node.js for `linux-arm64` is V8 13.6; Electron 44 for `linux-arm64` with `ELECTRON_RUN_AS_NODE=1`, and the libraries it is linked with from Ubuntu's ports, is the V8 of Orivon's tabs. Both run the whole of `d8` too: Node.js in some 15 seconds.

The larger part of a TurboFan frame is values of 8 bytes that the module computes twice: they are computed once and kept, over calls too. The charge is the locals, the operands, the most bytes of such values at a time (`BytesOfSharedValues`) and 1 byte for 48 of code.
What differs on ARM: a load or a store takes a register or a number beside the base and not both, so V8 13.6 keeps one value more for each offset of each address, where x64 keeps none and V8 15.2 one for each address; and Liftoff keeps an `i32` in 8 bytes, where x64 takes 4.
