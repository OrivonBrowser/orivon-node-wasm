// Flags: --allow-natives-syntax --expose-gc
// Tiers: threads tiers turbolev default sparkplug
// Limit: 180
// Workers that compile, deoptimise, flush and collect the same source at once, while others are ended in the middle of it and new ones begin. Every one that ends by itself must answer the same.
const source = `
function work(seed) {
  let h = 0; const mix = (v) => { const s = String(v); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; };
  class P { constructor(x, y) { this.x = x; this.y = y; } get sum() { return this.x + this.y; } }
  class Q extends P { constructor(x, y, z) { super(x, y); this.z = z; } get sum() { return super.sum * this.z; } }
  for (let round = 0; round < 6; round++) {
    const f = new Function('o', 'n', 'let t = ' + round + '; for (let i = 0; i < n; i++) { t += o.sum; if (t > 1e9) t -= 1e9; } return t'), g = (a, i) => a[i] + a[i + 1], r = new RegExp('(a+)b' + round + '|c(?=d)', 'g');
    mix(f(new P(1, 2), 3000)); mix(f(new Q(1, 2, 0.5), 3000)); mix(f({ get sum() { return 'x'; } }, 5)); mix(f({ sum: 2n ** 70n > 1 ? 1 : 0 }, 3000));
    const ints = [1, 2, 3, 4, 5]; let t = 0; for (let i = 0; i < 4000; i++) t += g(ints, i % 4); mix(t); const d = [1.5, 2.5, , 4]; for (let i = 0; i < 2000; i++) t += g(d, i % 2 * 2) || 0; mix(t); mix(g(['a', 'b'], 0)); mix(g([1], 0));
    for (let i = 0; i < 60; i++) mix(('aab' + round + 'cd' + i).replace(r, (m, a) => '[' + m + a + ']')); mix(JSON.stringify([...'x'.repeat(50)].map((x, i) => ({ x, i }))));
    if (round % 2) gc(); else gc({ type: 'minor' }); const m = new Map(); for (let i = 0; i < 3000; i++) m.set('k' + i % 100, (m.get('k' + i % 100) || 0) + i); mix([...m.values()].join());
    let caught = 0; for (let i = 0; i < 500; i++) try { if (i % 50 === 49) null.x; caught += i; } catch (e) { caught += e.message.length; } mix(caught);
  }
  return h; }
onmessage = (e) => { for (let k = 0; k < e.data; k++) postMessage(work(k)); };`;
const make = (n) => { const w = new Worker(source, { type: 'string' }); w.postMessage(n); return w; };
const seen = new Set(); let answers = 0;
for (let turn = 0; turn < 4; turn++) {
  const stay = [make(3), make(3), make(3)], go = [make(100), make(100)];
  go[0].terminate(); seen.add(stay[0].getMessage()); answers++; const late = make(100); go[1].terminate();
  for (const w of stay) for (let k = w === stay[0] ? 1 : 0; k < 3; k++) { seen.add(w.getMessage()); answers++; if (k === 1) late.terminate(); }
  for (const w of stay) w.terminateAndWait(); }
print(answers, [...seen].join());
