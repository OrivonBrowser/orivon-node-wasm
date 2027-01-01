// Tiers: default direct
// Limit: 240
// Memories that nobody holds are given back once the event loop turns, however many there were: 20 GB of them in all, made whole, grown, made resizable, made by an instance, shared; and the program still has room after.
import('./lib.mjs').then(async ({ mod }) => { const turn = () => new Promise((r) => setTimeout(r, 0)), inst = new WebAssembly.Module(mod({ types: [], mems: [[1, ...[0xe8, 7], ...[0xd0, 15]]], exports: [['m', 2, 0]] }));
  const kinds = { whole: () => new WebAssembly.Memory({ initial: 1000, maximum: 1000 }), grown: () => { const m = new WebAssembly.Memory({ initial: 500, maximum: 2000 }); m.grow(500); return m; }, resizable: () => { const m = new WebAssembly.Memory({ initial: 1, maximum: 1000 }); m.toResizableBuffer(); m.grow(999); return m; }, instance: () => new WebAssembly.Instance(inst).exports.m, shared: () => { const m = new WebAssembly.Memory({ initial: 1, maximum: 1000, shared: true }); m.grow(999); return m; } };
  for (const [name, make] of Object.entries(kinds)) { let i = 0; try { for (; i < 64; i++) { const m = make(); new Uint8Array(m.buffer)[m.buffer.byteLength - 1] = 1; await turn(); } } catch (e) { print(e.message); } print(name, i); }
  const l = []; for (let i = 0; i < 10; i++) l.push(new ArrayBuffer(5e7)); print('room', l.length); });
