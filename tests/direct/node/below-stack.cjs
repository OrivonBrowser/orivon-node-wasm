// A Worker recurses in JavaScript to the end of its stack, where a function of WebAssembly with a frame of 860 KB is called: nothing below the thread's stack may be written.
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
const { Worker, isMainThread } = require('worker_threads');
if (isMainThread) { const keep = Array.from({ length: 200 }, (_, i) => new Uint32Array(100000).fill(i + 1)); const w = new Worker(__filename); w.on('message', (m) => { console.log(m, keep.every((a, i) => a.every((x) => x === i + 1))); }); w.on('error', (e) => console.log('worker error', e.message)); }
else {
  const n = 45000, big = cat([1], u(n), [T.v], [0x20, 0, 0x04, 0x7f, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x05, 0x41, 7, 0x0b, 0x0b]);
  const e = inst(mod([['i', 'i']], [[0, big]], [['big', 0]]));
  let ok = 0, over = 0, d = 0; e.big(0);
  const rec = (k) => { if (k % 200 === 0) try { e.big(0); ok++; } catch (x) { if (!(x instanceof RangeError)) throw x; over++; } d = k; return rec(k + 1) + 1; };
  for (let i = 0; i < 3; i++) try { rec(0); } catch (x) { if (!(x instanceof RangeError)) throw x; }
  require('worker_threads').parentPort.postMessage([ok > 0, over > 0, d > 1000]);
}
