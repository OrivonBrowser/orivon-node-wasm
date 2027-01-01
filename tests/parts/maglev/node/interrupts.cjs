// node --allow-natives-syntax --expose-gc irq.cjs [ms]: another thread has this one deoptimise its functions, collect, or make garbage at whatever check of the stack comes next: a function's entry, a loop's end, a builtin.
const { Worker } = require('node:worker_threads');
const ms = +(process.argv[2] ?? 8000);
let bad = 0, calls = 0, hits = 0, why = new Map();
const wrong = (w) => { bad++; why.set(w, (why.get(w) ?? 0) + 1); };
const fs = {};
globalThis.act = (k) => { hits++; const l = Object.values(fs); if (k % 3 !== 2) for (const f of l) %DeoptimizeFunction(f); if (k % 5 === 0) gc({ type: 'minor' }); if (k % 7 === 0) { globalThis.junk = []; for (let i = 0; i < 200; i++) junk.push({ i, d: i + 0.5 }); } if (k % 37 === 0) gc(); return 0; };
fs.leaf = function leaf(a, b, c) { return a + b * 0.5 + (c === undefined ? 0 : c); };
fs.C = function C(x, y) { this.x = x; this.t = new.target; this.y = y + 0.25; this.n = arguments.length; };
fs.D = class D extends fs.C { q = 7.5; constructor(x, ...r) { super(x, r[0]); this.r = r.length; } };
fs.args = function args(a) { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s + a; };
fs.loop = function loop(n, d) { let x = d, y = -0, z = 1, o = { p: d, q: n }, h = [1.5, , 2.5]; let u; for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { x += 0.5; z = (z * 3 + j) | 0; u = h[j]; o.p += 1; } y = -y; } return [x, y, z, o.p, o.q, u, n]; };
fs.rec = function rec(n, d) { const o = { n, d, s: 's' + (n & 3) }; const r = n === 0 ? 0 : rec(n - 1, d + 0.5); if (o.n !== n || o.d !== d || o.s !== 's' + (n & 3)) wrong('rec'); return r + d; };
fs.tries = function tries(n, d) { let x = d, k = 0; for (let i = 0; i < n; i++) { try { if (i % 3 === 0) throw x; x += 0.25; } catch (e) { if (e !== x) wrong('catch'); k++; x -= 0.125; } finally { k += 2; } } return x + k; };
fs.top = function top(i) { const d = i * 0.5 + 0.25, s = 'v' + (i & 7), o = { d, s, in: { i } };
  const a = fs.leaf(d, i, 1), a2 = fs.leaf(d, i); if (a !== d + i * 0.5 + 1 || a2 !== d + i * 0.5) wrong('leaf');
  const c = new fs.C(d, i); if (c.x !== d || c.t !== fs.C || c.y !== i + 0.25 || c.n !== 2) wrong('C');
  const e = new fs.D(s, d, i); if (e.x !== s || e.t !== fs.D || e.y !== d + 0.25 || e.q !== 7.5 || e.r !== 2) wrong('D');
  if (fs.args(d, 1, 2, 3.5) !== d + 6.5 + d) wrong('args'); if (!Number.isNaN(fs.args())) wrong('args0');
  const [x, y, z, p, q, u, n] = fs.loop(5, d); if (x !== d + 7.5 || !Object.is(y, 0) || z !== Z || p !== d + 15 || q !== 5 || u !== 2.5 || n !== 5) wrong('loop');
  if (fs.rec(6, d) !== 7 * d + 0.5 * 21) wrong('rec sum'); if (fs.tries(7, d) !== d + 4 * 0.25 - 3 * 0.125 + 17) wrong('tries');
  const m = [d, i, s].map((v, k) => [v, k, d]); if (m[2][0] !== s || m[1][2] !== d) wrong('map');
  if (o.d !== d || o.s !== s || o.in.i !== i || s !== 'v' + (i & 7)) wrong('top'); calls++; };
let Z = 1; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) Z = (Z * 3 + j) | 0;
const w = new Worker(`const { Session } = require('node:inspector'); const s = new Session(); s.connectToMainThread(); let k = 0, waiting = 0;
const go = () => { while (waiting < 3) { waiting++; s.post('Runtime.evaluate', { expression: 'act(' + k++ + ')' }, () => { waiting--; }); } setTimeout(go, k % 3); }; go();`, { eval: true });
w.on('error', (e) => { console.log('worker ' + e); process.exit(2); });
w.on('online', () => { const from = Date.now(); let i = 0; while (Date.now() - from < ms) { for (let k = 0; k < 200; k++) fs.top(i++ & 0xffff); }
  console.log(`${calls} calls, ${hits} interrupts, ${bad} wrong ${[...why].join(' ')}`); process.exit(bad ? 1 : 0); });
