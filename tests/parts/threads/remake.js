// Flags: --expose-gc --allow-natives-syntax --wasm-code-gc --stress-wasm-code-gc
// Tiers: default direct
// Modules whose functions go to the engine as they came: one thread makes them and drops them, others install them after the bytes were given back, so that they are written again from the code, while more modules come and go, imports change what the
// optimizer held for known, and collections run in every thread. Each function says its place in a trace, which it finds by addresses in that code.
const make = `const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)])), sec = (i, b) => [i, ...leb(b.length), ...b];
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), 0x0b]; return [...leb(b.length), ...b]; }, I = 0x7f, D = 0x7c, get = i => [0x20, i], call = i => [0x10, ...leb(i)];
const bytes = (seed, more) => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([[0x60, 1, D, 1, D], [0x60, 0, 1, I], [0x60, 1, I, 1, I]])), ...sec(2, vec([[...str('m'), ...str('sin'), 0, 0], [...str('m'), ...str('between'), 0, 1], [...str('m'), ...str('low'), 0, 1]])),
  ...sec(3, vec([[2], [2], ...Array(more).fill([2])])), ...sec(7, vec([[...str('outer'), 0, 3], [...str('last'), 0, 4 + more]])), ...sec(10, vec([
  f([[1, I]], [0x03, 0x40], call(1), 0x1a, get(1), get(0), call(4 + seed % more), 0x6a, 0x21, 1, get(0), 0x41, 1, 0x6b, 0x22, 0, 0x0d, 0, 0x0b, get(1)),
  f([], get(0), call(2), 0x6a, get(0), 0x41, 5, 0x46, [0x04, 0x40], 0x00, 0x0b),
  ...Array.from({ length: more }, (_, i) => f([], get(0), call(4 + (i * 7 + seed) % (i + 1)), 0x41, i & 63, 0x6a))]))]);
const use = (module, k) => { let low = 0; const seen = new Set(), m = { sin: k & 1 ? Math.sin : x => x, between: () => { if (++low === 3) new WebAssembly.Instance(module, { m: { ...m, sin: k & 2 ? Math.cos : Math.sin } }); if (low === 5) gc(); return 1; }, low: () => { const s = new Error('x').stack; seen.add((s.match(/wasm-function\\[\\d+\\]:0x[0-9a-f]+/g) ?? ['none']).join()); return low; } };
  const e = new WebAssembly.Instance(module, { m }).exports; let r; try { r = e.outer(9); } catch (x) { r = x.message + (x.stack.match(/wasm-function\\[\\d+\\]:0x[0-9a-f]+/g) ?? ['none']).join(); } try { r += ' ' + e.last(9); } catch (x) { r += x.message; } let h = 0; for (const c of [...seen].join() + r) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; };`;
(0, eval)(make.replaceAll('const ', 'var '));
const workers = Array.from({ length: 3 }, () => new Worker(make + `onmessage = ({ data: { module, k } }) => { let h = 0; for (let i = 0; i < 2; i++) { h = Math.imul(h, 31) + use(module, k + i) | 0; h = Math.imul(h, 31) + use(new WebAssembly.Module(bytes(k, 3 + k % 5)), k) | 0; if (k % 3 === 0) gc(); } postMessage(h); };`, { type: 'string' }));
let sum = 0, lines = [];
for (let round = 0; round < 40; round++) {
  let module = new WebAssembly.Module(bytes(round, 2 + round % 40)); const own = round % 3 ? use(module, round) : 0;
  for (const w of workers) w.postMessage({ module, k: round }); module = undefined; if (round % 4 === 1) gc();
  if (round % 5 === 2) use(new WebAssembly.Module(bytes(round, 9)), round);
  const said = workers.map(w => w.getMessage()); if (new Set(said).size > 1) print('the threads differ', said); lines.push(own, said[0]); if (lines.length >= 10) print(lines.splice(0).join(' ')); }
workers.forEach(w => w.terminate()); print('end');
