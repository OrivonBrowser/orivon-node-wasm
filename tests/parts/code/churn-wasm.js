// Flags: --allow-natives-syntax --expose-gc
// Tiers: default, liftoff, wasmturbo, direct, nodirect
// Limit: 300
// Modules of WebAssembly are made, linked to others through imports and a table, called from JavaScript and from a Worker, tiered up, flushed and dropped, many times over, small ones and ones of over 4 KB:
// their code takes and gives back the numbers of the code tables, and the memory in which it lies, while functions of others that hold on to them are called.
const text = `
const u = (n) => { const r = []; do { r.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const s = (n) => { const r = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && (b & 64))) { r.push(b); return r; } r.push(b | 128); } };
const sect = (id, body) => [id, ...u(body.length), ...body], str = (t) => [t.length, ...[...t].map((c) => c.charCodeAt(0))], vec = (l) => [...u(l.length), ...l.flat()];
// Function i of n: a * (k + i) + b, then, for each third, what the import gives of it, and for each fifth a call through the table of the function before.
function make(n, k) { const T = 0x7f, F = [], C = [];
  for (let i = 0; i < n; i++) { F.push([0]); const c = [0, 0x20, 0, 0x41, ...s(k + i), 0x6c, 0x20, 1, 0x6a]; if (i % 3 === 1) c.push(0x20, 1, 0x10, 0); if (i % 5 === 4) c.push(0x20, 1, 0x41, ...s(i - 1), 0x11, 0, 0);
    // A loop, so that it gets hot, and a load of what it stored.
    c.push(0x21, 0, 0x41, 16, 0x20, 0, 0x36, 2, 0, 0x03, 0x40, 0x20, 1, 0x41, 7, 0x4a, 0x04, 0x40, 0x20, 1, 0x41, 1, 0x6b, 0x21, 1, 0x0c, 1, 0x0b, 0x0b, 0x41, 16, 0x28, 2, 0, 0x20, 1, 0x73, 0x0b); C.push([...u(c.length), ...c]); }
  return new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sect(1, vec([[0x60, 2, T, T, 1, T]])), ...sect(2, vec([[...str('m'), ...str('f'), 0, 0]])), ...sect(3, vec(F)), ...sect(4, [1, 0x70, 0, ...u(n)]), ...sect(5, [1, 0, 1]),
    ...sect(7, vec([[...str('t'), 1, 0], ...Array.from({ length: n }, (_, i) => [...str('f' + i), 0, ...u(i + 1)])])), ...sect(9, [1, 0, 0x41, 0, 0x0b, ...vec(Array.from({ length: n }, (_, i) => u(i + 1)))]), ...sect(10, vec(C))]); }
const model = (k, outer) => { const f = (i, a, b) => { let r = (Math.imul(a, k + i) + b) | 0; if (i % 3 === 1) r = outer(r, b) | 0; if (i % 5 === 4) r = f(i - 1, r, b); while (b > 7) b--; return r ^ b; }; return f; };
let seed = 5; const R = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) | 0, (seed >>> 16) % n);`;
(0, eval)(text + '\nObject.assign(globalThis, { make, model, R });');
let wrong = 0, sum = 0, calls = 0; const kept = [];
const test = (o) => { for (let k = 0; k < 6; k++) { const i = R(o.n), a = R(2000) - 1000, b = R(40), x = o.i.exports['f' + i](a, b), y = o.f(i, a, b); calls++; if (x !== y && wrong++ < 5) print('wrong', o.n, o.k, i, a, b, x, y); sum = (sum + (x & 0xffff)) | 0; } };
const worker = new Worker(text + `onmessage = (e) => { const [module, n, k, tries] = e.data; const outer = (a, b) => (a ^ b) + 1, i = new WebAssembly.Instance(module, { m: { f: outer } }), f = model(k, outer); let bad = 0; for (let t = 0; t < tries; t++) { const j = R(n), a = R(999), b = R(30); if (i.exports['f' + j](a, b) !== f(j, a, b)) bad++; } postMessage([n, k, bad]); };`, { type: 'string' });
for (let round = 0; round < 60; round++) { const n = round % 3 === 0 ? 260 : 5 + R(30), k = R(5000), module = new WebAssembly.Module(make(n, k));
  // The import is JavaScript, or a function of an instance that only this one keeps.
  const from = kept.length && R(2) ? kept[R(kept.length)] : null, j = from ? R(from.n) : 0, outer = from ? (a, b) => from.f(j, a, b) : (a, b) => (a * 3 - b) | 0;
  const o = { n, k, i: new WebAssembly.Instance(module, { m: { f: from ? from.i.exports['f' + j] : outer } }), f: model(k, outer) }; test(o); kept.push(o);
  if (round % 4 === 1) { worker.postMessage([module, n, k, 300]); const w = worker.getMessage(); if (w[2]) { wrong++; print('worker', w); } }
  if (round % 7 === 3) %FlushLiftoffCode(); if (round % 5 === 2) for (let t = 0; t < 400; t++) o.i.exports.f1(t, 5); if (round % 6 === 5) gc(); if (kept.length > 8) kept.splice(R(8), 1 + R(3)); for (const e of kept) test(e); }
worker.terminate(); print(calls, wrong, sum);
