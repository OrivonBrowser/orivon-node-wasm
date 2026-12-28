# The patches

Applied to Node's source in the order of their numbers, by `scripts/sources.sh`. `patches/node/` changes Node and its libraries, `patches/v8/` its V8. Each line says what breaks without the patch. A folder's name is by where the patch was put, not only by what it touches (`0781` changes Node's platform).

V8's WebAssembly target (`0001`) comes from [v8-wasm](https://github.com/BrowserPorts/v8-wasm) and is AGPL-3.0-or-later, as is all of `patches/v8/`. What V8 15.6 changed for it is listed in [patches/v8/OPERATIONS.md](../patches/v8/OPERATIONS.md).

| Patch | Folder | What breaks without it |
|---|---|---|
| `0001` | `v8` | V8 has no WebAssembly target: nothing compiles for this processor. |
| `0002` | `node` | Node's `configure` and build files do not know `wasm32`. |
| `0003` | `v8` | V8's build tools and Abseil do not compile: they ask for system calls, stack addresses and `dlsym` that are not there. |
| `0100` | `v8` | V8 does not run on this C library, and cannot hand the code it makes to the host; it has no `--jitless` fallback on a host without that. |
| `0150` | `v8` | The port's compilers stop at the operations V8 15.6 added or changed. |
| `0151` | `v8` | A function resumed after a deoptimisation reads wrong floating point numbers. |
| `0152` | `v8` | Cases the port left unhandled give wrong results or a trap: a large WebAssembly frame that writes below the stack, a call of JSPI that ends the program. |
| `0153` | `v8` | Clang's tail calls that pass a struct by value read a frame already given back: Maglev stops on garbage. |
| `0154` | `v8` | A loop that is optimised and deoptimised again and again fills the engine's stack and ends in `RangeError`. |
| `0155` | `v8` | V8's test lists skip Liftoff and Sparkplug tests on this processor and run 64-bit ones. |
| `0200` | `node` | OpenSSL, ICU, llhttp, SQLite and the other libraries do not compile or link. |
| `0201` | `node` | OpenSSL waits for an old Linux through `shmat`, and the program doubles in size with a check before every load and store. |
| `0202` | `node` | ICU maps its data as shared: a line on the console at every start. |
| `0240` | `node` | OpenSSL names a folder of the building computer inside the program. |
| `0250` | `node` | zlib runs without vectors: decompression is about half as fast. |
| `0251` | `node` | OpenSSL runs without vectors and 64-bit steps: AES, ChaCha20 and P-256 are 1.5 to 5 times slower. |
| `0252` | `node` | simdutf has no kernel: checking and converting text is up to 3 times slower. |
| `0253` | `node` | ECDSA and ECDH on P-224, P-256, P-384 and P-521 branch on the digits of the private scalar: clang makes a branch of the mask that reads their point tables. |
| `0254` | `node` | AES of one block and the AES key schedule read tables at places the key and the data decide: CBC encryption, CFB, OFB, ECB, CCM, OCB, CMAC, GCM-SIV, key wrapping, and the hash key and tag of GCM. |
| `0300` | `node` | libuv cannot start processes (there is no `fork`), has no `dlopen` stubs, and gets file times past 2038 and `process.execPath` through a link wrong. |
| `0301` | `node` | Node's own sources do not compile; SIGTERM and SIGHUP loop until the stack is full. |
| `0302` | `node` | The CPU profiler and `--cpu-prof` record nothing: no signal stops a thread here. |
| `0400` | `v8` | The targets for V8's `cctest`, `unittests` and inspector tests do not exist. |
| `0401` | `v8` | A build cannot count which builtins and compiler instructions were run. |
| `0402` | `v8` | libuv's test program cannot be built. |
| `0410` | `v8` | V8's test programs do not compile (death tests need `vfork`). |
| `0411` | `v8` | V8's unit tests that use googlemock do not compile. |
| `0500` | `v8` | A Liftoff caller resumed after a deoptimised callee loses its two floating point results. |
| `0501` | `v8` | A caught exception leaves objects of the deoptimiser behind, and a later frame gets another object. |
| `0502` | `v8` | Deeply nested input (parser, `JSON`, regular expressions) ends the process instead of throwing. |
| `0550` | `v8` | Stack is charged at many times its cost: nested calls end at about 540. |
| `0551` | `v8` | WebAssembly's wide arithmetic (`i64.add128`) stops the compiler. |
| `0552` | `v8` | `%CompileBaseline` does nothing, as Sparkplug is off by default. |
| `0553` | `v8` | A very large generated function makes the engine run out of memory and ends the tab. |
| `0650` | `v8` | `WebAssembly.promising` and `Suspending` are not there. |
| `0651` | `v8` | `--experimental-wasm-wasmfx` traps: continuations have no stack of their own. |
| `0700` | `node` | `fs.rmSync` says `ENOTEMPTY` where the reason was `EACCES`. |
| `0702` | `node` | `fs.glob` and recursive `readdir` start a thread for nearly every folder, and take several times as long. |
| `0720` | `v8` | A `--max-old-space-size` of 4,000 MB or more hangs Node at its start, in silence. |
| `0780` | `v8` | A line about executable memory is written on every terminal. |
| `0781` | `v8` | Every process starts all of V8's worker threads at once: slower starts and hundreds of MB more. |
| `0782` | `node` | Node's crash-on-purpose hook (`causeSegfault`) does not crash, since address 0 is ordinary memory. |
| `0783` | `v8` | A collection during a fast API call reads old stack slots: crashes when printing large objects. |
| `0800` | `v8` | CPU profiles have no idle time, and `--prof` in a Worker records no ticks. |
| `0801` | `v8` | A Worker with a heap limit over 3.5 GB cannot start. |
| `0802` | `v8` | A Worker's `resourceLimits.stackSizeMb` does nothing. |
| `0803` | `v8` | The inspector gives no async stack traces. |
| `0820` | `node` | `--build-sea` and single executables do not work. |
| `0821` | `node` | A library that cannot load gives no message as Linux would (`file too short`, `wrong ELF class`). |
| `0822` | `v8` | `--jitless` asked for by hand still offers `WebAssembly`. |
| `0840` | `node` | `err.errno` and `os.constants.errno` carry WASI's numbers, not Linux's. |
| `0860` | `v8` | `--wasm-code-coverage` is refused on this processor. |
| `0861` | `v8` | A regular expression is compiled before its first use, which costs more than it saves. |
| `0862` | `v8` | V8 tests that this processor passes are skipped. |
| `0865` | `v8` | Two tests that pass here since calls go on on a fresh stack (deep recursion, growable stacks) are skipped. |
| `0866` | `v8` | Two Turbolev tests that pass here without a compiler too are skipped. |
| `0867` | `v8` | A test of a large array, which fits the memory there is, is skipped. |
| `0880` | `v8` | `--verify-heap` and `--perf-prof` stop on this processor. |
| `0881` | `v8` | A Maglev function that converts a string with unary `+` keeps wrong values in registers: a number becomes 0 or another's. |
| `0882` | `v8` | A collection while a code object is made can crash on a code object that holds no code yet. |
| `0883` | `v8` | V8's tests of the count of deoptimisation checks are left out on this processor. |
| `0884` | `v8` | `--deopt-every-n-times` does nothing on this processor. |
| `0900` | `v8` | V8 has no tests of this processor's assembler, disassembler and macro assembler. |
| `0901` | `v8` | V8's lists leave out WebAssembly and profiler tests on this processor. |
| `0902` | `v8` | A breakpoint set in a running WebAssembly function takes effect only at the next call. |
| `0903` | `v8` | After a terminated `Array.join`, the next one finds a cycle that is not there. |
| `0904` | `v8` | Sparkplug code that the debugger discards goes on running: a step is missed. |
| `0905` | `v8` | Calls with more registers than the program's function types take (V8's tests of the code generator) do not work. |
| `0906` | `v8` | V8 takes the clock for a coarse one. |
| `0907` | `v8` | A NaN loses its sign and payload when it is made quiet. |
| `0908` | `v8` | V8's Maglev assembler tests crash: they make code with no labels. |
| `0909` | `v8` | CPU profiles leave out native functions, and count no samples for JavaScript that a callback of Node runs. |
| `0910` | `v8` | Wrong results: a SIMD value moved on the stack onto a place that overlaps it loses half. |
| `0940` | `v8` | Plain recursion ends at about 2,500 calls, against 12,500 on Linux. |
| `0941` | `v8` | Deeply nested source, `JSON` and regular expressions are refused far sooner than on Linux, and some end the process. |
| `0960` | `v8` | The program carries a second copy of the builtins' code, 5.7 MB that nothing reads. |
| `0961` | `node` | Node's JavaScript and code cache lie unpacked in the program, 11 MB more. |
| `0962` | `node` | Each process reads all of ICU's data, 33 MB, into its memory. |
| `0980` | `v8` | Each collection and each `throw` asks the host for the process id: exceptions are about 3 times slower. |
| `0981` | `v8` | A call takes two steps to find its target: a bare call is about 1.4 times slower. |
| `0982` | `v8` | Maglev gives each function a module of its own: thousands of modules, each half a millisecond of the main thread. |
| `0983` | `v8` | The young generation is 1 MB and several threads collect it: programs that make much garbage are up to 1.6 times slower. |
| `1000` | `node` | libuv hands out the C library's error numbers, so `npm` does not start (`Unknown system error -44`). |
| `1001` | `v8` | A WebAssembly function of some 40 KB (any tool written in Rust) ends the process: the engine's optimizer runs out of memory. |
| `1002` | `v8` | A WebAssembly function of more than 128 KB takes the engine 160 MB and seconds to optimize; several at once use up the memory. |
| `1003` | `v8` | A WebAssembly memory that says it may grow takes up to 1 GB at once, of the 4 GB a program has. |
| `1020` | `v8` | Wrong results: after a call that returns one vector, values the caller held across it are overwritten. |
| `1022` | `v8` | `--deopt-every-n-times` passes over nearly every check of Maglev, so that a run under it tests nothing. |
| `1024` | `v8` | Freed memory is read, once in very many calls: a function is entered as its budget ends and an interrupt waits, and a collection between the two moves its context. |
| `1025` | `v8` | With WebAssembly's continuations: one that ends takes the stack of another, or ends the program, after a collection while it was made. |
| `1026` | `v8` | A build with debug checks ends where optimized code divides BigInts of 64 bits. |
| `1041` | `v8` | V8 does not know what the engine holds for made code, so a program that makes and drops code fills the memory before a collection seems worth it. |
| `1042` | `node` | Idle threads never end, and each V8 thread takes 8 MB of the program's memory for its stack: every process is larger. |
| `1060` | `node` | A native add-on built for this system does not load: `process.dlopen` fails. |
| `1061` | `node` | Three tests of `node:ffi` fail, as they take the processor for one of 64 bits. |
| `1062` | `node` | A native add-on that brings node-addon-api older than version 7 does not compile. |
| `1063` | `node` | A native add-on that starts a program by `vfork` does not compile. |
| `1064` | `v8` | An isolate with a stack limit of its own (`isolated-vm`) ends the process on the main thread. |
| `1080` | `v8` | WebAssembly inside Node (esbuild, lightningcss, rolldown, PGlite, sql.js) is compiled as for a processor and then again by the engine: 4 to 8 times slower, and the largest programs run out of stack. |
| `1100` | `node` | The end of a program waits for a thread that was started and has not begun: 50 to 70 ms where a compiler was wanted near the end. |
| `1101` | `node` | Each start asks the kernel's thread some 120 times who the user is and where ICU's data lies. |
| `1103` | `node` | `process.exit()` waits for a compiler at work, up to 270 ms after the first one starts. |
| `1104` | `node` | Each function of Node's own modules is parsed and compiled when it is first called, but for those a start needs: the first `fetch()` takes a quarter longer. |
| `1105` | `v8` | The first heap that ends in a program starts two threads to give its pages back: a child ends 50 ms later, and the second `Worker` starts later. |
| `1120` | `v8` | A call from made code to made code takes its callee, its counts and its frame out of globals: about a third slower. |
| `1121` | `v8` | A call whose target is known goes through the table of all code: about a third slower. |
| `1122` | `v8` | V8 does not compile in clusters (`NW_CLUSTER=1`): two files of a cluster both name `kVoid`. |
| `1140` | `v8` | A large function of JavaScript or a large regexp is never compiled: it stays in the interpreter. |
| `1141` | `v8` | A regexp of 400 `(?:x?)` takes seconds to compile. |
| `1142` | `v8` | Compiling a function with thousands of conditions takes gigabytes and ends the program. |
| `1160` | `node` | `process.version` has a tag, which no range such as `>=22` takes: Node-RED, Verdaccio, The Lounge and Wiki.js do not start. |
| `1161` | `v8` | A program with more than 3 GiB ends as V8 gives pages back. |
| `1163` | `v8` | Memories that threads share take 1 GiB each ahead of their use, and three tools in one program leave no room for the heap. |
| `1180` | `v8` | `structuredClone` or `postMessage` of Maps and Sets nested thousands deep ends the process, once the engine has optimised the serializer. |
| `1181` | `v8` | Each `Worker` that recursed deep leaves some 120 KB behind when it ends. |
| `1182` | `v8` | A `Worker` with `stackSizeMb` over 8 ends the process where a call goes deeper than 8 MB. |
| `1183` | `v8` | A build with debug checks does not start. |
| `1184` | `v8` | A build with debug checks ends in Maglev where it asserts that a float is a small integer. |
| `1185` | `v8` | A build with debug checks ends now and then where an isolate goes away while Maglev compiles for it: its job asks again after it was told to stop. |
| `1200` | `node` | A program that asks for a text, a key, a dictionary, a URL or a path of a length there is no room for is ended, or writes over the memory at address 0, where an error is due. |
| `1201` | `node` | A `timeout` of `vm` ends the script later by the time a thread takes to start: 10 ms take up to 460. |
| `1202` | `node` | `--max-old-space-size-percentage` takes its part of 4 GB, of which a heap has 3.5 at most: 88% and 100% are the same. Two tests that pass here leave themselves out. |
| `1203` | `v8` | A heap of 100% has under nine tenths of the memory, 3,680 of 4,096 MB, and `test-max-old-space-size-percentage` fails. |
| `1240` | `v8` | Arithmetic on 64-bit `BigInt`s (`BigInt.asUintN(64, ...)`, `BigInt64Array`, `DataView`) allocates and calls for each step, about 15 times slower. |
| `1241` | `v8` | Many hot functions with loops run as a loop around a `br_table`, up to several times slower: a merged block makes a jump back that WebAssembly's blocks cannot say. |
| `1242` | `v8` | `a.map(x => x + 1).filter(...)` is not inlined after its first deoptimization: `map` gives an array of doubles, since a Smi has 31 bits. |
| `1243` | `v8` | `BigInt`s that fit 64 bits are taken for ones of any size where no `asUintN` says so: counters and sums, 2 to 10 times slower. |
| `1244` | `v8` | The host rewrites every module of made code, for a `memory.fill` in the deoptimization exits. |
| `1245` | `v8` | Each optimized function holds two or three times 200 bytes of `nop`, which the engine reads: compiled functions are 15% larger. |
| `1246` | `v8` | Sums of numbers beyond 32 bits, of which hashes written with two halves of 64 bits (`@noble/hashes`) are full, go by way of doubles: a quarter slower. |
| `1247` | `v8` | V8's own tests of jump threading (`cctest test-jump-threading/FwLoop4b`, `RewireRet2`) fail: `1241` takes the merging of blocks out of the pass, where the pipeline alone has to leave it. |
| `1250` | `node` | `Buffer` comparisons and searches, and every library that compares memory, take 5 times as long: the C library goes byte by byte. |
| `1260` | `v8` | A regexp of thousands of nested groups or lookarounds, or a chain of thousands of `yield`, ends the process where the engine's stack has less than 134 KB to spare (seen now and then with the usual stack too). |
| `1261` | `v8` | Embedders alone: an isolate made at the address of one that is gone, in the same thread, ends the process (`Check failed: static_cast<int64_t>(total_before) >= -delta`), or is never told of the engine's memory for its code. |
| `1262` | `v8` | A function with more than two million registers ends the process where a RangeError is due: its frame is larger than all the memory below the stack. |
| `1263` | `v8` | `node --stack-size=65500`, or any size over 8 MB, ends at once with `Maximum call stack size exceeded`. |
| `1264` | `v8` | WebAssembly with a function of nearly 50,000 locals ends the process (`the host refused generated code`). |
| `1265` | `v8` | WebAssembly with a function of many thousand locals and over 3,000 blocks, as unoptimised builds have, is out of stack three times as soon; from 30,000 locals on at its first call. |
| `1280` | `v8` | A build that counts (`NW_COUNT=1`) spoils a register, and its builtins are no valid WebAssembly. |
| `1281` | `v8` | A function of some megabytes that calls and never branches ends the process: the engine's optimizer runs out of memory. |
| `1282` | `v8` | `--trace-turbo` ends the process when it prints a WebAssembly wrapper, whose code is not registered yet. |
| `1300` | `node` | While one thread starts a program with a working folder of its own, a file that another thread opens or lists by a relative name lands in that program's folder. |
| `1325` | `v8` | With `--jitless --wasm-jitless` alone, V8's interpreter of WebAssembly: functions that call themselves without end through a table or a reference end the process with SIGSEGV for a `RangeError`, once the engine has compiled the interpreter well. |
| `1330` | `v8` | With an index or a length from 4 GB on, a `DataView` or typed array on a detached buffer, and `transfer` of one, throw a `RangeError` for a `TypeError`, and `valueOf` of the next argument is not called. |
| `1340` | `v8` | WebAssembly with more than 500,000 functions, with thousands of functions of 49,000 locals, or with a function of 7 MB ends the process; one of 5 MB is out of stack at its first call. |
| `1341` | `v8` | WebAssembly with frames of hundreds of KB, or with a thousand parameters and results between two instances, ends the process where the stack is nearly full, and a `Worker` may write below its stack. |
| `1342` | `v8` | WebAssembly with 65,520 targets under 30,000 blocks, or with many thousand operands alive, takes seconds to begin, and four times as long with twice as much. |
| `1343` | `v8` | WebAssembly traps with `memory access out of bounds` on what another thread has just added to a shared memory. |
| `1344` | `v8` | With `--wasm-growable-stacks` alone: a frame larger than all below the stack is taken to fit. |
| `1360` | `node` | Each module a program loads waits for the kernel's thread to open its file, and again to close it: a third of what a server waits for as it starts. |
| `1361` | `node` | A program that ran here before parses every module again, and every function of it that it calls. The kept code is left alone while an inspector or a coverage run counts what runs, and is not written again where the file has it. |
| `1362` | `node` | ICU looks for loose files beside its data for each language it is asked for: a thousand calls to the kernel in a program that lists languages. |
| `1380` | `v8` | A build with checks alone: it does not start with a `--stack-size` over what the main thread has. |
| `1381` | `v8` | Text nested some thousand deep (arrays, objects, blocks, the groups of a regexp) that a Worker compiles ends the process: the parser goes on on fresh stacks of the engine for the 4 MB a Worker has, what walks its tree after it does not. |
| `1382` | `v8` | With a `--stack-size` over what the main thread has, C++ says that the stack is full 200 KB before it is; a build with checks ends there. |
| `1383` | `v8` | A frame of WebAssembly is taken for no such frame where a page of code of JavaScript, given back by a collection, lay before: traces lack it, and a collection does not see what it holds. |
