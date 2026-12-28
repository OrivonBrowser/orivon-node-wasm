// Beside the limits: parameters and locals up to the last that a function may have, with memory and globals, which V8's translation keeps in locals of its own; and many locals with thousands of blocks, whose frame has to fit.
const u = n => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const s32 = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const cat = (...l) => { const o = []; for (const a of l) for (const b of a) o.push(b); return o; };
const sec = (id, b) => cat([id], u(b.length), b), T = { i: 0x7f, l: 0x7e, f: 0x7d, d: 0x7c, v: 0x7b };
const says = (n, g) => { let r; try { r = g(); } catch (e) { r = e.constructor.name + ':' + e.message.slice(0, 60); } print(n, r); };
const mod = (types, funcs, exp, extra = []) => new Uint8Array(cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat(u(types.length), ...types.map(([p, r]) => cat([0x60], u(p.length), [...p].map(c => T[c]), u(r.length), [...r].map(c => T[c]))))),
  sec(3, cat(u(funcs.length), ...funcs.map(f => u(f[0])))), extra, sec(7, cat(u(exp.length), ...exp.map(([n, i]) => [n.length, ...[...n].map(c => c.charCodeAt()), 0, ...u(i)]))), sec(10, cat(u(funcs.length), ...funcs.map(f => cat(u(f[1].length), f[1]))))));
const h = (a) => { let x = 7; for (const v of a) { const t = typeof v === 'bigint' ? Number(v & 0xffffffffn) : v * 8; x = Math.imul(x, 31) + (t | 0) | 0; } return a.length + ':' + x; };
const mem = cat(sec(5, [1, 0, 1]), sec(6, [2, 0x7f, 1, 0x41, 5, 0x0b, 0x7e, 1, 0x42, 5, 0x0b]));
for (let n = 990; n <= 1000; n++) { const t = 'id'.repeat(500).slice(0, n); // calls itself once with memory, a global and a result of each parameter
  const body = cat([0], [0x23, 0, 0x04, 0x40, 0x23, 0, 0x41, 1, 0x6b, 0x24, 0], ...[...t].map((c, i) => [0x20, ...u(i)]), [0x10, 0], ...[...t].map(() => [0x1a]), [0x0b], [0x41, 4, 0x20, 0, 0x36, 2, 0], ...[...t].map((c, i) => i ? [0x20, ...u(i)] : [0x41, 0, 0x28, 2, 4]), [0x0b]);
  says('params ' + n, () => { const f = new WebAssembly.Instance(new WebAssembly.Module(mod([[t, t]], [[0, body]], [['f', 0]], mem))).exports.f; const a = Array.from({ length: n }, (_, i) => i * 3); const o = [h(f(...a)), h(f(...a))]; %WasmTierUpFunction(f); o.push(h(f(...a))); return o.join(' '); }); }
for (let n = 49985; n <= 49999; n += 2) for (const q of [0, 3000]) { // loops and conditions, memory, globals, calls
  const one = [0x02, 0x40, 0x20, 0, 0x0d, 0, 0x20, 1, 0x28, 2, 8, 0x21, 2, 0x0b], loop = [0x03, 0x40, 0x20, 1, 0x41, 1, 0x6a, 0x22, 1, 0x41, 9, 0x48, 0x0d, 0, 0x0b];
  const body = cat([1], u(n), [0x7f], loop, [0x23, 1, 0x42, 3, 0x7c, 0x24, 1], ...Array(q).fill(one), [0x41, 0, 0x20, 1, 0x36, 2, 0, 0x41, 0, 0x28, 2, 0, 0x20], u(n), [0x6a, 0x0b]);
  says('locals ' + n + ' ' + q, () => { const f = new WebAssembly.Instance(new WebAssembly.Module(mod([['i', 'i']], [[0, body]], [['f', 0]], mem))).exports.f; const o = [f(0), f(1)]; %WasmTierUpFunction(f); o.push(f(0), f(1)); return o.join(); }); }
