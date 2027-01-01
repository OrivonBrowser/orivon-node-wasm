// Flags: --allow-natives-syntax
// Tiers: turbofan turbolev alwaysturbofan alwaysturbolev deoptturbofan osr maglev
// Limit: 240
// Written by make.mjs.

const only = (globalThis.arguments || [])[0];
let S = 1; const rnd = (n) => { S = (Math.imul(S, 1103515245) + 12345) >>> 0; return (S >>> 8) % n; }, pick = (l) => l[rnd(l.length)];
const F = new Float64Array(1), W = new Uint32Array(F.buffer);
const show = (v) => typeof v === 'number' ? (Object.is(v, -0) ? '-0' : String(v)) : typeof v === 'bigint' ? v + 'n' : typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? '[' + v.map(show).join() + ']' : String(v);
class Hash { constructor () { this.a = 0x811c9dc5; this.n = 0; this.all = []; }
  add (v) { const s = show(v); this.n++; if (only !== undefined) this.all.push(s); for (let i = 0; i < s.length; i++) this.a = Math.imul(this.a ^ s.charCodeAt(i), 0x01000193) >>> 0; this.a = Math.imul(this.a ^ 10, 0x01000193) >>> 0; }
  toString () { return this.n + ':' + this.a.toString(16); } }
%NeverOptimizeFunction(show);
const tell = (name, source, h, args) => { if (only === undefined) print(name + ' ' + source.replace(/\s+/g, ' ').slice(0, 240) + ' => ' + h); else if (only === name) { print(source); h.all.forEach((s, i) => print((args ? args(i) + ' -> ' : '') + s)); } };
const optimized = (f) => (%GetOptimizationStatus(f) & 8) !== 0;
// Runs a function made from text over all calls, optimized: one that lost its code is made and optimized anew, at most `again` times.
function run (name, source, calls, warm = calls, again = 4, as = (x) => x) { if (only !== undefined && only !== name) return; const h = new Hash(); let f, left = again;
  const fresh = () => { f = (0, eval)('(' + source + ')'); %PrepareFunctionForOptimization(f); for (let k = 0; k < 2; k++) for (const c of warm) { try { f(...c); } catch {} } %OptimizeFunctionOnNextCall(f); };
  fresh(); for (const c of calls) { let r; globalThis.reset?.(); try { r = f(...c); } catch (e) { r = String(e); } h.add(as(r)); if (left > 0 && !optimized(f)) { left--; fresh(); } }
  tell(name, source, h, (i) => show(calls[i])); }
S = 14002; const BI = new BigInt64Array([3n, -5n, 2n ** 62n, -(2n ** 63n)]), id = (x) => x; %NeverOptimizeFunction(id); const boom = (x) => { if (x % 5 === 4) throw x; return x; };
const VARS = { i: 'i32', j: 'i32', d: 'f64', e: 'f64', b: 'big', c: 'big', u: 'u32', s: 'any' };
const expr = (t) => t === 'i32' ? pick(['(i + 1) | 0', '(j ^ i) | 0', '(i * 3) | 0', 'n & 7', '(u >> 3) | 0', '(d * 2) | 0', 'j', 'Number(b & 15n) | 0', 'i - j | 0']) : t === 'f64' ? pick(['d + 0.5', 'e * 0.75', 'i / 4', 'e - d', 'Math.max(d, e)', 'u + 0.25', 'Math.fround(d)', 'd', '-e']) : t === 'big' ? pick(['BigInt.asIntN(64, b + 1n)', 'BigInt.asIntN(64, c * 3n)', 'BI[i & 3]', 'BigInt.asIntN(64, b ^ c)', 'c', 'BigInt.asIntN(64, BigInt(i) - b)']) : t === 'u32' ? pick(['(u + 7) >>> 0', '(i >>> 1) >>> 0', '(u ^ j) >>> 0']) : pick(['id(i)', 's', '[i]', 'null', 'd', "'x'"]);
const cond = () => pick(['i & 1', 'j < i', 'd > e', 'b < c', '(n + i) % 3 === 0', 'u > 5', 'e !== e', 'b === c', 'n', '!(j & 2)', 'd <= 3.5', '(i & 3) && d < e']); let labels = [], uid = 0, room = 0;
const set = () => { const v = pick(Object.keys(VARS)); return `${v} = ${expr(VARS[v])};`; };
const leave = () => { const l = labels.length ? pick(labels) : null; const k = rnd(8); return l && k < 3 ? `if (${cond()}) ${l.loop && rnd(2) ? 'continue' : 'break'} ${l.name};` : k === 3 ? `if (${cond()}) return out([i, j, d, e, b, c, u, s]);` : k === 4 ? `if (${cond()}) throw i;` : `s = yield out([i, d, b]);`; };
const block = (deep, n) => Array.from({ length: n }, () => stmt(deep)).join(' ');
const stmt = (deep) => { if (--room < 0 || deep > 5) return set(); const k = rnd(14), name = 'L' + uid++, q = 'q' + uid; if (k < 5) return set(); if (k < 7) return leave();
  if (k === 7) return `if (${cond()}) { ${block(deep + 1, 1 + rnd(3))} } ${rnd(2) ? `else { ${block(deep + 1, 1 + rnd(2))} }` : ''}`;
  const inside = (loop, make) => { labels.push({ name, loop }); const r = make(); labels.pop(); return r; };
  if (k < 10) return inside(true, () => `${name}: for (let ${q} = 0; ${q} < ${2 + rnd(3)} && fuel-- > 0; ${q}++) { ${block(deep + 1, 1 + rnd(4))} }`); if (k === 10) return inside(true, () => `let ${q} = 3; ${name}: do { ${block(deep + 1, 1 + rnd(3))} } while (--${q} && fuel-- > 0);`);
  if (k === 11) return inside(false, () => `${name}: switch (${pick(['i & 7', 'j & 3', 'n', '(i + j) & 15'])}) { ${Array.from({ length: 2 + rnd(9) }, (_, x) => `${rnd(6) ? `case ${x}:` : `case ${x * 5 + 3}:`} ${block(deep + 1, rnd(3))} ${rnd(2) ? 'break;' : ''}`).filter((x, y, l) => l.findIndex((z) => z.slice(0, 8) === x.slice(0, 8)) === y).join(' ')} }`);
  if (k === 12) return `try { ${block(deep + 1, 1 + rnd(3))} } catch (x${uid}) { ${set()} ${block(deep + 1, rnd(2))} } ${rnd(2) ? `finally { ${block(deep + 1, 1 + rnd(2))} }` : ''}`; return inside(false, () => `${name}: { ${block(deep + 1, 1 + rnd(4))} }`); };
const out = (l) => l; for (let k = 0; k < 260; k++) { labels = []; uid = 0; room = 14 + rnd(50); const body = block(0, 3 + rnd(6)), source = `function* f(n) { let fuel = 60, i = n, j = 3, d = n * 0.5, e = 1.25, b = 7n, c = BI[n & 3], u = n >>> 0, s = 'x'; ${body} return out([i, j, d, e, b, c, u, s]); }`;
  const name = 'g' + k; if (only !== undefined && only !== name) continue; const h = new Hash(); let f; const once = (n) => { const r = []; try { const it = f(n); for (let q = 0; q < 12; q++) { const x = q === 9 && n & 1 ? it.return(5) : q === 7 && n === 2 ? it.throw(1) : it.next(q); r.push(x.value); if (x.done) break; } } catch (x) { r.push('thrown ' + show(x)); } return r; };
  const fresh = () => { f = (0, eval)('(' + source + ')'); %PrepareFunctionForOptimization(f); for (let q = 0; q < 4; q++) once(q); %OptimizeFunctionOnNextCall(f); }; fresh(); let left = 5; for (let n = 0; n < 24; n++) { h.add(once(n)); if (left && !optimized(f)) { left--; fresh(); } } tell(name, source, h); }
