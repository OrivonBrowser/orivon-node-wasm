// The programs of V8's own js_fuzzer (deps/v8/tools/clusterfuzz/js_fuzzer), which joins and changes pieces of V8's tests: mutated.sh makes them, seed n is $NW_MUTATED/fuzz-n.js.
import fs from 'node:fs'; import path from 'node:path';
const from = path.join(process.env.SRC, 'deps/v8/tools/clusterfuzz/foozzie'), read = (f) => fs.readFileSync(f, 'utf8');
// V8's own stand-ins for the clock, Math.random and what else is open; print goes to what is compared, and nothing ends the process.
const HEAD = `var print = out, printErr = nothing, write = out, quit = nothing; function nothing() {} console = { log: out, error: out, info: out, warn: out, debug: out, table: nothing, assert: nothing, time: nothing, timeEnd: nothing, trace: nothing, profile: nothing, profileEnd: nothing };
var readline = nothing, Worker = undefined, gc = nothing; if (globalThis.d8) { d8.terminate = nothing; d8.terminateNow = nothing; } delete globalThis.performance; delete globalThis.Realm;\n`;
export const program = (seed) => read(path.join(from, 'v8_mock.js')) + read(path.join(from, 'v8_suppressions.js')) + HEAD + read(path.join(process.env.NW_MUTATED, `fuzz-${seed}.js`));
