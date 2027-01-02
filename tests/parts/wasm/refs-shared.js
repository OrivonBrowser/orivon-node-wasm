// Flags: --expose-gc
// Tiers: direct default liftoff
// References of a function that waits for another thread to make a shared memory larger and then reaches into the new part of it at once: the engine learns of the size there, which may run a collection. References lie in
// parameters, in a local and below on the stack by then, and all are taken apart afterwards.
// Atomic accesses, `memory.fill` and `memory.copy` are left out: the native engine goes by the size it knew there, and traps.
const u = (n) => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = (l) => [...u(l.length), ...l.flat()], sec = (id, b) => [id, ...u(b.length), ...b], str = (s) => vec([...s].map((c) => c.charCodeAt()));
const I32 = 0x7f, A = [0x63, 0], EXT = 0x6f, NEW = [0xfb, 0, 0], NUM = [0xfb, 2, 0, 0], NEXT = [0xfb, 2, 0, 1], PAGES = 90;
// (list, js, want) -> (sum, js, a new object): locals 3 a reference, 4 a number.
const look = Array(150).fill([0x41, 0, 0xfe, 0x10, 2, 0, 0x20, 2, 0x4f, 0x0d, 1]).flat();
const reach = [[0x20, 2, 0x28, 2, 0], [0x20, 2, 0x41, 11, 0x36, 2, 0, 0x20, 2, 0x28, 2, 0], [0x20, 2, 0x41, 9, 0x3a, 0, 1, 0x20, 2, 0x2f, 1, 0]];
const body = (how) => [2, 1, ...A, 1, I32, 0x41, 5, 0x20, 0, ...NEW, 0x22, 3, 0x41, 6, 0x20, 3, ...NEW, 0x02, 0x40, 0x03, 0x40, ...look, 0x0c, 0, 0x0b, 0x0b,
  ...how, 0x21, 4, ...NEXT, ...NUM, 0x20, 4, 0x6a, 0x21, 4, ...NUM, 0x20, 4, 0x6a, 0x20, 0, ...NUM, 0x6a, 0x20, 3, ...NUM, 0x6a, 0x20, 1, 0x41, 8, 0x20, 3, ...NEW, 0x0b];
// How far the list goes, and the sum.
const walk = [1, 1, I32, 0x03, 0x40, 0x20, 0, 0xd1, 0x45, 4, 0x40, 0x20, 1, 0x20, 0, ...NUM, 0x6a, 0x21, 1, 0x20, 0, ...NEXT, 0x21, 0, 0x0c, 1, 0x0b, 0x0b, 0x20, 1, 0x0b];
const push = [0, 0x20, 1, 0x20, 0, ...NEW, 0x0b];
const types = [[0x5f, ...vec([[I32, 1], [...A, 1]])], [0x60, ...vec([[...A], [EXT], [I32]]), ...vec([[I32], [EXT], [...A]])], [0x60, ...vec([[...A]]), ...vec([[I32]])], [0x60, ...vec([[...A], [I32]]), ...vec([[...A]])]];
const funcs = [...reach.map((h) => [1, body(h)]), [2, walk], [3, push]];
const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(2, vec([[...str('m'), ...str('mem'), 2, 3, 1, ...u(PAGES)]])), ...sec(3, vec(funcs.map(([t]) => [t]))), ...sec(7, vec(funcs.map((f, i) => [...str('f' + i), 0, i]))), ...sec(10, vec(funcs.map(([, b]) => [...u(b.length), ...b])))]);
const mem = new WebAssembly.Memory({ initial: 1, maximum: PAGES, shared: true });
const worker = new Worker(function () { let mem; onmessage = ({ data }) => { if (typeof data === 'object') { mem = data; return; } if (data < 0) return postMessage('end'); for (const from = Date.now(); Date.now() < from + 1;); mem.grow(1); const w = new Int32Array(mem.buffer); w[data >> 2] = 7; Atomics.store(w, 0, data); }; }, { type: 'function' });
worker.postMessage(mem);
const x = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { mem } }).exports; let list = null, junk; const js = { a: 1 };
for (let i = 0; i < 20; i++) list = x['f' + (reach.length + 1)](list, i);
for (let page = 1, sums = []; page < PAGES; page++) {
  junk = Array.from({ length: 300 }, (_, i) => ({ i, x: [i] })); worker.postMessage(page * 65536);
  const [n, r, made] = x['f' + page % reach.length](list, js, page * 65536); if (page % 7 === 0) gc({ type: 'minor' }); junk = Array.from({ length: 300 }, (_, i) => [i]);
  sums.push(n, r === js ? 'js' : 'WRONG', x['f' + reach.length](made)); list = page % 9 ? made : null; if (!list) list = x['f' + (reach.length + 1)](null, page); if (page % 10 === 0) print(page, ...sums.splice(0));
}
worker.postMessage(-1); print(worker.getMessage()); worker.terminate();
