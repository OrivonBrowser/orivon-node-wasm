# WebAssembly that waits: promises and continuations

`WebAssembly.promising` and `WebAssembly.Suspending` work inside this V8 (`0650`), and WebAssembly's continuations behind `--experimental-wasm-wasmfx` (`0651`).

The stack of a call that waits is two things: memory, which holds V8's frames as on every processor (`wasm::StackMemory`), and frames of the engine, which run the code. So each `StackMemory` has a stack of the host's beside it (`HostStack` in
`deps/v8/src/codegen/wasm/code-host-wasm.h`, over WASIX's `context_*` calls), and the two move together. What the rest of V8 knows of stacks holds as it is.

## Ways to do it, measured

In Node.js 24 as the host, on four cores that other work shared.

| Way | To go and come back | To make one | Holds |
|---|---|---|---|
| A stack of the host's for each call (this is what is built) | 1.9 µs | 20 µs, then used again | 10,000 in 228 MB, the whole process |
| A thread for each call | 270 µs | 41 ms | 300 in 4 GB: a thread has compiled code and tables of its own, and V8's heap belongs to one thread |
| V8's interpreter of WebAssembly, whose frames are in memory | Not built | None | Every such export would be 5 times slower than Liftoff, whether it waits or not |

## What to know before changing it

- A builtin cannot begin on one stack and end on another. The wrapper is two builtins: `WasmReturnPromiseOnSuspendAsm` stays with the caller, `WasmStackStart` is the first function of the new stack. They speak through `Isolate::StackMessageField`.
- An exception of the engine cannot leave a stack. `WasmStackStart` catches all; what the promise does not take (the end of a Worker) is thrown again by the frame that waited.
- Elsewhere V8 finds a handler by reading frames and then sets the central stack's flag. Here the engine unwinds, so each frame that catches calls `Isolate::ReturnToCatchingFrame`.
- `v8_wasm_switch_host_stack` has no frame in memory, and must not get one: C++ and JavaScript that a WebAssembly stack calls run on the central stack, from the very place where the caller left it.
- A stack takes its whole size of the program's 4 GB. The first 64 are as large as elsewhere (984 KB), up to 1,024 they have 256 KB, then 64 KB, 2 GB in all: about 14,500 calls may wait at once, and the next is a `RangeError`.
- A call that waits goes on in the thread it began in, or V8 stops with a message.

## Continuations

`cont.new`, `cont.bind`, `suspend`, `resume`, `resume_throw`, `resume_throw_ref` and `switch` run on the same stacks. What differs from other processors:

- **A handler is not jumped into.** Elsewhere `suspend` loads the stack, the frame and the place of the handler. Here the function that resumed waits, in the engine's frames, for the builtin `WasmFXResume`. That returns, and the code after the call looks what happened: the lowest bit of the result says "suspended", the rest is where
  the isolate's stack message is, and that names the handler by its place among those of the call (`CodeGenerator::GenerateWasmEffectHandlers`).
- **The first function of a stack is `WasmFXStackStart`.** It has no frame in memory, so the last one that whoever walks the stack sees is the wrapper's. It catches what the continuation throws, and `WasmFXResume` in the parent throws it again.
- **The wrapper returns** its results' address to `WasmFXStackStart`; `WasmFXReturn` is never called. The results lie in a frame that is gone: what runs before the parent reads them stays below.
- **The arguments of a new continuation** lie 1 KB below the top of its memory: the C++ that enters made code has its frame above them (`kHostStackEntrySize`).
- `resume_throw` wakes the stack with a message, and the builtin that waits there throws. A continuation that never ran has no frame: its stack is given back, and the caller throws.

**Continuations that nobody has.** Other processors keep the stack of a dropped continuation for ever, which costs them address space. Here it takes its size of the program's 4 GB, so a full collection gives it back. The stacks of waiting continuations are no roots of that collection (`Isolate::MarkReachedContinuations`): one is visited once its
`WasmStackObject` is marked, until none is added, and the rest are freed with their stacks of the host. A small collection keeps them all. At 512 stacks, and each time they have doubled, `cont.new` collects first. A stack that waits for a promise is a root, as elsewhere, and so is every stack of another thread than the one that collects.

| | Here | V8 on x64 |
|---|---|---|
| `resume` and `suspend`, with the call from JavaScript | 1.2 µs | 0.12 µs |
| `switch` | 0.5 to 1 µs | 0.07 µs |
| Make a continuation and run it to its end | 70 µs | 23 µs |
| 50 million calls of WebAssembly, no stack switching | 26.1 ms | 27 ms |

A switch is the engine's own, so nothing here makes it faster.
