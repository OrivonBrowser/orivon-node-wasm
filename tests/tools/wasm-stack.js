// Where a trap, a throw of an import and a pause are said to be in WebAssembly of a module that goes to the engine nearly as it came (patch 1080): function, offset, and the frames above.
const leb = (n) => { const o = []; do { let b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
const sec = (id, body) => [id, ...leb(body.length), ...body];
const str = (s) => [s.length, ...[...s].map((c) => c.charCodeAt(0))];
const i32 = (v) => [0x41, ...(v >= 0 && v < 64 ? [v] : sleb(v))];
function sleb(v) { const o = []; for (;;) { const b = v & 127; v >>= 7; if ((v === 0 && !(b & 64)) || (v === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } }
// Each case is the code of f(x) after its first instruction; every one traps or calls out for some x.
const cases = {
  unreachable: [0x20, 0, 0x04, 0x40, 0x00, 0x0b, ...i32(1)],
  divzero: [...i32(100), 0x20, 0, 0x6d], divover: [...i32(-2147483648), 0x20, 0, 0x6d], remu: [...i32(100), 0x20, 0, 0x70], rem64: [...i32(100), 0xac, 0x20, 0, 0xac, 0x81, 0xa7], div64: [...i32(100), 0xad, 0x20, 0, 0xad, 0x80, 0xa7],
  trunc: [0x20, 0, 0xb2, 0x43, 0, 0, 0x80, 0x4f, 0x94, 0xa8], trunc64: [0x20, 0, 0xb7, 0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x43, 0xa2, 0xb0, 0xa7],
  load: [0x20, 0, 0x28, 2, 0], load8: [0x20, 0, 0x2d, 0, 0xff, 0xff, 3], load64: [0x20, 0, 0x29, 3, 8, 0xa7], store: [0x20, 0, ...i32(1), 0x36, 2, 0, ...i32(1)], fill: [0x20, 0, ...i32(1), ...i32(100), 0xfc, 11, 0, ...i32(1)], copy: [0x20, 0, ...i32(0), ...i32(100), 0xfc, 10, 0, 0, ...i32(1)],
  vload: [0x20, 0, 0xfd, 0, 4, 0, 0xfd, 0x1b, 0], vlane: [0x20, 0, 0xfd, 0, 4, 0, 0x1a, ...i32(1)], atomic: [0x20, 0, 0xfe, 0x10, 2, 0], indirect: [0x20, 0, 0x20, 0, 0x11, 0, 0], import: [0x20, 0, 0x10, 0],
};
const names = Object.keys(cases), body = (code) => [...leb(code.length + 2), 0, ...code, 0x0b];
const funcs = names.map((n, i) => body(n === 'recurse' ? [] : cases[n]));
// g_i(x) calls f_i: the frame above. Then padding past 4 KB.
names.forEach((n, i) => funcs.push(body([0x01, 0x20, 0, 0x10, ...leb(1 + i), 0x41, 0, 0x6a])));
for (let p = 0; p < 20; p++) { const c = [0x20, 0]; for (let i = 0; i < 100; i++) c.push(0x41, i & 63, 0x6a); funcs.push(body(c)); }
const ex = names.map((n, i) => [...str(n), 0, ...leb(1 + names.length + i)]);
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7f]), ...sec(2, [1, ...str('m'), ...str('i'), 0, 0]), ...sec(3, [...leb(funcs.length), ...new Array(funcs.length).fill(0)]),
  ...sec(4, [1, 0x70, 0, 2]), ...sec(5, [1, 0, 1]), ...sec(7, [...leb(ex.length), ...ex.flat()]), ...sec(10, [...leb(funcs.length), ...funcs.flat()])]);
let stack = '';
const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { i: (x) => { if (x > 5) { stack = new Error('from import').stack; } if (x > 100) throw new Error('thrown'); return x; } } });
const bad = { unreachable: 1, divzero: 0, divover: -1, remu: 0, rem64: 0, div64: 0, trunc: 7, trunc64: 1, load: 65533, load8: 1, load64: 65521, store: 65534, fill: 65500, copy: 65500, vload: 65530, vlane: -1, atomic: 65536, indirect: 1, import: 200 };
const good = { divover: 1, divzero: 1, remu: 1, rem64: 1, div64: 1, unreachable: 0, trunc: 0, trunc64: 0 };
const clean = (s) => String(s).replace(/wasm:\/\/wasm\/[0-9a-f]+/g, 'w').replace(/\(.*\/(\.?[\w.-]+\.js)/g, '($1').split('\n').filter((l) => !l.includes('.js:')).join('|');
for (const round of [0, 1]) {
  for (const n of names) {
    for (let i = 0; i < 100; i++) try { inst.exports[n](good[n] ?? 4); } catch {}
    try { stack = ''; const r = inst.exports[n](bad[n]); print(n + ' returned ' + r + ' ' + clean(stack)); } catch (e) { print(n + ' ' + clean(e.stack)); }
  }
  stack = ''; inst.exports.import(9); print(clean(stack));
}
