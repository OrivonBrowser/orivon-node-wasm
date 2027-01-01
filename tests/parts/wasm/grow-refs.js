// A thread that reads a shared memory with references alive (locals, operands, cached fields) while another makes the memory larger: each growth stops it at an access, where a collection may move what it holds.
// Tiers: liftoff wasmturbo wasmtier direct nodirectturbo
import('./lib.mjs').then(({ mod, T, get, set, tee, i32, load, store, call }) => {
  const st = ['refnull', 0], struct = [0x5f, 3, 0x7f, 1, 0x6f, 1, 0x7e, 1], types = [struct, { p: ['i32', 'extern', st], r: ['i32'] }, { p: ['i32'], r: ['i32'] }, { p: ['extern'], r: ['i32'] }, { p: ['i32', 'i32'], r: ['i32'] }], field = (k) => [0xfb, 2, 0, k];
  const next = [get(0), i32(1), 0x6a, tee(0), i32(65520), 0x71];
  // hold(n, x, s): turns until the main thread says stop at address 0; a fresh struct stays alive over the accesses of each turn, on the operand stack too.
  const hold = [get(2), field(0), set(3), 3, 0x40, get(0), get(1), get(0), 0xac, 0xfb, 0, 0, tee(4), get(4), ...next, load('i32', 8), get(2), ...next, i32(1023), 0x71, 0x41, 4, 0x6c, 0xfe, 0x10, 2, 0, 0x1a, field(0), 0x6a, 0x1a, field(2), 0xa7, get(4), field(0), 0x47, 4, 0x40, i32(-1), 0x0f, 0x0b, get(4), field(1), call(0), get(3), 0x47, 4, 0x40, i32(-2), 0x0f, 0x0b,
    // the new end of the memory, which the main thread tells at address 4
    i32(0), 0xfe, 0x10, 2, 4, tee(5), i32(0), 0xfe, 0x10, 2, 4, load('i32', 0), 0x1a, 0x1a, get(5), i32(7), store('i32', 0), field(0), 0x1a, i32(0), 0xfe, 0x10, 2, 0, 0x45, 0x0d, 0, 0x0b, get(4), field(0)];
  const bytes = mod({ types, imports: [['m', 'id', 0, [3]], ['m', 'mem', 2, [3, 1, 0x80, 0x10]]], funcs: [{ t: 1, x: 'hold', l: ['i32', st, 'i32'], b: hold }, { t: 4, x: 'num', l: ['i32'], b: [3, 0x40, i32(0), 0xfe, 0x10, 2, 4, tee(2), get(2), 0x28, 2, 0, i32(1), 0x6a, 0x36, 2, 0, get(1), get(2), 0x6a, set(1), i32(0), 0xfe, 0x10, 2, 0, 0x45, 0x0d, 0, 0x0b, get(1), get(1), 0x73] }] });
  const mem = new WebAssembly.Memory({ initial: 1, maximum: 2048, shared: true }), at = new Int32Array(mem.buffer); at[1] = 1000 * 4;
  // The struct that the function gets is made by another export of the same type.
  const maker = mod({ types: [struct, { p: ['i32', 'extern'], r: [st] }], funcs: [{ t: 1, x: 'f', b: [get(0), get(1), 0x42, 9, 0xfb, 0, 0] }] });
  function work() { onmessage = ({ data: { bytes, maker, mem, what, k } }) => { const o = { k: 1234 + k }, id = (x) => { if (x !== o) throw new Error('another object: ' + typeof x); let s = 0; for (let i = 0; i < 3; i++) s += [i, {}].length; return x.k; }; let r; postMessage('begun');
    try { const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { mem, id } }).exports; if (what === 'num') r = e.num(0, 0); else { const s = new WebAssembly.Instance(new WebAssembly.Module(maker)).exports.f(1234 + k, o); r = e.hold(0, o, s) >= 0; } } catch (e) { r = String(e); } postMessage(r); }; }
  const w = [0, 1, 2].map(() => new Worker(work, { type: 'function' })); w.forEach((x, k) => x.postMessage({ bytes, maker, mem, what: k === 2 ? 'num' : 'hold', k })); w.forEach((x) => x.getMessage());
  let n = 1; const t0 = Date.now(); while (n < 2000) { mem.grow(1); n++; const v = new Int32Array(mem.buffer); Atomics.store(v, 1, n * 65536 - 4); for (let i = 0; i < 200; i++) Atomics.load(v, i); } Atomics.store(at, 0, 1);
  print(w.map((x) => x.getMessage()).join()); w.forEach((x) => x.terminate()); });
