// Flags: --expose-gc
// Tiers: direct default
// The modules of refs-random.js, each compiled once and run by four Workers at once beside the main thread: every thread has the engine's functions, the new space and the roots for itself, and one module's code. Prints what each seed gave where all agree.
// `-- <from> <count>` for other seeds.
const from = Number(arguments[0] ?? 500), count = Number(arguments[1] ?? 24), THREADS = 4;
const here = (typeof d8 === 'object' ? new Error().stack.match(/\(?(\/[^ ]*)refs-threads\.js/) : [])[1] ?? 'tests/parts/wasm/';
const text = read(here + 'refs-random.js').replace(/^for \(let i = from;.*$/m, '').replaceAll('arguments[', 'arguments_['), at = text.lastIndexOf('new WebAssembly.Module(bytes)');
const source = `const arguments_ = []; ${text.slice(0, at)}(modules[seed] ??= new WebAssembly.Module(bytes))${text.slice(at + 'new WebAssembly.Module(bytes)'.length)}`;
if (at < 0) throw new Error('refs-random.js makes its modules in another way');
const make = Function('modules', source.replace(/^\/\/.*$/gm, '') + '; return { run, make };');
const modules = {}, mine = make(modules), said = []; for (let i = from; i < from + count; i++) modules[i] = new WebAssembly.Module(mine.make(i).bytes);
const workers = Array.from({ length: THREADS }, () => new Worker(`onmessage = ({ data: [source, modules, from, count, turn] }) => { const { run } = Function('modules', source + '; return { run };')(modules), out = {}; for (let k = 0; k < count; k++) { const i = from + (k + turn) % count; out[i] = run(i); } postMessage(out); };`, { type: 'string' }));
workers.forEach((w, t) => w.postMessage([source.replace(/^\/\/.*$/gm, ''), modules, from, count, t % 2 ? 0 : t * 3]));
for (let i = from; i < from + count; i++) said.push(mine.run(i));
const theirs = workers.map((w) => w.getMessage()); workers.forEach((w) => w.terminate());
said.forEach((line, k) => { const other = theirs.map((t) => t[from + k]).filter((l) => l !== line); print(from + k, line, ...other.map((o) => 'BUT ' + o)); });
