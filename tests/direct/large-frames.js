// Functions with frames of hundreds of KB, called where the stack is nearly full, by functions that need little of it: a RangeError, and nothing below the stack is touched. The engine has the stack of a tab (run.sh).
const u = n => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const s32 = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const cat = (...l) => { let n = 0; for (const a of l) n += a.length; const o = new Uint8Array(n); n = 0; for (const a of l) { o.set(a, n); n += a.length; } return o; };
const rep = (n, a) => { const o = new Uint8Array(n * a.length); for (let i = 0; i < n; i++) o.set(a, i * a.length); return o; };
const T = { i: 0x7f, l: 0x7e, f: 0x7d, d: 0x7c, v: 0x7b, r: 0x6f, F: 0x70 };
const sec = (id, b) => cat([id], u(b.length), b), str = s => [s.length, ...[...s].map(c => c.charCodeAt())];
const ty = ([p, r]) => cat([0x60], u(p.length), [...p].map(c => T[c]), u(r.length), [...r].map(c => T[c]));
// types [[params, results]], imports [bytes], funcs [[type, body]], extra between functions and exports (table 4, memory 5, tag 13, global 6), after: element section
const mod = (types, funcs, exp, extra = [], imports = [], after = []) => cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat(u(types.length), ...types.map(ty))),
  imports.length ? sec(2, cat(u(imports.length), ...imports)) : [], sec(3, cat(u(funcs.length), ...funcs.map(f => u(f[0])))), extra,
  sec(7, cat(u(exp.length), ...exp.map(([n, i, k = 0]) => cat(str(n), [k], u(i))))), after, sec(10, cat(u(funcs.length), ...funcs.map(f => cat(u(f[1].length), f[1])))));
const inst = (b, i) => new WebAssembly.Instance(new WebAssembly.Module(b), i).exports;
const says = (n, g) => { let r; try { r = g(); } catch (e) { r = e.constructor.name + ': ' + e.message.slice(0, 80); } print(n, r); };
{
// down(n) keeps 300 numbers alive in each turn, so that the engine's own frames are as large as they are reckoned; at its end comes a function that calls nothing and has 40,000 vectors, for which the engine has room only near the beginning.
const n = 40000, k = 300;
const leaf = cat([1], u(n), [T.v], ...Array.from({ length: n }, (_, i) => cat([0x20, 0, 0xfd, 0x11, 0x41], s32(i), [0xfd, 0x11, 0xfd, 0xae, 1, 0x21], u(1 + i))), [0x20, 1], ...Array.from({ length: n }, (_, i) => cat([0x20], u(1 + (i * 7919) % n), [0xfd, 0x51])), [0xfd, 0x1b, 2, 0x0b]);
const down = cat([1], u(k), [T.l], ...Array.from({ length: k }, (_, i) => cat([0x20, 0, 0xac, 0x42], s32(i), [0x7e, 0x21], u(1 + i))), [0x20, 0, 0x45, 0x04, 0x7f, 0x41, 5, 0x10, 0, 0x05, 0x20, 0, 0x41, 1, 0x6b, 0x10, 1, 0x0b, 0xac], ...Array.from({ length: k }, (_, i) => cat([0x20], u(1 + i), [0x85, 0x42, 3, 0x7e])), [0xa7, 0x0b]);
const e = inst(mod([['i', 'i']], [[0, leaf], [0, down]], [['leaf', 0], ['down', 1]]));
says('leaf', () => e.leaf(5)); says('down', () => e.down(20));
let on = 0, over = 0, other = 0;
for (let d = 10; d < 500; d += 9) { try { e.down(d); on++; } catch (x) { x instanceof RangeError ? over++ : other++; } }
print(on > 0, over > 0, other);
}
{
// down(n): calls itself, and at the end the leaf, whose many locals are all alive
const n = 45000, k = 45000;
const leaf = cat([1], u(n), [T.l], ...Array.from({ length: k }, (_, i) => cat([0x20, 0, 0xac, 0x42], s32(i), [0x7c, 0x21], u(1 + i))), [0x42, 0], ...Array.from({ length: k }, (_, i) => cat([0x20], u(1 + i), [0x7c])), [0xa7, 0x0b]);
const down = [0, 0x20, 0, 0x45, 0x04, 0x7f, 0x41, 5, 0x10, 0, 0x05, 0x20, 0, 0x41, 1, 0x6b, 0x10, 1, 0x0b, 0x0b];
const e = inst(mod([['i', 'i']], [[0, leaf], [0, down]], [['leaf', 0], ['down', 1]]));
says('leaf', () => e.leaf(5));
let best = 0, bad = 0;
for (let d = 100; d < 40000; d = Math.ceil(d * 1.1)) { try { e.down(d); best = d; } catch (x) { bad++; if (!(x instanceof RangeError)) print(x); } }
print('gone on', best > 0);
}
{
const n = 18000;
const big = cat([1], u(n), [T.i], [0x20, 0, 0x04, 0x7f, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x05, 0x41, 7, 0x0b, 0x0b]);
const down = [0, 0x20, 0, 0x45, 0x04, 0x7f, 0x41, 3, 0x10, 0, 0x05, 0x20, 0, 0x41, 1, 0x6b, 0x10, 1, 0x0b, 0x0b];
const bytes = mod([['i', 'i']], [[0, big], [0, down]], [['big', 0], ['down', 1]]);
function work(bytes) {
  const e = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports; let ok = 0, over = 0;
  for (let d = 0; d < 9000; d += 37) { try { e.down(d); ok++; } catch (x) { if (x instanceof RangeError) over++; else return String(x); } }
  try { e.big(100000); } catch (x) { over++; if (!(x instanceof RangeError)) return String(x); }
  return ok > 0 && over > 0;
}
print('main', work(bytes));
const w = new Worker(`onmessage = m => postMessage((${work})(m.data || m))`, { type: 'string' });
w.postMessage(bytes); print('worker', w.getMessage()); w.terminate();
}
{
// A function with a large frame begins while an interrupt or a collection waits, and its instance has moved when it goes on: it reads a global of it.
const n = 3000, body = cat([1], u(n), [T.i], [0x20, 0, 0x10, 0, 0x21, 5, 0x23, 0, 0x20, 0, 0x6a, 0x24, 0, 0x20, 0, 0x41, 0, 0x4a, 0x04, 0x7f, 0x20, 0, 0x41, 1, 0x6b, 0x10, 1, 0x05, 0x23, 0, 0x0b, 0x20, 5, 0x6a, 0x0b]);
const b = mod([['i', 'i']], [[0, body]], [['f', 1]], sec(6, [1, 0x7f, 1, 0x41, 0, 0x0b]), [cat(str('m'), str('h'), [0, 0])]);
let k = 0; const e = inst(b, { m: { h: (x) => { if (k++ % 5 === 0) gc(k % 10 === 0 ? undefined : { type: 'minor' }); return x * 3; } } });
print(e.f(20), e.f(20)); let r; for (let i = 0; i < 100; i++) r = e.f(i % 25); print(r);
}
