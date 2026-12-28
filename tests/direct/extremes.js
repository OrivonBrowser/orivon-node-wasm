// Modules at the limits of what WebAssembly allows: a thousand parameters and results of every kind, the largest br_table, and as many locals as a function may have, of which V8's translation has some more.
const u = n => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const s32 = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const cat = (...l) => { const o = []; for (const a of l) for (const b of a) o.push(b); return o; };
const sec = (id, b) => cat([id], u(b.length), b), T = { i: 0x7f, l: 0x7e, f: 0x7d, d: 0x7c, v: 0x7b };
const says = (n, g) => { let r; try { r = g(); } catch (e) { r = e.constructor.name + ':' + e.message.slice(0, 60); } print(n, r); };
const mod = (types, funcs, exp, extra = []) => new Uint8Array(cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat(u(types.length), ...types.map(([p, r]) => cat([0x60], u(p.length), [...p].map(c => T[c]), u(r.length), [...r].map(c => T[c]))))),
  sec(3, cat(u(funcs.length), ...funcs.map(f => u(f[0])))), extra, sec(7, cat(u(exp.length), ...exp.map(([n, i]) => [n.length, ...[...n].map(c => c.charCodeAt()), 0, ...u(i)]))), sec(10, cat(u(funcs.length), ...funcs.map(f => cat(u(f[1].length), f[1]))))));
const h = (a) => { let x = 7; for (const v of a) { const t = typeof v === 'bigint' ? Number(v & 0xffffffffn) : v * 8; x = Math.imul(x, 31) + (t | 0) | 0; } return a.length + ':' + x; };
for (const [n, pat] of [[20, 'ilfd'], [100, 'dlfi'], [1000, 'lifdiilf'], [999, 'fl'], [1000, 'vild'], [1000, 'fvl']]) {
  const t = Array.from({ length: n }, (_, i) => pat[i % pat.length]).join(''), noV = t.replaceAll('v', 'i');
  // 0: rot(t) -> t reversed order by value: gives back params as they came, each + 1. 1: calls 0 on constants-made values, twice; JS sees noV.
  const plus = c => ({ i: [0x41, 1, 0x6a], l: [0x42, 1, 0x7c], f: [0x43, 0, 0, 0x80, 0x3f, 0x92], d: [0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f, 0xa0], v: [0x41, 1, 0xfd, 0x11, 0xfd, 0xae, 1] })[c];
  const f0 = cat([0], ...[...t].map((c, i) => cat([0x20], u(i), plus(c))), [0x0b]);
  const f1 = cat([1, ...u(1), 0x7b], ...[...t].map((c, i) => cat([0x20], u(i), c === 'v' ? [0xfd, 0x11] : [])), [0x10, 0, 0x10, 0], cat(...['']), [0x10, 2, 0x0b]);
  const f2 = cat([0], ...[...t].map((c, i) => cat([0x20], u(i), c === 'v' ? [0xfd, 0x1b, i & 3] : [])), [0x0b]);
  const bytes = mod([[t, t], [noV, noV], [t, noV]], [[0, f0], [1, f1], [2, f2]], [['f', 1]]);
  says(n + pat, () => { const f = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.f; const a = [...noV].map((c, i) => c === 'l' ? BigInt(i) * 0x100000003n - 5n : c === 'i' ? i * 77777 | 0 : i * 1.5); const out = [h(f(...a))]; for (let i = 0; i < 3; i++) out.push(h(f(...a))); %WasmTierUpFunction(f); out.push(h(f(...a))); return out.join(' '); });
}
for (const n of [1000, 65520]) { const m = 500; // a br_table
  const body = cat([0], ...Array.from({ length: m + 1 }, () => [2, 0x40]), [0x20, 0, 0x0e], u(n), ...Array.from({ length: n + 1 }, (_, i) => u(i * 7 % m)), [0x0b], ...Array.from({ length: m }, (_, i) => cat([0x41], s32(i * 3), [0x0f, 0x0b])), [0x41, 0x7f, 0x0b]);
  says('br_table ' + n, () => { const f = new WebAssembly.Instance(new WebAssembly.Module(mod([['i', 'i']], [[0, body]], [['f', 0]]))).exports.f; const all = () => h([0, 1, 5, 499, 500, 501, n - 1, n, n + 1, -1, -2147483648].map(f)); const r = [all()]; %WasmTierUpFunction(f); r.push(all()); return r.join(' '); });
}
for (const [n, c] of [[49999, 'i'], [49999, 'v'], [30000, 'l'], [49000, 'f']]) { // locals, zero at first, each set and read
  const k = 300, at = i => u(1 + Math.floor(i * (n - 1) / k)), get = { i: [], v: [0xfd, 0x1b, 1], l: [0xa7], f: [0xa8] }[c], set = { i: [], v: [0xfd, 0x11], l: [0xac], f: [0xb2] }[c];
  const body = cat([1], u(n), [T[c]], [0x41, 0], ...Array.from({ length: k }, (_, i) => cat([0x20], at(i), get, [0x6a])), ...Array.from({ length: k }, (_, i) => cat([0x20, 0], s0(i), set, [0x21], at(i))), ...Array.from({ length: k }, (_, i) => cat([0x41, 31, 0x6c, 0x20], at(i), get, [0x6a])), [0x0b]);
  says('locals ' + n + c, () => { const f = new WebAssembly.Instance(new WebAssembly.Module(mod([['i', 'i']], [[0, body]], [['f', 0]]))).exports.f; const r = [f(5), f(6)]; %WasmTierUpFunction(f); r.push(f(5), f(7)); return r.join(' '); });
}
function s0(i) { return cat([0x41], s32(i * 5), [0x6a]); }
