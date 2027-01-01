# Random programs, with and without the compilers

The same program is run twice, by two sides that must agree, and what it printed is compared. A side is our `d8` or this computer's own, with flags that choose the compiler (`SIDES` in `run.mjs`).

| File | What it is |
|---|---|
| `run.mjs` | Runs the seeds from..from+count with side `--a` and each side of `--b`; one line for each difference |
| `programs.js` | What `d8` runs: many programs in one start, a realm for each, a hash of what each printed |
| `make-js.mjs`, `make-jslong.mjs` | JavaScript; the long ones are for the engine's own limits of what is hot, the short ones for `--jit-fuzzing` |
| `make-jscalls.mjs` | JavaScript that does little but call: every kind of function and of call, exceptions and deopts through a chain of calls, stack traces |
| `make-jsinterrupt.mjs` | The same with interrupts asked for at any statement, which are answered at a function's entry, in a loop or in a builtin |
| `make-jswords.mjs` | BigInts of 64 bits and what just does not fit them, sums of numbers near 2 ** 31 and 2 ** 53, in functions that get hot on small ones and then meet the others |
| `make-regexp.mjs`, `make-wasm.mjs` | Regular expressions with their subjects; WebAssembly modules, written with `wasm-asm.js` |
| `make-wasmexn.mjs` | Functions full of exceptions, in the finished form and the older, with exnrefs in locals, blocks, loops and branch tables, and collections (`../parts/wasm/exn.mjs`). Sides `direct` and `directcut`: the second sends nearly every function to the engine in parts |
| `make-wasmlink.mjs` | Two modules, one of them made twice, that share a table, memories, globals and a tag, call each other in every way and change what the others hold. Compare it with the side `directfirst`: TurboFan leaves some calls without their place, natively too, and a trace then names another |
| `make-mutated.mjs`, `mutated.sh` | V8's own `js_fuzzer`, over V8's tests |
| `make-jsrare.mjs`, `make-jsshallow.mjs`, `rare-js.mjs` | What a compiler meets seldom: deep recursion through builtins, exceptions that cross them, async functions, proxies, weak references, private members, buffers that change size, labels, `eval` |
| `make-wasm64.mjs`, `-wasmshared`, `-wasmjspi`, `-wasmfx`, `-wasmplain` | `make-wasm.mjs` with 64-bit or shared memories, promises, continuations, and numbers alone (for the side `direct`; `-wasmhost` with imports that collect, grow and call again) |
| `make-worker.mjs` | Workers that compile one text at once; side a is `ignition`, since `--jitless` hides WebAssembly |
| `make-nodevm.mjs`, `nodevm.py`, `node-programs.cjs` | `node:vm` in node |
| `collections.sh` | How many collections a side makes |
| `reduce.mjs` | Cuts a program for as long as two commands still print other hashes |

```bash
export NW_D8=<a command that runs our d8 on this computer's files> NW_NATIVE_D8=$NW_ROOT/native/out/Release/d8
node24 run.mjs --maker js --from 0 --count 1000 --b sparkplug,maglev,turbofan,tiers
node24 run.mjs --maker js --a native:jitless --b jitless
node24 run.mjs --maker wasm --a liftoff --b wasmturbo,native:liftoff
node24 run.mjs --maker regexp --a regexpint --b regexpjit,regexpbig
node24 run.mjs --show 155 > p.js; node24 reduce.mjs p.js small.js "$(node24 run.mjs --command jitless)" "$(node24 run.mjs --command maglev)"
```

`NW_D8_GC` is a command that runs a d8 with V8's test features; the sides `-gc`, `-gcall` and `-verify` need it, and `collections.sh` shows whether it collects.

A Worker whose program meets the end of its stack between an async function, or a `new Promise` whose function throws, and its `.catch` ends by a rejection that nobody handles, and `make-worker.mjs` then prints another hash with no `STACK`: it is known by `RangeError: Maximum call stack size exceeded` in its messages. It depends on the depth alone, natively too: run the seed on the native d8 with a few `--stack-size`s before it counts.

A difference is a fault of a side unless the language leaves the answer open; then the maker has to stop asking for it. `MEMORY` and `TIMEOUT` of side a, the end of the stack on either side, and a program that ends the process on both sides compare nothing and are counted apart. A program whose text is none, for a name that the prelude has already, is counted as one that did not begin: nothing was compared then.

A `TIMEOUT` of a side `deopt*` in a program that recurses without end is mostly V8's own: each deopt under `--deopt-every-n-times` makes a full collection, which reads the whole stack. Run the seed on the native d8 with `--no-sparkplug --stack-size=2000` before it counts.
