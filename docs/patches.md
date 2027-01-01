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
| `1415` | `v8` | A `switch` over more than 65,520 consecutive small integers (a generated table of characters) ends the process when TurboFan compiles it: the engine takes no larger table. |
| `1430` | `v8` | One condition in a function with more than 512 values makes Maglev compile for half a minute. |
| `1470` | `v8` | Five WebAssembly memories whose buffers were made resizable (`toResizableBuffer`, Emscripten's `GROWABLE_ARRAYBUFFERS`) take the whole 4 GB, and the program ends out of memory. |
| `1471` | `v8` | WebAssembly whose loops are tail calls, some to functions with references, ends in a `RangeError` after some ten thousand rounds. |
| `1472` | `v8` | A program that makes WebAssembly memories, instances or modules again and again has no memory left after 4 GB of them in all, though nobody holds them and the event loop turns. |
| `1485` | `v8` | In a tab a program stops for ever after some 1,500 caught `RangeError`s: the engine loses a little stack for each of its stacks that ends, and a deep recursion ended some 21 each time. |
| `1500` | `v8` | WebAssembly from TurboFan traps on the part of a shared memory that another thread has just added; and since `1343` a module with such a memory that does not go the direct way was never optimized for that reason: a loop over its memory took 2.7 times as long. |
| `1550` | `v8` | A hot recursive function with many values in its frame (WebAssembly with 28 locals, JavaScript with 200) ends the program with SIGSEGV where a `RangeError` is due: the engine keeps the address of each slot across calls, and its frame is ten times what is counted. |
| `1551` | `v8` | WebAssembly that makes the same addresses or vectors before and after a call or reads the same places again, as unoptimised builds do, and recurses to the end of the stack ends the program with SIGSEGV: the engine keeps them in its frame, which is not counted. |
| `1570` | `v8` | WebAssembly that recurses ends in a `RangeError` after some 1,000 frames under Liftoff and 5,000 of direct code, where natively 17,900 go. |
| `1585` | `node` | V8's assertions in made code (`--debug-code`) could be built into no program here: `-Dv8_enable_debug_code=1` does. Nothing that ships has them. |
| `1586` | `v8` | One refusal of a module of made code by the engine (no memory at that moment) ends the process. The function is now asked for again in a module of its own, twice. |
| `1587` | `v8` | Maglev calls C++ (`Math`, `%`, its handlers) with a stack aligned to 4 bytes, where a C++ compiler takes 16 for granted. No function of today's program was seen to depend on it. |
| `1595` | `v8` | In a tab a program that lets 3,000 calls of WebAssembly wait at once ends after some 35 such rounds: V8 gives the stacks over 500 MB back each time, and the engine loses a little for each. |
| `1596` | `v8` | In a tab `node --stack-size=65500`, or a `Worker` with a `stackSizeMb` of 8 and more, ends after some 230 caught `RangeError`s, and WebAssembly with large frames (`1570`) after some 60: `1485` keeps too few stacks of the engine for so deep a recursion. |
| `1605` | `v8` | WebAssembly memories, instances and modules, and `Intl.Segmenter`'s iterators, that a program makes and drops in one turn of its event loop are never given back: 250 instances of 16 MB, one after another, and it has no memory left. |
| `1606` | `v8` | With a shared memory that another thread makes larger, beside one that is not shared: code that looks a second time at the size goes on with the old address of the other, where an interrupt moved it (found by reading, not seen). |
| `1620` | `v8` | A debugger that takes a breakpoint back, or closes, while a function that hit it at its return is still in that return ends the program (`Check failed: interpreted_frame->GetBytecodeArray() == debug_bytecode`). |
| `1621` | `v8` | `--prof-process` says every tick is the program's own (`Shared libraries 100 %`, `JavaScript 0 %`): samples are taken by an interrupt, whose pc is in C++. |
| `1635` | `v8` | With `1605`: a program that keeps large WebAssembly modules or memories finds one of them empty, or ends in a fatal error, where the size of a new one asked for a collection there and then. |
| `1636` | `v8` | With `1605`: a program that makes and keeps many instances of one large WebAssembly module takes minutes for what took a second, one whole collection for nearly each instance. |
| `1640` | `v8` | The code of each WebAssembly module is asked for behind the code of the module before it, so a program that makes and drops small modules makes its memory larger by 64 KB for each, whatever is free: up to 3.6 GB of which 1.7 GB is unused. |
| `1641` | `v8` | A page of V8's heap (256 KB, aligned) never goes where one was given back, unless the hole is 448 KB: a heap that shrinks and grows again beside other things takes new memory each time. |
| `1650` | `v8` | WebAssembly with a function of more than 3,000 blocks and conditions, in which a block with a result ends in code that is never reached, may end the program with a `CompileError` at its first call: a part of the function begins there. |
| `1651` | `v8` | WebAssembly built with exceptions (Emscripten's `-fwasm-exceptions`: DuckDB, ONNX Runtime) takes ten times as long to begin as without: each function that throws or catches is compiled by V8 and then by the engine, alone. |
| `1660` | `v8` | `--assert-types` ends a program that computes with a `BigInt` of 64 bits in optimized code (`Type assertion failed!`): V8's own check held that such types are not used with pointers of 32 bits, and `1240` uses them. |
| `1661` | `v8` | Tests alone: ten instructions of the back end on words of 64 bits that no graph of JavaScript holds were never run; `v8_cctest` asks them against C++ (`test-run-machops/RunWasm32Word64*`). |
| `1670` | `v8` | A call of WebAssembly that waits for a promise where the host had refused V8 another of its stacks leaves all other code with that one stack (1,000 frames of Liftoff for 31,000) until it goes on, and for good if it never does. The host as it is refuses only where nothing can wait. |
| `1671` | `v8` | Each call between functions of WebAssembly compiled by TurboFan or Liftoff reads the isolate's limit from memory: calls through a table take 4 % more time than before `1570`; with it 6 % less than before. |
| `1680` | `v8` | A program that makes `vm` contexts and lets its event loop turn ends out of memory at some 18,000 of them: a collection with callers on the stack keeps all of the C++ heap, and no other kind came. Such a one now marks last what it keeps for its callers alone and counts it; where that is 8 MB and a quarter of the heap, or of the room left, or where the program asked with `gc()`, a task collects once more without callers. What a `WeakMap` holds for a key that is found that late is kept too, also for one that a waiting continuation holds. |
| `1695` | `v8` | A regular expression of some 7,000 groups in groups with a letter behind them ends the program when it is made below a thousand calls, and one of 12,800 anywhere. |
| `1696` | `v8` | A literal in a literal, thousands deep, is made and copied by C++ that took all of one stack of the engine: 146 KB were left of 984, and none in a build with V8's checks. |
| `1697` | `v8` | A line of thousands of modules that say `export *` of each other, or that wait for one that throws, ends the program when a name is looked for or the error is passed on. |
| `1698` | `v8` | A function in which more than some 10,000 values each are one of two before them ends the program when Maglev compiles it. |
| `1705` | `v8` | `1680` weighs what it kept in V8's heap alone, and asks for nothing under 8 MB. Contexts that are dropped with a buffer each, beside 600 MB that live, end by `RangeError: Array buffer allocation failed`; in a heap of 12 or 14 MB (`resourceLimits` of a Worker) contexts end out of memory. The bytes of buffers are counted now, and an eighth of the limit is enough where that is less. |
| `1710` | `v8` | A constructor comes to the end of the stack just after its receiver was made, and the making ran a collection: the error is thrown in a context that has moved, and the program ends (SIGSEGV; in release builds too, without a flag). The stub takes the context from its frame, as on every other processor. |
| `1711` | `v8` | A constructor of a derived class gets fewer arguments than it names, and there is no room for the missing ones: the frame of the error has the wrong place to return to, so who walks the stack takes the constructor's frame for one of JavaScript and a context for a function (SIGSEGV where the caller is Sparkplug's). The error is the constructor frame's own now, as on other processors. |
| `1715` | `v8` | Nothing that a program can show. The entry of the interpreter hands the first bytecode's handler the context, and after the stack guard, which may run a collection, that was where it had been before. No handler reads it: each takes the context from the register file. It is loaded again now, as after the interrupt of the budget just above. |
| `1720` | `v8` | A thread that only computes calls WebAssembly through a table while another thread puts better code of that function there, in memory the program has just been given: where the engine compares each load with the memory's size, the call ends the program (`memory access out of bounds`). The table names the function's slot of the jump table now, which is as old as the module and holds the same number; a call costs what it did. |
| `1721` | `v8` | A WebAssembly memory is made resizable where little is left, in the program or in the tab: it asked for 128 MB or more ahead, went without when no quarter of that was there, and could then never grow (`Unable to grow instance memory`). It asks for half as much, as often as needed. |
| `1722` | `v8` | A regular expression of some 1,500 groups that a loop empties: its code was written to the end, 3 GB, and then thrown away as too large to run; beside other programs that ended the program (SIGABRT). The writing stops at the size that is still run, 8 MB, and the bytecode answers. Bytecode past what one array holds is a `SyntaxError` (`Regular expression too large`), not the end of the program. |
| `1750` | `v8` | An add-on hands V8 to another thread in the middle of a call (`v8::Unlocker`, `isolated-vm`), and both threads run loops that are optimised and leave the optimised code again: V8 takes the other thread's loop for the innermost one, so the stack fills and a call of no depth ends in `RangeError`. |
| `1751` | `v8` | A WebAssembly module of many MB starts slowly on every computer, since one thread writes the code of all its functions: 1.5 to 3.3 seconds for ONNX Runtime and DuckDB. All threads of V8's pool write now, each some functions that lie together, the largest first, and one puts them together in their order. What they write lies in blocks of their own: `malloc` has one lock for all threads. |
| `1752` | `v8` | A function that takes apart 900 arrays keeps Maglev busy for 5 to 20 seconds and takes 1.6 GB; of functions with 1,500, several at once end the program (`Fatal process out of memory: Zone`). `1430` bounds two of the maps that are copied at each condition: the properties that were loaded count and are bounded too now, the bounds are narrower once a function has copied eight times as much, and one whose graph is over 512 MB stays with Sparkplug. |
| `1753` | `v8` | A Worker of Node.js that is given a heap of 1 or 2 MB (`maxOldGenerationSizeMb`) ends with `ERR_WORKER_OUT_OF_MEMORY` before its first line, where it runs on other computers: V8's smallest heap is four pages there, which hold the start of a Worker, and here it is 1 MB, which does not. It is 3 MB now. |
| `1754` | `v8` | WebAssembly that is not optimised yet asks twice in each call whether the engine's stack has room, and at each turn of a loop. Liftoff asks before the frame is made, as `1570` has it, and once more only where the function is over 2 KB. |
| `1780` | `node` | `fs.readlink` asks the host twice: libuv's `pathconf` looks the file up before its text is read. Tools that resolve paths read tens of thousands (`tests/files/readlink-calls.sh`). |
| `1800` | `v8` | A function whose graph passes the 512 MB of `1752` in the middle of a function it takes in: where that one's ways out had not all been seen, the program ended (`Check failed: merge_state.predecessors_so_far() == ...`). The graph ends there now and the caller hears of it. Seen on a build with a smaller bound, and with V8's checks in `tests/parts/maglev/many-destructured.js`. |
| `1810` | `v8` | A thread that recursed very deep keeps the engine's stacks of that recursion until it ends, some 100 MB for a Worker with 60 MB of stack. After a collection of the whole heap those that no recursion reached since the one before go, all but 16, and the host is told to keep no more and to give their memory back (`context_rest`; a host that has no such call keeps them as before). If they are wanted again, four times as many collections pass before it happens once more. |
| `1811` | `v8` | A call through a table, of a WebAssembly module of 4 KB and more, takes three times as long since `1720`: what the table names is a slot with the number of the code and no longer its header, which said that the function can be called directly. Whether it can is asked of the table of such functions now (a hundred million calls: 1.6 seconds, 0.52 now). |
| `1812` | `v8` | Programs of languages with a garbage collector (Kotlin, Dart, Java by J2CL) start ten times slower than elsewhere: nearly every function of theirs has references, and those went through V8's compilers, one module of the engine each. Direct code (`1080`, `1651`) takes references as parameters and results now, makes and reads structs and arrays, casts, calls through references and calls the strings of JavaScript, so nearly all functions of such a module go to the engine at once. |
| `1840` | `v8` | On a computer with an ARM processor, under Node.js 24, a hot function with many values or a large frame that recurses without end ends the process with SIGSEGV for a `RangeError`: a load or a store takes a register or a number beside the base there and not both, so V8 13.6 keeps a sum of 8 bytes for each offset of each address, over calls too (a function of 200 locals: 5,120 bytes, charged 959, and 304 on x64). Those sums are charged, 8 bytes more or less for each place that is read or written twice; an `i32` is charged as any other local (Liftoff takes 8 bytes for it on ARM, 4 on x64), and each frame 48 bytes more. What an engine takes is measured with `tests/stack/frames/`. |
| `1841` | `node` | An add-on in C++ made with the compiler kit 0.4 (`better-sqlite3`, `zeromq`) ends the program as it is loaded: the C++ library of that kit asks the C library for two functions, by which a static object of a function and `std::call_once` are made once, and the kit this program is made with has none. |
| `1842` | `v8` | On Windows and macOS a program that needs memory loses seconds to minutes: the engine there sets the access of the whole memory anew at each `memory.grow`, and the C library asks for 64 KB at a time (512 MB: 19 seconds on a Windows laptop, 0.2 in steps of 16 MB). The program takes an eighth of what it has at a time, from 1 MB to 32 MB, and exactly what is wanted where that is refused, and hands it out from there. `scripts/ship.mjs` puts a call of its two functions in the place of each `memory.size` and `memory.grow`, those of the C library too; a program that did not go through it grows as before. |
