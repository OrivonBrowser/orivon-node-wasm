// Tables of 65,520 targets under 30,000 blocks, and 60,000 operands alive while locals are set: written in a time that goes with their size.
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
{ const n = 65520, d = 30000; // a branch table under many blocks
  const body = cat([0], rep(d, [2, 0x40]), [0x20, 0, 0x0e], u(n), rep(n + 1, u(d - 1)), rep(d, [0x0b]), [0x41, 7, 0x0b]);
  const t = Date.now(); says('table', () => inst(mod([['i', 'i']], [[0, body]], [['f', 0]])).f(8)); if (globalThis.TIME) print('table ms', Date.now() - t); }
{ const n = 60000; // many operands alive while locals are set
  const body = cat([1, 1, T.i], rep(n, [0x20, 0]), rep(n, [0x20, 0, 0x21, 1]), rep(n - 1, [0x6a]), [0x0b]);
  const t = Date.now(); says('operands', () => inst(mod([['i', 'i']], [[0, body]], [['f', 0]])).f(8)); if (globalThis.TIME) print('operands ms', Date.now() - t); }
