# What a collection reaches last

A full collection marks in an order: what the program holds, then what waiting continuations hold (`0651`), then what the C++ heap holds for callers on the stack (`1680`). Each step can reach the key of a `WeakMap`, whose
value then has to be kept too. These programs make such graphs and look at all that is left of them. Every line is the same on the native engine; `bad 0` is right.

| Program | What it asks |
|---|---|
| `graphs.cjs <from> <count> [every]` | Node, `--expose-gc`: random graphs of contexts, scripts, `WeakMap`s, waiting calls (JSPI), `AsyncLocalStorage`, channels, generators, `FinalizationRegistry`; collections of each kind from callbacks, sorts, a paused debugger, other contexts. In pieces of 50: a run grows with what the debugger keeps. `every` needs a build with V8's test features and `--allow-natives-syntax` |
| `cont-graphs.js -- <wasm-module-builder.js> <from> <count>` | d8, `--expose-gc --wasm-wasmfx`: continuations that wait, one behind the other through a `WeakMap`'s value |
| `cont-key.js -- <wasm-module-builder.js>` | The smallest of these |
| `moments.cjs workers\|paused\|exits\|loops\|deep` | Collections in Workers that end, in a frame where another thread's debugger waits, before and at the exit, in loops that do not turn, along 1,500 contexts |

They see the fault they are for: a build whose `MarkTransitiveClosureFurther` begins anew after the linear algorithm ends within the first 40 programs of `graphs.cjs`.
