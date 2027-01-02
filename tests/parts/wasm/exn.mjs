// Random functions full of exceptions, in the finished form (`try_table`, `throw_ref`, exnref in locals, blocks, loops, tables of branches) or the older one (`try`, `catch`, `rethrow`, `delegate`): what the test exn.js and the maker ../../fuzz/make-wasmexn.mjs share.
// module(seed) gives { bytes, count }, run(it, out) calls every function and says what came of it. The same seed gives the same module.
import { mod, u, s, get, set, tee, i32, cst, call, T } from './lib.mjs';
const TAGS = [['i32'], [], ['i64', 'f32', 'i32'], ['f64', 'v128'], ['extern'], ['extern'], ['i32', 'extern', 'f64']]; // 4 is WebAssembly.JSTag, 5 one of ours that JavaScript throws
const THROWN = [0, 0, 1, 2, 3]; // With a reference in it only JavaScript throws.
const I = { trace: 0, odd: 1, gc: 2, js: 3 }, IMPORTS = 4, NF = 7;
export function module (seed) {
  let x = seed * 2654435761 >>> 0 || 1; const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; }, P = (p) => rnd(1000) < p * 1000, one = (...l) => l[rnd(l.length)];
  const old = seed % 2 === 1, big = seed % 16 >= 14, types = [], T_ = (p, r) => { const k = JSON.stringify([p, r]); let i = types.findIndex((t) => t.k === k); if (i < 0) i = types.push({ k, p, r }) - 1; return i; };
  for (const [p, r] of [[['i32'], []], [['i32'], ['i32']], [[], []]]) T_(p, r); const tagTypes = TAGS.map((p) => T_(p, [])), F = T_(['i32', 'i32'], ['i32']), funcs = [];
  const bt = (p, r) => !p.length && !r.length ? [0x40] : !p.length && r.length === 1 ? [T[r[0]]] : s(T_(p, r));
  for (let n = 0; n < NF; n++) {
    // Locals: 0 1 parameters, then numbers, exceptions, references, counters of loops.
    const L = { i: [0, 1, 2, 3], l: 4, f: 5, d: 6, v: 7, e: [8, 9, 10], r: [11, 12], n: 13 }, locals = ['i32', 'i32', 'i64', 'f32', 'f64', 'v128', ...(old ? ['i32', 'i32', 'i32'] : ['exn', 'exn', 'exn']), 'extern', 'extern', ...Array(6).fill('i32')]; let loops = 0, fuel = big ? 260 : 45 + rnd(60);
    const labels = [{ r: ['i32'], kind: 'function' }], inside = (l, f) => { labels.push(l); const b = f(); labels.pop(); return b; }, depth = (i) => labels.length - 1 - i;
    const ex = (d = 2) => { const r = rnd(d > 0 ? 12 : 4); return r < 3 ? get(one(...L.i)) : r === 3 ? i32(one(0, 1, -1, 7, 255, rnd(1e6))) : r === 4 && n ? [ex(d - 1), ex(d - 1), call(IMPORTS + rnd(n))] : r === 5 ? [ex(d - 1), 0x45] : r === 6 && !old ? [get(one(...L.e)), 0xd1] : r === 7 ? [get(one(...L.r)), 0xd1] : r === 8 ? [ex(d - 1), i32(1 + rnd(9)), one(0x6d, 0x6f, 0x70)] : r === 9 ? [get(L.d), 0xfc, 2] : r === 10 && !old && d > 1 ? tryTable(d, 'i32') : [ex(d - 1), ex(d - 1), one(0x6a, 0x6b, 0x6c, 0x73, 0x71)]; };
    const num = { i32: () => ex(1), i64: () => P(0.5) ? get(L.l) : [ex(0), 0xac], f32: () => P(0.5) ? get(L.f) : [ex(0), 0xb2], f64: () => P(0.5) ? get(L.d) : [ex(0), 0xb7], v128: () => P(0.5) ? get(L.v) : [ex(0), 0xfd, 17], extern: () => P(0.3) ? [0xd0, T.extern] : get(one(...L.r)), exn: () => P(0.1) ? [0xd0, T.exn] : get(one(...L.e)) };
    const into = { i32: () => set(one(...L.i)), i64: () => set(L.l), f32: () => set(L.f), f64: () => set(L.d), v128: () => set(L.v), extern: () => set(one(...L.r)), exn: () => P(0.2) ? [set(L.e[0]), get(L.e[0]), tee(L.e[1]), 0x1a] : set(one(...L.e)) }, keep = (l) => [...l].reverse().map((t) => into[t]());
    const throwing = () => { const t = one(...THROWN); return [TAGS[t].map((p) => num[p]()), 8, u(t)]; };
    const stms = (k, d) => { const b = []; for (let i = 0; i < k && fuel > 0; i++) b.push(stm(d)); return b; }, when = (c, b) => [c, 0x04, 0x40, inside({ r: [], kind: 'if' }, b), 0x0b];
    // A branch out of here, with what its label wants.
    const br = () => { const i = rnd(labels.length), l = labels[i], want = l.kind === 'loop' ? l.p : l.r; if (l.kind === 'loop') return [];
      return P(0.5) ? when(ex(1), () => [want.map((t) => num[t]()), 0x0c, u(depth(i))]) : [want.map((t) => num[t]()), ex(1), 0x0d, u(depth(i)), keep(want)]; };
    // The clauses of a try_table lie in blocks of their own, one in the other.
    const tryTable = (d, result) => { fuel -= 6; const clauses = Array.from({ length: 1 + rnd(3) }, () => { const kind = rnd(4), tag = rnd(TAGS.length); return { kind, tag, r: [...(kind < 2 ? TAGS[tag] : []), ...(kind & 1 ? ['exn'] : [])] }; }), all = clauses.findIndex((c) => c.kind > 1); if (all >= 0) clauses.length = all + 1;
      const r = result === 'none' ? [] : [result], up = labels.length, p = P(0.2) ? [one('i32', 'exn')] : []; labels.push({ r, kind: 'block' }); clauses.forEach((c) => labels.push({ r: c.r, kind: 'block' }));
      const head = [clauses.map((c) => c), 0]; let b = [p.map((t) => num[t]()), 0x1f, bt(p, r), u(clauses.length), clauses.map((c, i) => [c.kind, c.kind < 2 ? u(c.tag) : [], u(clauses.length - 1 - i)]), inside({ r, kind: 'try' }, () => [keep(p), stms(1 + rnd(3), d - 1), P(0.3) ? throwing() : r.map((t) => num[t]())]), 0x0b, 0x0c, u(clauses.length)];
      for (let i = clauses.length - 1; i >= 0; i--) { const c = clauses[i]; labels.length = up + 1 + i; b = [0x02, bt([], c.r), b, 0x0b, keep(c.r), stms(rnd(3), d - 1), r.map((t) => num[t]()), i ? [0x0c, u(i)] : []]; }
      labels.length = up; return [0x02, bt([], r), b, 0x0b]; };
    const oldTry = (d, result) => { fuel -= 5; const r = result === 'none' ? [] : [result], own = labels.length, l = { r, kind: 'try' }, b = [0x06, bt([], r), inside(l, () => [stms(1 + rnd(3), d - 1), P(0.3) ? throwing() : r.map((t) => num[t]())])];
      if (P(0.25)) { const around = []; labels.forEach((x, i) => { if (x.kind === 'try' || i === 0 || P(0.2)) around.push(i); }); return [b, 0x18, u(labels.length - 1 - one(...around))]; }
      const handler = { r, kind: 'handler' }, body = () => [stms(rnd(3), d - 1), P(0.35) ? when(ex(1), () => { const c = []; labels.forEach((x, i) => x.kind === 'handler' && c.push(i)); return [9, u(depth(one(...c)))]; }) : [], r.map((t) => num[t]())];
      for (let k = rnd(3); k > 0; k--) { const t = rnd(TAGS.length); b.push(7, u(t), inside(handler, () => [keep(TAGS[t]), body()])); } if (P(0.6)) b.push(0x19, inside(handler, body)); return [b, 0x0b]; };
    const stm = (d) => { fuel--; const r = rnd(d > 0 ? 24 : 8);
      if (r < 2) return [ex(), into.i32()]; if (r === 2) return [ex(1), call(I.trace)]; if (r === 3) return [ex(1), call(P(0.4) ? I.gc : I.trace)]; if (r === 4) return [ex(1), call(I.js), into.i32()]; if (r === 5) return when([ex(1), i32(1 + rnd(3)), 0x71], throwing);
      if (r === 6) { const t = one('i64', 'f32', 'f64', 'v128', 'extern'); return [num[t](), into[t]()]; } if (r === 7) return n ? [ex(1), ex(1), call(IMPORTS + rnd(n)), into.i32()] : br();
      if (r < 10) return br(); if (r === 10) return [ex(1), 0x04, bt([], []), inside({ r: [], kind: 'if' }, () => stms(1 + rnd(2), d - 1)), 0x05, inside({ r: [], kind: 'if' }, () => stms(1 + rnd(2), d - 1)), 0x0b];
      if (r === 11 && loops < 6) { const c = L.n + loops++, p = old || P(0.4) ? [] : [one('exn', 'extern', 'i32')]; return [i32(1 + rnd(4)), set(c), p.map((t) => num[t]()), 0x03, bt(p, []), inside({ p, r: [], kind: 'loop' }, () => [keep(p), stms(1 + rnd(3), d - 1), p.map((t) => num[t]()), get(c), i32(1), 0x6b, tee(c), 0x0d, 0, keep(p)]), 0x0b]; }
      if (r === 12) { const t = one('i32', 'extern', old ? 'f64' : 'exn', 'i64'); return [0x02, bt([], [t]), inside({ r: [t], kind: 'block' }, () => [stms(1 + rnd(2), d - 1), num[t]()]), 0x0b, into[t]()]; }
      if (r === 13) { const t = one('none', 'i32', old ? 'extern' : 'exn'), w = t === 'none' ? [] : [t]; return [0x02, bt([], w), inside({ r: w, kind: 'block' }, () => [0x02, bt([], w), inside({ r: w, kind: 'block' }, () => [w.map((q) => num[q]()), ex(1), 0x0e, 2, 0, 1, 0]), 0x0b, keep(w), stms(1, d - 1), w.map((q) => num[q]())]), 0x0b, keep(w)]; }
      if (r === 14) { const t = one('extern', old ? 'extern' : 'exn'); return [num[t](), num[t](), ex(1), 0x1c, 1, T[t], into[t]()]; }
      if (r === 15 && !old) return when([get(L.e[0]), 0xd1, ...(P(0.8) ? [0x45] : [])], () => [get(L.e[0]), 0x0a]); if (r === 16) return when([ex(1), i32(31), 0x71, 0x45], () => [0x00]);
      const t = one('none', 'none', 'i32', 'f64', 'extern', old ? 'i64' : 'exn'); return [old ? oldTry(d, t) : tryTable(d, t), t === 'none' ? [] : into[t]()]; };
    funcs.push({ t: F, l: locals, b: [stms(big ? 30 : 5, big ? 6 : 4), get(2), get(3), 0x73], x: 'f' + n }); }
  const str = (t) => [t], fn = (t) => u(t);
  return { bytes: mod({ types: types.map(({ p, r }) => ({ p, r })), imports: [['m', 'trace', 0, fn(0)], ['m', 'odd', 0, fn(1)], ['m', 'gc', 0, fn(0)], ['m', 'js', 0, fn(1)], ...TAGS.map((_, i) => ['m', 'tag' + i, 4, [0, ...u(tagTypes[i])]])], funcs: funcs.map((f) => ({ ...f })), exports: [] }), count: NF };
}
export function run ({ bytes, count }, out, { collect = () => {}, waits = false } = {}) {
  const W = WebAssembly, tags = TAGS.map((p, i) => i === 4 ? W.JSTag : new W.Tag({ parameters: p.map((t) => t === 'extern' ? 'externref' : t) })), seen = []; let left = 0, deep = 0, exports, calls = 0;
  const thing = { name: 'thing' }, tell = (v) => typeof v === 'bigint' ? v + 'n' : v === null ? 'null' : v === thing ? 'thing' : v instanceof Error ? v.name + ':' + v.message : v instanceof W.Exception ? 'an exception' : Object.is(v, -0) ? '-0' : typeof v === 'object' ? 'object' : String(v);
  const m = { trace: (v) => { if (seen.push(v) > 400) seen.length = 200; if (--left < 0) throw new Error('enough'); }, odd: (v) => v & 1, gc: (v) => { if (--left < 0) throw new Error('enough'); if (calls++ % 5 === 0) collect(v); },
    js: (v) => { if (--left < 0) throw new Error('enough'); switch (v & 15) { case 0: throw thing; case 1: throw new RangeError('from ' + (v & 255)); case 2: throw null; case 3: throw v; case 4: throw new W.Exception(tags[5], [thing]); case 5: throw new W.Exception(tags[6], [v, thing, v / 3]); case 6: throw new W.Exception(tags[2], [BigInt(v) << 31n, 0.5, v]); case 7: throw new W.Exception(tags[0], [v]);
      case 8: case 9: if (deep < 2) { deep++; try { return exports['f' + (v >>> 4) % count](v >> 3, v & 7); } finally { deep--; } } } return v ^ 0x55; } }; TAGS.forEach((_, i) => { m['tag' + i] = tags[i]; });
  if (waits) for (const k of ['trace', 'gc', 'js']) { const f = m[k]; m[k] = new W.Suspending(async (v) => { if (v & 1) await 0; return f(v); }); }
  exports = new W.Instance(new W.Module(bytes), { m }).exports;
  const say = (name, r) => out(`${name} ${r} | ${seen.splice(0).join(' ')}`), what = (e) => { if (!(e instanceof W.Exception)) return 'threw ' + tell(e); const i = tags.findIndex((t) => t !== W.JSTag && e.is(t)); return `threw ${i}(${TAGS[i].map((t, k) => { if (t === 'v128') return 'v'; return tell(e.getArg(tags[i], k)); })})`; };
  const all = []; for (let f = 0; f < count; f++) for (const [a, b] of [[0, 0], [1, 2], [-1, 7], [0x12345, 3], [6, -100]]) all.push([f, a, b]);
  if (waits) return all.reduce((p, [f, a, b]) => p.then(async () => { left = 60; try { say(`f${f}(${a},${b})`, await W.promising(exports['f' + f])(a, b)); } catch (e) { say(`f${f}(${a},${b})`, what(e)); } }), Promise.resolve());
  for (const [f, a, b] of all) { left = 60; let r; try { r = exports['f' + f](a, b); } catch (e) { r = what(e); } say(`f${f}(${a},${b})`, r); }
}
