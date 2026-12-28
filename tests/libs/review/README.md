# Checks of the cryptography, zlib and simdutf

What proves patches `0250` to `0254`. Each program runs on the host; those marked * also run on Linux against the same libraries built there with their assembly, and have to print the same.

| Program | What it shows |
|---|---|
| `kat.c` * | OpenSSL's published vectors (`test/recipes/30-test_evp_data/*.txt` of the same release, which Node's copy leaves out): `kat <file>...` |
| `ciphers.c` * | Every cipher, hash and MAC that the patches reach, key wrapping and SIV among them, 200,000 random cases each: all lengths 0 to 600, all alignments, in place, cut, counters at their edges, forged tags, guard bytes, buffers that end where memory ends |
| `numbers.c` * | `bn_mul_mont` against `BIGNUM` division, modular arithmetic, the four curves of `ecp_nistp*.c` |
| `text.cpp` | simdutf's kernel beside its scalar code, in one program; `text all <part> <of>` takes every pattern of 4 bytes |
| `streams.c` * | zlib on cut and hostile streams: `make <corpus>` on Linux, then `run <corpus> <rounds>` |
| `wiped.c` | No key, round key in any form, GHASH key or XTS tweak lies in memory after its context is freed |
| `ct.c`, `trace.mjs` | Every branch and every address of an operation, compared under several secrets: each mode of AES both ways, once with a secret key and once with a secret message, the curves, RSA and the rest. `wasm-opt --instrument-memory --log-execution` makes the program tell them |
| `ct-side.c`, `named-exports.mjs` | `run.sh shipped <folder>`: the same operations with the code of the `node` that a site ships, bodies unchanged, in place of a program linked for the test |
| `branches.py` | Lists the conditions and addresses of a function of `wasm-dis` output, for a reader |
| `timing.c`, `timing.mjs`, `timing-page.mjs` | The t-test of dudect, in Node.js and in Chromium |

**After a new compiler or a new OpenSSL, run `ct.c` again**: C that hides a secret behind a mask is a branch in WebAssembly as soon as the compiler sees through the mask, and every answer stays right. Before a build is given out, run `shipped` on it: it alone looks at the file that goes out. `KNOWN` differs for the reason given; `DIFFERENT` makes it end with 1.

`run.sh ct` takes about half a minute, `run.sh shipped` some minutes and 5 GB; `run.sh build`, then `run.sh wasm ciphers`, runs the others. On Linux a program is compiled with the `libopenssl.a` and zlib archives of a native tree of the same Node.js.
