# How it works

Node.js, its V8, libuv and the libraries are compiled to one WebAssembly file with the Orivon WASIX C library. Orivon's WASIX host, part of [orivon-shim](https://github.com/OrivonBrowser/orivon-shim), runs it: it gives the program threads, sockets,
files, signals and processes, and the calls that let a running program add code to itself. Paths below that start `deps/` or `src/` are in Node's tree after the patches are applied; the patch in parentheses holds what is said.

## Code made while the program runs

WebAssembly cannot write into memory and jump there. A compiler instead writes the bytes of a whole WebAssembly module and asks the host to compile it. `deps/v8/src/codegen/wasm/code-host-wasm.{h,cc}` (patch `0100`) is the one place in V8 that knows
those calls: `code_install` compiles a module and `code_keep` keeps a module's exports for later modules to import ([INTERFACES.md](../INTERFACES.md), N1). The builtins, the interpreter, Sparkplug, Maglev, TurboFan, Liftoff and the regular
expression compiler all emit WebAssembly; the port is `0001`, moved to this V8 by `0150`.

### What a made function looks like

- **One signature.** A builtin takes V8's registers as 14 parameters, the stack pointer among them, and returns one word (`builtin-abi-wasm.h`, `0001`). A second word and floating point results travel in WebAssembly globals. A JavaScript function
  takes 8 parameters.
- **V8's frames are in linear memory**, laid out as on other processors, so the stack walker reads them. The engine keeps frames of its own for the same calls, which no program can read.
- **Jumps.** Where control flow cannot be said with WebAssembly's blocks, a function is a loop around a `br_table` over numbered segments (`assembler-wasm.cc`, `0001`). Code that goes on in the middle of a function is entered again with a
  segment number: there is no return address to jump to. Going by number costs a loop several times its speed, so V8 merges no two blocks here where that would make a jump back (`1241`).
- **Words of 64 bits.** A pointer and a small integer have 32 bits, but made code computes with WebAssembly's `i64` where a `BigInt` fits 64 bits (`1240`, `1243`) and where a sum of integers passes 32 (`1246`). Such a word
  allocated to a general register lies in a local of its own type; V8's deoptimizer finds it in a slot of the frame.
- **Addresses of code.** A call takes a word. If it lies below the program's heap it is an index into the program's own function table; else it points at a header in memory that names a made function (`call-entry-wasm.S`, `0001`).

### Tables

A made function sits in two tables at one number: an untyped one, the only kind a C++ compiler can declare, and a typed one that made code calls through without a type check. The typed ones come from a module given to `code_keep`
(`code-host-wasm.h`, `0100`). Each thread is an instance with tables of its own, and a new entry holds an installer, so a thread compiles what another made when it first calls it.

A host without these calls takes no code: V8 then turns `--jitless` on by itself (`0100`). orivon-shim has them from 0.15.0 on; 0.16.3 is what this program is proven with.

### Deoptimisation

When an assumption of optimised code fails, V8 rebuilds the frames the unoptimised code would have had and goes on in them. Here the builtin that does it (`DeoptimizationEntry`, `builtins-wasm.cc`, `0001`) runs those frames in a loop, on the engine's
stack, since it cannot jump into the middle of a call chain. Code entered from that loop, optimised again and left again lands in the same loop, so a function that changes its code often does not eat the stack (`0154`, `tests/compilers/osr-deopt.js`).
A function resumed after a call gets its floating point results from globals (`0151`, `0500`), and whoever catches an exception forgets the objects the deoptimiser had built for the frames below (`0501`).

### Stack depth

WebAssembly's own stack overflow cannot be caught, and it ends the thread. So V8 counts it: every made frame and every builtin adds a charge to a global and takes it away as it returns, and the usual `RangeError` is thrown at the limit
(`builtin-abi-wasm.h`: 944 KB, of which 128 KB are kept back). The charges are fitted to what the engine was measured to take (`0550`). The engine also keeps each value that a function computes twice, over calls: the slots of a frame share the sums that make their addresses (`1550`), and what is kept of other values is counted (`1551`), the sums for an address that only ARM processors need among them (`1840`): code does not know which processor it runs on, so the charge is what the larger frame takes. C++ that recurses over the program's input (the parser, `JSON`, regular expressions) has a limit that follows the
same count (`0502`). A call of JavaScript that finds 384 KB in use goes on, on another stack of the engine, and its result or exception comes back (`0940`); where the C++ recursion goes round (parser, visitors of the tree, `JSON`, regular expressions, the serializer) it asks for a fresh stack too
(`deps/v8/src/codegen/wasm/fresh-stack-wasm.h`, `0941`).

A function too large for the engine to optimise would end the tab, so it goes to the engine in parts that call each other (`1140`). One that cannot be cut small enough stays in the tier below (`0553`).

WebAssembly that a program itself loads goes to the engine nearly as it came: the functions of a module of 4 KB and more that compute with numbers and vectors alone are copied into one engine module, with V8's checks, traps and count of the stack written in (`1080`), and with their exceptions (`1651`). What works with references
or continuations is compiled by V8 as on any processor, in parts where it is large (`1001`), and not optimised above 128 KB (`1002`).

### Garbage collection without a scan of locals

A collector must find every pointer. It cannot look into the engine's frames or a function's WebAssembly locals. V8 does not need to: it already puts what is live across a call into its own frame, which here is in linear memory and is walked as usual
(`0001`; the stack slots of fast API calls are cleared so that a collection reads no rubbish there, `0783`). The C++ heap (`cppgc`) is different: it scans the stack of a C++ program, whose pointers may be in locals only. A collection that begins with
callers on the stack therefore frees nothing from it, and one that begins from a task of its own does ([limits.md](limits.md)). The first kind marks last what it keeps for its callers alone, and where that is much, asks for one of the second kind
(`1680`); `--trace-gc-verbose` says how much it was.

### Promises that WebAssembly waits for

`WebAssembly.promising` and `Suspending` inside this V8 (`0650`): V8 keeps the frames of a waiting stack in memory as everywhere, and each such stack has a stack of the engine of the host's (`context_*`), and the two move together. A stack takes its
whole size of the 4 GB, so there is room for about 14,500 calls waiting at once. `--experimental-wasm-wasmfx` runs on the same stacks (`0651`): `resume` returns, and the code after the call goes to the handler.
[stacks.md](stacks.md) has the design, its cost and the ways not taken.

## Memory the engine holds

The code of made functions lies outside V8's heap, in the engine. V8 is told what that takes, so that a program that makes code and drops it is collected in time (`1041`). A WebAssembly memory that nobody shares takes only what it has and is
made larger by a copy, since everything reserved comes out of the 4 GB (`1003`). Threads with nothing to do for 10 seconds end, and V8's threads have 2 MB of stack (`1042`). The memory itself grows an eighth at a time, from 1 MB to 32 MB (`1842`): an engine on Windows or macOS takes time by the size of the whole memory for each `memory.grow`.

## Native add-ons

An add-on is a position independent WebAssembly module with the name it has on Linux, `x.node`. `dlopen` asks the host, which links it into every thread of the program, since a libuv worker or a thread of the add-on calls its functions too
(`deps/uv/src/unix/dl-static.h`, `1060`). What it finds of Node is a list written at each build from the objects (`tools/orivon/symbols.py`): Node-API, libuv, V8's public API, the C library, OpenSSL and zlib. A program that loads nothing
pays only the size of that table. [addons.md](addons.md) has the rest.

## The host's calls

| Module | What it gives |
|---|---|
| WASIX (`wasix_32v1` and preview 1) | Files, sockets, threads, processes, signals, `context_*` |
| `orivon_32v1` | `code_slots`, `code_fill`, `code_install`, `code_keep`, `syscall` for Linux calls that WASIX lacks, `intl` |

`syscall(1000000)` answers bits for what the host has; the program asks before it uses a call. Every call waits for another thread of the browser, some 5 to 40 microseconds, which is most of the cost of small reads and writes:
a profile of an HTTP server spends more than half of its time there. The host may move instructions inside a module it was given (it rewrites atomics so that they follow memory another thread grew). V8 never asks the engine where it is, so nothing breaks:
a return address and a safepoint are offsets in its own copy of the code, and the code finds its segment by a number it is given.

## Threads and processes

A thread is a Worker with its own instance of the module, sharing the program's memory: its own tables and its own made code, 20 to 27 MB once it has started. That is why starting a thread or a `Worker` costs 100 ms and more, and why V8's own
helper threads start only when the first task needs them (`0781`) and a folder walk starts a thread only where it pays (`0702`).

A process is another instance with a memory of its own, started from the same file. There is no `fork()` in the C library: libuv starts children with `vfork` (`0300`), and Node's `child_process.fork` is such a start with a channel, as on Linux.

## How a site starts it

The `orivon-sdk` plugin ([plugin/README.md](../plugin/README.md)) packs a project beside the program. The page calls `setProgram('node', ...)` of the host (`plugin/runtime/page.js`), which says once that `node` is a program the site serves: every `spawn`,
`exec` and `fork` of that name then starts it. The project's packages, and npm, lie in packs, files that hold many files each and are read where they are; a pack that no program asks for is not fetched (npm's). The project's own files are written
into the site's storage, where a program may change them. A file of a site may be only so large, so a larger one is cut in parts. `orivon-node-wasm rebuild` compiles a project's add-ons with the kit into `node_modules/.orivon-addons`, from where
the next build ships them (`plugin/addons/rebuild.js`).

## The file a site ships

`scripts/ship.mjs` makes it from what the linker wrote: debug sections and the exports with C++ or Rust names go, Binaryen makes the code smaller, and the host's rewriting is done once; the functions' names go to a file beside it.
The builtins have no second copy of their code in the data (`0960`), Node's JavaScript and its code cache are packed with zstd and unpacked per module when one is read (`0961`), and a process reads of ICU's data only what it asks for
(`0962`). [size.md](size.md) says where the bytes are.

## The snapshot

V8's builtins are not made at run time. `mksnapshot`, itself a WebAssembly program run on the host, writes them as a WebAssembly object file (`embedded.o`) that is linked into `node` (`platform-embedded-file-writer-wasm.cc`, `0001`). What it writes
is the same on every host (`0100`). Node's own start-up snapshot is built the same way, by `node_mksnapshot` run on the host.

The whole build runs this way: the build's own tools are compiled to WebAssembly and run through `run-tool` (`scripts/configure.sh`), so nothing has to be compiled for the building computer. The host rewrites a program before it can start it, which
takes several seconds for one this size; what a site ships is rewritten already (`scripts/ship.mjs` does it with the code of orivon-shim).
