// The most that a module may hold: functions of up to 7 MB, a million functions, thousands of them with 49,000 locals each, and thousands of divisions with an operand below them all.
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
const mem = sec(5, [1, 1, 1, 4]);
for (const mb of [7, 5, 1]) {
  const n = Math.floor(mb * 1048576 / 6);
  const body = cat([0, 0x20, 0], rep(n, [0x20, 0, 0x28, 2, 4, 0x6a]), [0x0b]);
  says('loads ' + mb, () => { const e = inst(mod([['i', 'i']], [[0, body]], [['f', 0]], mem)); return e.f(8); });
}
for (const mb of [7, 5, 1]) {
  const n = Math.floor(mb * 1048576 / 3);
  const body = cat([0, 0x20, 0], rep(n, [0x20, 0, 0x6a]), [0x0b]);
  says('straight ' + mb, () => { const e = inst(mod([['i', 'i']], [[0, body]], [['f', 0]], mem)); return e.f(8); });
}
}
{
for (const n of [300000, 600000, 999000]) {
  const b = cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat([1], ty(['i', 'i']))), sec(3, cat(u(n), new Uint8Array(n))), sec(7, cat([1], str('f'), [0], u(n - 1))), sec(10, cat(u(n), rep(n, [4, 0, 0x20, 0, 0x0b]))));
  says('functions ' + n, () => inst(b).f(8));
}
}
{
for (const n of [1000, 5000, 20000]) {
  const f = cat([1], u(49000), [T.i, 0x20, 0, 0x0b]);
  const b = cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat([1], ty(['i', 'i']))), sec(3, cat(u(n), new Uint8Array(n))), sec(7, cat([1], str('f'), [0], u(n - 1))), sec(10, cat(u(n), rep(n, cat(u(f.length), f)))));
  says('functions ' + n, () => inst(b).f(8));
}
}
{
// Thousands of divisions and conversions with an operand below all of them: each has conditions, and nothing can be cut.
for (const [name, n, one] of [['div', 20000, [0x20, 1, 0x6d, 0x20, 0, 0x6a]], ['trunc', 20000, [0xb7, 0xaa, 0x20, 0, 0x6a]], ['atomic', 10000, [0x41, 0xfc, 0, 0x71, 0xfe, 0x10, 2, 0, 0x20, 0, 0x6a]]]) {
  const body = cat([0, 0x20, 0, 0x20, 0], rep(n, one), [0x73, 0x0b]);
  says(name, () => { const f = inst(mod([['ii', 'i']], [[0, body]], [['f', 0]], sec(5, [1, 0, 1]))).f; let x = 0; for (let i = 0; i < 300; i++) x = f(i * 1000, 3 + i % 2) ^ x; return x; });
}
}
