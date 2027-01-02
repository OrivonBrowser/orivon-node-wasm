// Flags: --expose-gc
// Tiers: default liftoff wasmturbo
// Limit: 200
// Random programs over modules, instances, memories, buffers, tables, functions and iterators of Intl: each step makes, uses, passes on or lets go of one, a third with a collection in the middle of a call of C++.
// Arguments after --: the first seed and how many.
import('./lib.mjs').then(({ mod, u, get, set, i32, call, load, store, attempt }) => {
  const [first, count] = (globalThis.arguments ?? []).length ? [...globalThis.arguments].map(Number) : [1, 40];
  const types = [{ p: ['i32'], r: ['i32'] }, { p: [], r: [] }, { p: ['i32', 'i32'], r: [] }];
  const bytes = (seed, own) => mod({ types, imports: [['m', 'cb', 0, u(1)], ...(own ? [] : [['m', 'mem', 2, [1, 1, 12]]])], mems: own ? [[1, 1, 12]] : [], tables: [[0x70, 1, 3, 9]], elems: [[0, 0x41, 0, 0x0b, 2, ...u(1), ...u(3)]],
    funcs: [{ t: 0, l: ['i32', 'i32'], b: [3, 0x40, get(1), i32(4), 0x6c, load('i32'), get(2), 0x6a, set(2), call(0), get(1), i32(1), 0x6a, 0x22, 1, get(0), i32(15), 0x71, 0x49, 0x0d, 0, 0x0b, get(2), i32(seed), 0x6a], x: 'sum' },
      { t: 2, b: [get(0), i32(4), 0x6c, get(1), store('i32')], x: 'put' }, { t: 0, b: [call(0), get(0), 0x40, 0, call(0), 0x3f, 0, 0x6a], x: 'grow' }, { t: 0, b: [i32(1), get(0), i32(1), 0x71, 0x11, 0, 0], x: 'dyn' }],
    exports: [['t', 1, 0], ['mem', 2, 0]] });
  const cache = new Map(), code = (n, own) => { const k = n * 2 + own; if (!cache.has(k)) cache.set(k, bytes(n, own)); return cache.get(k); };
  for (let seed = first; seed < first + count; seed++) {
    let x = Math.imul(seed, 0x9e3779b1) >>> 0 || 1; const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
    const P = { mod: [], inst: [], mem: [], buf: [], tab: [], fun: [], seg: [], it: [] }, collect = () => { const k = rnd(9); if (k === 0) gc(); else if (k === 1) gc({ type: 'minor' }); }, drop = () => { const l = P[Object.keys(P)[rnd(8)]]; if (l.length) l.splice(rnd(l.length), 1); collect(); };
    const pick = (l) => l.length ? l[rnd(l.length)] : undefined, put = (l, v) => { if (l.length > 7) l.shift(); l.push(v); }, cb = () => { if (rnd(5) === 0) drop(); }, num = (n) => ({ valueOf() { drop(); return n; }, toString() { drop(); return String(n); } }); let h = 0; const say = (v) => { for (const c of `${v}`) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; };
    const steps = [() => put(P.mod, [new WebAssembly.Module(code(rnd(20), rnd(2)))]), () => put(P.mem, new WebAssembly.Memory({ get initial() { drop(); return 1; }, get maximum() { drop(); return 12; } })),
      () => { const m = pick(P.mod); if (m) put(P.inst, new WebAssembly.Instance(m[0], { get m() { m.length && drop(); return { cb, get mem() { drop(); return pick(P.mem) ?? new WebAssembly.Memory({ initial: 1, maximum: 12 }); } }; } })); },
      () => { const i = pick(P.inst); if (i) { put(P.mem, i.exports.mem); put(P.tab, i.exports.t); } }, () => { const i = pick(P.inst); if (i) put(P.fun, i.exports.sum); }, () => { const t = pick(P.tab); if (t) { const f = t.get(num(rnd(t.length))); if (f) put(P.fun, f); } }, () => { const f = pick(P.fun); if (f) say(f.length === 1 ? f(num(rnd(30))) : 0); },
      () => { const f = pick(P.fun); if (f) say(f.length === 1 ? f(rnd(30)) : 0); }, () => { const i = pick(P.inst); if (i) say(attempt(() => i.exports.grow(num(rnd(3))))); }, () => { const i = pick(P.inst); if (i) { i.exports.put(num(rnd(16)), num(rnd(1000))); say(i.exports.sum(9)); } }, () => { const i = pick(P.inst); if (i) say(attempt(() => i.exports.dyn(rnd(4)))); },
      () => { const m = pick(P.mem); if (m) { say(attempt(() => m.grow(num(rnd(3)))).toString()); put(P.buf, m.buffer); } }, () => { const m = pick(P.mem); if (m) put(P.buf, m.buffer); }, () => { const b = pick(P.buf); if (b) { say(b.byteLength); if (b.byteLength) { const a = new Int32Array(b, 0, 20); a.set([rnd(99), rnd(99)], num(rnd(10))); if (b.byteLength) say(a.join()); } } },
      () => { const t = pick(P.tab), f = pick(P.fun); if (t && f) say(attempt(() => (t.set(num(rnd(t.length)), f), 0))); }, () => { const t = pick(P.tab); if (t) say(attempt(() => t.grow(num(rnd(2)), pick(P.fun) ?? null))); }, () => { const m = pick(P.mod); if (m) say(WebAssembly.Module.exports(m[0]).length + WebAssembly.Module.customSections(m[0], num(1)).length); },
      () => put(P.seg, new Intl.Segmenter('en', { granularity: ['word', 'grapheme', 'sentence'][rnd(3)] }).segment(num('a bc, ' + 'def. Gh '.repeat(rnd(9))))), () => { const s = pick(P.seg); if (s) { say(s.containing(num(rnd(12)))?.segment); put(P.it, s[Symbol.iterator]()); } }, () => { const i = pick(P.it); if (i) for (let n = rnd(9); n >= 0; n--) say(i.next().value?.segment); }, drop, drop, drop];
    for (let n = 0; n < 250; n++) { const r = attempt(() => { steps[rnd(steps.length)](); return ''; }); say(r); } for (const l of Object.values(P)) l.length = 0; print(seed, h);
  }
}).catch((e) => print('FAILED', e?.stack ?? e));
