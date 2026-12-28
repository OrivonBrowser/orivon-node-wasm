// Calls between two instances with a thousand parameters and results, to the end of the stack.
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
// two instances call each other with many parameters and results
for (const [n, c] of [[1000, 'l'], [1000, 'd'], [990, 'v'], [1000, 'i']]) {
  const t = c.repeat(n - 1), sig = ['i' + t, t], get = cat(...Array.from({ length: n - 1 }, (_, i) => cat([0x20], u(i + 1))));
  const body = cat([0, 0x20, 0, 0x41, 1, 0x6b], get, [0x10, 0, 0x0b]);
  const run = [0, ...cat([0x20, 0], ...Array.from({ length: n - 1 }, (_, i) => c === 'v' ? [0x41, 3, 0xfd, 0x11] : c === 'l' ? [0x42, 3] : c === 'd' ? [0x41, 3, 0xb7] : [0x41, 3]), [0x10, 1], rep(n - 1, [0x1a]), [0x0b])];
  const b = mod([sig, ['i', '']], [[0, body], [1, run]], [['f', 1], ['run', 2]], [], [cat(str('m'), str('f'), [0, 0])]);
  const T1 = new WebAssembly.Table({ element: 'anyfunc', initial: 1 });
  // the second reaches the first by a table
  const b2 = cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat([2], ty(sig), ty(['i', '']))), sec(2, cat([1], str('m'), str('t'), [1, 0x70, 0, 1])), sec(3, [1, 0]), sec(7, cat([1], str('f'), [0, 0])), sec(10, (() => { const f = cat([0, 0x20, 0], get, [0x41, 0, 0x11, 0, 0, 0x0b]); return cat([1], u(f.length), f); })()));
  says('wide ' + n + c, () => { const e2 = inst(b2, { m: { t: T1 } }), e = inst(b, { m: { f: e2.f } }); T1.set(0, e.f); try { e.run(5); return 'returned'; } catch (x) { return x.constructor.name; } });
}
