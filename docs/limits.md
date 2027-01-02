# What differs from Node on Linux

`process.platform` is `linux` and `process.arch` is `wasm32`. The differences follow, by what you meet. A number in parentheses is the patch that has to do with it ([patches.md](patches.md)).
All of this is for the released host, orivon-shim 0.16.3 or later. On one without `code_keep` V8 turns `--jitless` on by itself and interprets everything, `WebAssembly` too.

## Native add-ons and machine code

An add-on in C or C++ loads once it is compiled for this Node.js (`1060`): `npx orivon-node-wasm rebuild` does that with the package's own build files ([plugin/README.md](../plugin/README.md)). `better-sqlite3`, `bcrypt` and `bufferutil` then answer as they do on Linux.

| What | What you see | Instead |
|---|---|---|
| A `.node` add-on that was not compiled for the site, or one built for Linux | In a built site `MODULE_NOT_FOUND`, and the build names the package; a file built for another system fails to load with `ERR_DLOPEN_FAILED` and Linux's reason | `rebuild`, or a WebAssembly build, which the plugin fetches by itself where one is published (`esbuild`, `rollup`, `sharp`, napi-rs packages) |
| An add-on with assembly of x64 or ARM, or one that calls `fork` | It does not compile | The package's switch to plain C, where it has one |
| A name an add-on calls that this Node.js does not have | `rebuild` names it | |
| An add-on that is closed, or first loaded while another thread computes | Its memory stays, and its destructors run at the program's end; `dlopen` waits until every running thread has made a call | |
| A program that is machine code (TypeScript 7's compiler, a database server, Turbopack, `oxlint`) | The package's own message for a computer it has no build for | TypeScript 5 or 6; `next` with webpack; a server elsewhere, reached over the network |
| `node:ffi` | Libraries compiled for this Node.js load; a call from it into Node's own OpenSSL does not; no memory can be made read-only | |
| `bash`, `python3` | Not there: `/bin/sh` is `dash` | `sh` |
| `yarn`, `pnpm` in a script | `not found` | `npm`, or have the package in `node_modules` |

## Memory

| What | What you see | Instead |
|---|---|---|
| All of one program, at most | 4 GB; pointers are 32 bits | Split the work over processes |
| `Buffer` or `ArrayBuffer` near 2 GB, or over 1.5 GB after others | `RangeError`; 1 GB works | Stream, or use several buffers |
| A string of more than 268,435,440 characters, as V8 has on every 32-bit system | `RangeError: Invalid string length`; Linux allows 536,870,888 | Work on a `Buffer`, or in pieces |
| `--max-old-space-size` of 4,000 or more | The heap gets about 3.6 GB (`0720`) | |
| Many processes | The first idle `node` costs a tab about 410 MB, each further one about 30 MB. A process that works costs far more: a tab with a real project holds 0.5 to 3 GB. A program and all it starts are 64 at once at most | A pool of a few |
| Programs one after another in one tab | Each leaves the engine's stacks it had as mappings: after some 8,000 starts of `node`, 2,500 that recursed to the end, or 60,000 calls of `WebAssembly.promising` that waited at once, all told, the tab ends | A new tab |
| Programs started side by side in one tab, on a busy computer | Some leave Workers behind for good, 0.3 to 1.5 GB for every 45 starts (three at a time under full load, eight at a time on a quiet computer of 4 cores; three at a time there leave none); at the 8 GB of the next line the tab ends. The fault is the browser engine's | One at a time leaves nothing; or a new tab |
| All programs and threads of one tab | 8 GB together of what they have mapped, used or not, on a computer with 16 GB (Chromium's sandbox). A start near that is refused (`spawn ENOMEM`) and so is memory; what the engine itself then lacks ends the tab. 63 idle `node` take 6.8 GB; of programs that work, some 50 | A pool of a few |
| A regular expression with thousands of groups in a loop | `(?:(0;)\|(1;)\|...)*$` takes memory by the square of its groups: 0.9 GB for 1,500; with 2,500 it is a `SyntaxError`, `Regular expression too large`, where native V8 takes 1.3 GB | Groups that hold nothing, `(?:...)`, or fewer |
| A program that rested for more than 10 seconds | Its next work pays the start of a thread, 90 to 165 ms (`1042`) | |
| `vm` contexts and `vm.Script` made in a loop that never returns to the event loop | They are not freed there, not even by `gc()`, and the heap can run out: 1,000 contexts take some 45 MB. Where the loop turns between them they are freed (`1680`; the heap peaks higher than on Linux, 173 to 387 MB for 53 in one test): a collection that kept 8 MB (an eighth of the heap's limit where that is less) and a quarter of the heap for them, the bytes of buffers included (`1705`), or that the program asked for with `gc()`, is followed by another at the loop's next turn | Let the loop return (`setImmediate`) between them; an object looked for after `gc()` is gone a turn later |
| A very large function, in JavaScript or in your WebAssembly | It is not optimised and runs slower: a function of JavaScript with thousands of branches (`0553`), one of WebAssembly over 128 KB (`1002`) | Smaller functions |

## Depth of recursion

A call of JavaScript that finds the engine's stack nearly full goes on, on another stack (`0940`), and so does the C++ that recurses over your input (`0941`). Where the depth ends, you see the ordinary `RangeError: Maximum call stack size exceeded`. Calls or levels before it, against Node 24 for Linux:

| What | Here | Linux |
|---|---|---|
| Plain recursion | 25,144 | 12,542 |
| `new` inside `new` | 9,671 | 4,823 |
| `sort` with a comparison that sorts | 3,869 | 1,991 |
| `else if` in one chain | 3,474 | 4,467 |
| Blocks in one another | 1,427 | 2,019 |
| Functions in one another | 486 | 1,557 |
| Arrows | 1,840 | 973 |
| Parentheses | 4,172 | 2,009 |
| `new new new ...` in source | 971 | 6,231 |
| `String` of nested arrays (`join`) | 325 | 3,134 |
| `flat(Infinity)` of nested arrays | 1,025 | 8,958 |

- Generated code that nests functions, `new` or blocks very deep is refused sooner than on Linux. Write a lookup table, or split it.
- A WebAssembly function of yours goes on on another stack too (`1570`): with no locals of its own some 20,900 to 35,000 calls deep in a tab, by the compiler it is at (Linux 17,890), with 32 of 32 bits 6,300 to 13,600 (Linux 5,409).

## Promises that wait, and continuations

`WebAssembly.promising` and `Suspending` work (`0650`), and `--experimental-wasm-wasmfx` (`0651`).

| What | Limit | Instead |
|---|---|---|
| Calls waiting at once | In a tab of Orivon about 3,800, elsewhere 14,500; the next is a `RangeError` (`no room for another WebAssembly stack`) | Settle some first |
| Continuations (`cont.new`) alive at once | Several thousand, beside calls that wait, end the tab with no error | Let some end first |
| A suspended call | Goes on in its own thread only | |
| `--wasm-growable-stacks` | Stacks have their full size, nothing grows | |
| Cost of a suspend and a resume | 1.4 µs, natively 0.19 µs | |

[stacks.md](stacks.md) says how they work.

## Files

| What | What you see | Instead |
|---|---|---|
| Changing a file the site shipped in `node_modules` | `EROFS` or `EACCES` | Your own project's files are copied to the site's storage and may be written; `npm install` of a new package works |
| `npm install` of another version of a shipped package | `EACCES` | Change `package.json` and build again |
| `/proc/self/maps`, `smaps` | Three mappings | |

## Sockets and network

| What | What you see | Instead |
|---|---|---|
| A server or a port the site was not granted | `connect EACCES`, `listen EACCES` | Grant it in the manifest ([plugin/README.md](../plugin/README.md)) |
| `os.networkInterfaces()` | Loopback alone: no address of the computer | Ask the other side what address it sees |
| Ports under 1024 | May be bound; `/proc/sys/net/ipv4/ip_unprivileged_port_start` says 0 | |
| UDP to a port nobody listens on | Nothing; Linux says `ECONNREFUSED` | A timeout of your own |
| TCP urgent data (`MSG_OOB`) | `EOPNOTSUPP` | |
| QUIC and DTLS | Not built, here or in the Linux build it is compared with | |
| Two programs that the page itself starts, on one SQLite file in WAL mode | `SQLITE_BUSY`: shared memory ends at a program and its children | Start the second from the first |

## Debugging and profiling

Breakpoints set in WebAssembly and in Sparkplug code that is running (`0902`, `0904`), async stack traces in the inspector (`0803`) and idle time in CPU profiles (`0800`) work.

| What | What you see |
|---|---|
| CPU profiles | Samples are taken at V8's interrupts: none inside C++ |
| Native stack traces | Empty: a WebAssembly program does not know where it is |
| A breakpoint in WebAssembly set while that module's code is under way | Met from the next call out of JavaScript on, not by calls inside the one under way; `--no-wasm-direct` meets it at once |

## Numbers and processor

- `**`, `Math.pow` and `Math.tanh` are the C library's: the last digit of an answer may be another than on Linux (`Math.tanh` for one number in ten), as ECMAScript allows.
- Denormal numbers cannot be flushed to zero: WebAssembly has no such mode, so they are computed as IEEE 754 says and flags that ask for flushing do nothing.
- `new vm.Script(code, { lineOffset })` with an offset of 1,073,741,824 or more gives a wrong line in an error: V8 keeps it as a small integer, which has 31 bits here.
- A test of V8 or Node that reads x64 or ARM registers, ELF files or guard regions cannot exist here (`tests/limits.tsv`).

## Speed

Against Node 24 on the same Linux machine, with little else running. The visits, starts, network and ciphers were measured on an earlier build of this source; what changed since is in V8, whose speed on JavaScript stayed level.

| What | Here | Linux |
|---|---|---|
| A visit of a real project, from the address to its first answer | 3 to 39 s the first time, 2 to 23 s later | 0.2 to 5.8 s |
| A start of `node` in a page that is open: the first; the next | 0.8 s; 0.2 s | about 40 ms |
| A `node` that a program starts; a `Worker` | 83 ms; 35 ms | about 40 ms; 26 ms |
| HTTP, one program as client and server | About 600 requests a second | 7,500 to 9,400 |
| TCP, bulk | 18 MB/s | 962 MB/s |
| AES-256-GCM, messages of 1 MB | About 90 MB/s | 1,541 MB/s |
| Hot JavaScript | 2 to 3 times slower; `BigInt`s 1.5 to 2 times | |
| Compiling much new code | 7 to 8 times slower | |
| A program of Kotlin, Dart or Java (J2CL) compiled to WebAssembly: its first round of work | 6 s, 1.4 s and 0.3 s in the tests of JetStream | |
| A tool written in Rust or another language as WebAssembly | `vite build` 8.0 s, `next build --webpack` 62 s, and several GB | 0.4 s, 13 s |
| One small file of the project written, in a tab | About 3 ms | 0.01 ms |
| `--jitless`, which is what a host without `code_keep` gives | 10 to 70 times slower in loops | |

Tools of everyday work take 5 to 20 times as long as on Linux: `next build --webpack` 5 times and `vite build` of a small project 20 times (the table), the TypeScript compiler 7 times on 500 files. What loads thousands of files or starts processes, such as Jest and Prisma, pays for each file call and each start what the table says.

A write is through after some milliseconds, and `fs.watch` tells of it then. So a wait that each change starts anew (a debounce) must be shorter than the time between two writes by more than that: a file written ten times a second restarts `node --watch`, which waits 200 ms, once it is left alone, as on Linux.

Do work at start once, keep processes and workers alive and reuse them, and send large pieces rather than many small ones.

## What Node's own suite still finds

Of the tests that pass on Linux, 25 cannot pass here ([`tests/limits.tsv`](../tests/limits.tsv)). These fail for reasons that are known:

| Tests | What is missing |
|---|---|
| `parallel/test-child-process-set-blocking`, `pummel/test-child-process-spawn-loop` | `python3` |
| `addons/cppgc-object`, `pummel/test-vm-memleak` | `gc()` called from JavaScript frees no C++ object (a `vm` context is one): only a collection that begins in a turn of its own does |
| `addons/errno-exception` | It writes Linux's number 10 for `ECHILD`; this C library numbers errors as WASI does. Names, `err.errno` and `os.constants` are Linux's (`0840`) |
| `sequential/test-child-process-pass-fd` | 80 programs at once, of the 64 there may be |
| `parallel/test-fs-read-stream-pos`, `pummel/test-fs-read-file-sync-utf8-memory`, `parallel/test-fs-watch-recursive-linux-parallel-remove` | Time alone: they pass in one and a half to two minutes |
| `parallel/test-watch-mode-files_watcher`, in a tab alone | It writes a file every 100 ms and waits for a watcher that reports after 100 quiet ms: only a wake-up that comes late lets it end, which takes 0.2 s natively and up to minutes in a tab |

## Keys and time

Nothing in AES reads an address or takes a branch that the key or the data decides, in any mode or in the key schedule: `0254`, checked by `tests/libs/review/`. The same holds for GHASH, ChaCha20, the NIST curves, X25519, Ed25519 and the powers of RSA.
Node on Linux has the processor's own AES for this. secp256k1 and the Brainpool curves go through OpenSSL's general code, which hides the scalar behind a random factor, as on Linux. Ciphers that few programs choose still read tables, as OpenSSL's C code does on Linux: ARIA, Camellia, SM4 and DES.
Whether the padding of a CBC message was right shows in the answer and in its time, as in every OpenSSL: take an authenticated mode.

CBC encryption, CFB, OFB and CMAC take one block after another, which eight lanes do not help: 160 MB/s with a key of 256 bits where CTR has 290; the tables gave 185. CFB and OFB also go through a call for each block.

## The `child_process` of the page's own code

A site with a page of its own uses `child_process` in the page, not in Node: `spawnSync` and `execFileSync` of `node` are refused by name, `fork` sends JSON lines even with `serialization: 'advanced'`, and `execSync` does not know the name `node`.
