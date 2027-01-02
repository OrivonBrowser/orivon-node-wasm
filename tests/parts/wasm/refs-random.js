// Flags: --expose-gc
// Random modules whose functions pass, keep and make references: structs that inherit from one another, arrays of numbers and of references, functions, strings and other values of JavaScript, exceptions, through locals, blocks, branches,
// loops, casts and calls of every kind. Imports collect and make garbage in between, so that a reference which a collection did not see points into something else by the time it is used.
// `-- <from> <count>` for other seeds than the first 60. One line for each seed: a hash of what every call gave, which takes the objects apart, and of each error's text.
const from = Number(arguments[0] ?? 0), count = Number(arguments[1] ?? 60);
const I32 = 0x7f, I64 = 0x7e, F32 = 0x7d, F64 = 0x7c, I8 = 0x78, I16 = 0x77, ANY = 0x6e, EXT = 0x6f, EQ = 0x6d, I31 = 0x6c, STRUCT = 0x6b, ARRAY = 0x6a, FUNC = 0x70;
const u = (n) => { const r = []; n >>>= 0; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const si = (n) => { const r = []; for (n = BigInt(n); ;) { const b = Number(n & 127n); n >>= 7n; if ((n === 0n && !(b & 64)) || (n === -1n && b & 64)) { r.push(b); return r; } r.push(b | 128); } };
const vec = (l) => [...u(l.length), ...l.flat()], sec = (id, b) => [id, ...u(b.length), ...b], str = (s) => vec([...s].map((c) => c.charCodeAt()));
const F64B = (x) => [...new Uint8Array(new Float64Array([x]).buffer)], F32B = (x) => [...new Uint8Array(new Float32Array([x]).buffer)];
// Heap types by name; the ones with a number are the module's own.
const H = { A: 0, B: 1, C: 2, ai: 3, aa: 4, ab: 5, al: 6, ad: 7, any: ANY, ext: EXT, eq: EQ, i31: I31, struct: STRUCT, array: ARRAY, func: FUNC, exn: 0x69 };
const heap = (h) => typeof h === 'number' ? si(h) : H[h] < 16 ? si(H[h]) : [H[h]], NUM = { i32: I32, i64: I64, f32: F32, f64: F64 };
const vt = (t) => NUM[t] ? [NUM[t]] : t.n ? [0x63, ...heap(t.h)] : [0x64, ...heap(t.h)];
const FIELDS = { A: ['i32', 'A', 'i64'], B: ['i32', 'A', 'i64', 'f64', 'any', 'i8', 'i16'], C: ['i32', 'A', 'i64', 'f64', 'any', 'i8', 'i16', 'ext', 'f32'] };
const ELEM = { ai: 'i32', aa: 'A', ab: 'i8', al: 'i64', ad: 'f64' }, PACKED = { i8: I8, i16: I16 };
const st = (f) => [...(PACKED[f] ? [PACKED[f]] : NUM[f] ? [NUM[f]] : vt({ h: f, n: 1 })), 1];
const SUB = { A: ['A', 'B', 'C'], B: ['B', 'C'], C: ['C'], ai: ['ai'], aa: ['aa'], ab: ['ab'], al: ['al'], ad: ['ad'], struct: ['A', 'B', 'C'], array: ['ai', 'aa', 'ab'], i31: ['i31'], eq: ['A', 'B', 'C', 'ai', 'aa', 'i31'], any: ['A', 'B', 'C', 'ai', 'aa', 'ab', 'i31', 'conv'] };
const REFS = ['A', 'A', 'A', 'B', 'C', 'ai', 'aa', 'any', 'eq', 'ext', 'i31', 'struct'];

function make(seed) {
  let s = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  const R = (n) => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const P = (p) => R(1000) < p * 1000, one = (l) => l[R(l.length)];
  const ref = () => ({ h: one(REFS), n: P(0.8) ? 1 : 0 }), type = () => P(0.5) ? one(['i32', 'i32', 'i64', 'f64', 'f32']) : ref();
  const nullable = (t) => NUM[t] ? t : { h: t.h, n: 1 };
  // Signatures 8.. of the functions; the imports have the first ones.
  const nf = 3 + R(5), sigs = Array.from({ length: nf }, () => ({ p: Array.from({ length: R(6) }, type), r: Array.from({ length: P(0.75) ? 1 : R(4) }, type) }));
  const IMPORTS = [{ p: [], r: [] }, { p: ['i32'], r: ['i32'] }, { p: [{ h: 'ext', n: 1 }, 'i32'], r: [{ h: 'ext', n: 1 }] }], TAGS = [{ p: ['i32'], r: [] }, { p: ['i64', { h: 'A', n: 1 }], r: [] }];
  const EXN = { h: 'exn', n: 1 }, FT = 8, all = [...IMPORTS, ...TAGS, ...sigs], blocks = [], fn = IMPORTS.length;
  const sigType = (p, r) => { let i = blocks.findIndex((b) => JSON.stringify([b.p, b.r]) === JSON.stringify([p, r])); if (i < 0) i = blocks.push({ p, r }) - 1; return si(FT + all.length + i); };
  const globals = [{ h: 'A', n: 1 }, { h: 'any', n: 1 }, { h: 'ext', n: 1 }, 'i32'];
  let locals, labels, ret, self, budget, depth, simple;
  const set = (i) => [0x21, ...u(i)], get = (i) => [0x20, ...u(i)], temp = (t) => { locals.push({ t: nullable(t), tmp: 1 }); return locals.length - 1; };
  const i32c = (n) => [0x41, ...si(n)];
  const same = (a, b) => a === b || (a.h && a.h === b.h && (b.n || !a.n));
  const fits = (l, t) => l.t === t || (l.t.h && t.h && (t.h === l.t.h || (SUB[t.h] ?? []).includes(l.t.h)) && !l.tmp);
  // A value of a type that is not null is made, or is one that may be checked not to be.
  const ex = (t, d) => {
    --budget;
    if (NUM[t]) return num(t, d);
    const l = locals.map((x, i) => [x, i]).filter(([x]) => fits(x, t));
    if (l.length && P(d > 0 ? 0.45 : 0.75)) { const [x, i] = one(l); return !x.t.n || t.n ? get(i) : sure(t, get(i)); }
    if (d <= 0 || budget < 0) return leaf(t);
    const r = R(100);
    if (r < 10) { const c = ex('i32', d - 1); const a = ex(t, d - 1), b = ex(t, d - 1); return [...a, ...b, ...c, 0x1c, 1, ...vt(t)]; }
    if (r < 22) return block(t, d);
    if (r < 30) { const c = call(t, d); if (c) return c; }
    if (r < 32 && H[t.h] < 8 && SUB[t.h]) return [...ex({ h: one(['any', 'eq', ...(FIELDS[t.h] ? ['A'] : [])]), n: 1 }, d - 1), 0xfb, t.n ? 0x17 : 0x16, ...heap(t.h)];
    if (r < 46 && t.h === 'A') return maybe(t, () => { const k = one(['A', 'B', 'C']); return P(0.7) ? [...obj(k, d - 1), 0xfb, 0x02, ...u(H[k]), 1] : [...obj('aa', d - 1), ...index(d), 0xfb, 0x0b, 4]; });
    if (r < 46 && t.h === 'any') return maybe(t, () => { const k = one(['B', 'C']); return P(0.5) ? [...obj(k, d - 1), 0xfb, 0x02, ...u(H[k]), 4] : [...ex({ h: 'ext', n: 1 }, d - 1), 0xfb, 0x1a]; });
    if (r < 46 && t.h === 'ext') return maybe(t, () => P(0.5) ? [...ex({ h: 'any', n: 1 }, d - 1), 0xfb, 0x1b] : [...obj('C', d - 1), 0xfb, 0x02, 2, 7]);
    if (r < 50 && globals.some((g) => g.h === t.h)) return maybe(t, () => [0x23, ...u(globals.findIndex((g) => g.h === t.h))]);
    if (r < 56 && t.h !== 'ext') // br_on_null: past it the value is not null.
      return [0x02, ...vt(t), 0x02, 0x40, ...inner(() => inner(() => ex({ h: t.h, n: 1 }, d - 1))), 0xd5, 0, 0x0c, 1, 0x0b, ...inner(() => leaf(t)), 0x0b];
    if (r < 68 && FIELDS[t.h]) { // br_on_cast and br_on_cast_fail
      const src = one(['any', 'eq', 'struct', 'A']); if (src === t.h) return leaf(t); const v = () => ex({ h: src, n: 1 }, d - 1), to = [t.n ? 3 : 1, 0, ...heap(src), ...heap(t.h)];
      return P(0.5) ? wrap(t, () => [0x02, ...vt({ h: src, n: 1 }), ...inner(v), 0xfb, 0x19, ...to, 0x0c, 1, 0x0b, 0x1a, ...leaf(t)]) : wrap(t, () => [...v(), 0xfb, 0x18, ...to, 0x1a, ...leaf(t)]); }
    return leaf(t, d);
  };
  // Within a block that no label is kept of.
  const inner = (f) => { labels.push(null); const x = f(); labels.pop(); return x; };
  const wrap = (t, body) => [0x02, ...vt(t), ...inner(body), 0x0b];
  // Of a value that may be null one that is not: another in its place, or seldom a trap.
  const sure = (t, code, other) => P(0.03) ? [...code, 0xd4] : [0x02, ...vt({ h: t.h, n: 0 }), ...code, 0xd6, 0, ...inner(() => other ? other() : leaf({ h: t.h, n: 0 })), 0x0b];
  const maybe = (t, code) => t.n ? code() : inner(() => sure(t, code()));
  const obj = (h, d) => ex({ h, n: P(0.04) ? 1 : 0 }, d);
  const index = (d) => [...ex('i32', d - 1), ...i32c(3), 0x71];
  const leaf = (t, d = 0) => {
    const k = t.h === 'any' ? one(SUB.any) : SUB[t.h] ? one(SUB[t.h]) : t.h;
    if (t.n && P(d > 0 ? 0.1 : 0.25)) return [0xd0, ...(t.h === 'ext' ? [EXT] : heap(t.h))];
    if (k === 'i31') return [...num('i32', d - 1), 0xfb, 0x1c];
    if (k === 'ext') return [...i32c(R(1000)), 0xfb, 0x1c, 0xfb, 0x1b];
    if (k === 'conv') return sure(t, [0x23, 2, 0xfb, 0x1a], () => i32c(5).concat(0xfb, 0x1c));
    if (FIELDS[k]) return P(d > 0 ? 0.2 : 0.6) ? [0xfb, 0x01, ...u(H[k])] : [...FIELDS[k].flatMap((f) => PACKED[f] ? ex('i32', d - 1) : ex(NUM[f] ? f : { h: f, n: 1 }, d - 1)), 0xfb, 0x00, ...u(H[k])];
    const e = ELEM[k], v = () => PACKED[e] ? ex('i32', d - 1) : ex(NUM[e] ? e : { h: e, n: 1 }, d - 1), r = R(4);
    if (r === 0) return [...i32c(4 + R(P(0.05) ? 9000 : 40)), 0xfb, 0x07, ...u(H[k])];
    if (r === 1) return [...v(), ...i32c(4 + R(30)), 0xfb, 0x06, ...u(H[k])];
    if (r === 2 && k === 'ab') return [...i32c(R(8)), ...i32c(R(9)), 0xfb, 0x09, 5, 0];
    const n = 4 + R(4); return [...Array.from({ length: n }, v).flat(), 0xfb, 0x08, ...u(H[k]), ...u(n)];
  };
  const num = (t, d) => {
    const l = locals.map((x, i) => [x, i]).filter(([x]) => x.t === t); if (l.length && P(d > 0 ? 0.3 : 0.7)) return get(one(l)[1]);
    if (d <= 0 || budget < 0) return t === 'i32' ? i32c(one([0, 1, 2, 3, 7, 255, -1, 65536, 1 << 30])) : t === 'i64' ? [0x42, ...si(one([0n, 1n, -1n, 1n << 40n]))] : t === 'f64' ? [0x44, ...F64B(one([0, 1, -2.5, 1e300]))] : [0x43, ...F32B(one([0, 1, -2.5, 1e30]))];
    const r = R(100);
    if (r < 12) return block(t, d);
    if (r < 22) { const c = call(t, d); if (c) return c; }
    if (r < 50) { const k = one(['A', 'B', 'C']), f = FIELDS[k].map((x, i) => [x, i]).filter(([x]) => (PACKED[x] ? 'i32' : x) === t); if (f.length) { const [x, i] = one(f); return [...obj(k, d - 1), 0xfb, PACKED[x] ? one([3, 4]) : 2, ...u(H[k]), ...u(i)]; } }
    if (r < 60) { const k = Object.keys(ELEM).filter((k) => (PACKED[ELEM[k]] ? 'i32' : ELEM[k]) === t); if (k.length) { const a = one(k); return [...obj(a, d - 1), ...index(d), 0xfb, PACKED[ELEM[a]] ? one([0x0c, 0x0d]) : 0x0b, ...u(H[a])]; } }
    if (t === 'i32') {
      if (r < 66) return [...ex({ h: one(['A', 'any', 'ext', 'ai']), n: 1 }, d - 1), 0xd1];
      if (r < 76) return [...ex({ h: 'any', n: 1 }, d - 1), 0xfb, one([0x14, 0x15]), ...heap(one(['A', 'B', 'C', 'ai', 'aa', 'i31', 'struct', 'array', 'eq']))];
      if (r < 80) return [...ex({ h: 'eq', n: 1 }, d - 1), ...ex({ h: one(['A', 'eq']), n: 1 }, d - 1), 0xd3];
      if (r < 84) return [...obj(one(['ai', 'aa', 'ab', 'array']), d - 1), 0xfb, 0x0f];
      if (r < 88) return [...obj('i31', d - 1), 0xfb, one([0x1d, 0x1e])];
      if (r < 91) return [...ex('i32', d - 1), 0x10, 1];
    }
    const a = ex(t, d - 1), b = ex(t, d - 1), op = t === 'i32' ? one([0x6a, 0x6b, 0x6c, 0x73]) : t === 'i64' ? one([0x7c, 0x7d, 0x85]) : t === 'f64' ? one([0xa0, 0xa1]) : one([0x92, 0x93]);
    return [...a, ...b, op];
  };
  // A block, a condition or a `try` that leaves the value, with branches to its end that take one along.
  const block = (t, d) => {
    const extra = P(0.3) ? [type()] : [], r = [...extra, t], bt = r.length > 1 ? sigType([], r) : vt(t), tmp = r.length > 1 ? r.map(temp) : null, values = (d) => r.flatMap((x) => ex(x, d)), k = R(10);
    labels.push(r); let b;
    const early = () => P(0.6) ? [...values(d - 2), ...ex('i32', d - 1), 0x0d, 0, ...r.map(() => 0x1a)] : [];
    if (k < 4) b = [0x02, ...bt, ...stms(1, d - 1), ...early(), ...values(d - 1), 0x0b];
    else if (k < 7) { labels.pop(); const c = ex('i32', d - 1); labels.push(r); b = [...c, 0x04, ...bt, ...stms(R(2), d - 1), ...early(), ...values(d - 1), 0x05, ...stms(R(2), d - 1), ...values(d - 1), 0x0b]; }
    else { // try_table in a block that takes what a tag has
      const tag = R(2), kind = R(3), has = kind === 0 ? TAGS[tag].p : kind === 1 ? [...TAGS[tag].p, EXN] : [EXN]; labels.pop(); labels.push(r, has, r);
      const body = [...stms(1, d - 1), ...(P(0.6) ? [...ex('i32', d - 1), 0x04, 0x40, ...TAGS[tag].p.flatMap((x) => { labels.push(null); const e = ex(x, d - 2); labels.pop(); return e; }), 0x08, tag, 0x0b] : []), ...r.flatMap((x) => { return ex(x, d - 2); })];
      labels.length -= 2; const keep = has.map(temp);
      b = [0x02, ...bt, 0x02, ...sigType([], has), 0x1f, ...sigType([], r), 1, ...(kind === 2 ? [3] : [kind, tag]), 0, ...body, 0x0b, 0x0c, 1, 0x0b, ...keep.toReversed().flatMap(set),
        ...(kind && P(0.3) ? [...inner(() => ex('i32', d - 1)), 0x04, 0x40, ...get(keep.at(-1)), 0x0a, 0x0b] : []), ...values(d - 2), 0x0b]; }
    labels.pop();
    // The value that is wanted is the last of them.
    return tmp ? [...b, ...set(tmp.at(-1)), ...tmp.slice(0, -1).toReversed().flatMap(set), ...get(tmp.at(-1)), ...(t.h && !t.n ? [0xd4] : [])] : b;
  };
  const call = (t, d) => {
    if (t.h === 'ext' && t.n && P(0.4)) return [...ex({ h: 'ext', n: 1 }, d - 1), ...ex('i32', d - 1), 0x10, 2, ...(t.n ? [] : [0xd4])];
    const l = sigs.map((x, i) => [x, i]).filter(([x, i]) => i < self && x.r.length && same(x.r.at(-1), t)); if (!l.length || simple > 3) return null;
    const [g, i] = one(l), args = g.p.flatMap((x) => ex(x, d - 2)), ty = FT + IMPORTS.length + TAGS.length + i, how = R(3); ++simple;
    const c = how === 0 ? [0x10, ...u(fn + i)] : how === 1 ? [...i32c(i), 0x11, ...u(ty), 0] : [0xd2, ...u(fn + i), 0x14, ...u(ty)];
    if (g.r.length === 1) return [...args, ...c]; const keep = g.r.map(temp);
    return [...args, ...c, ...set(keep.at(-1)), ...keep.slice(0, -1).toReversed().flatMap(set), ...get(keep.at(-1)), ...(t.h && !t.n ? [0xd4] : [])];
  };
  const stms = (n, d) => Array.from({ length: n }, () => stm(d)).flat();
  const stm = (d) => {
    if (budget < 0) return []; const r = R(100), k = one(['A', 'B', 'C']), a = one(Object.keys(ELEM));
    if (r < 22) { const l = locals.map((x, i) => [x, i]).filter(([x, i]) => !x.tmp && !x.count); if (l.length) { const [x, i] = one(l); return P(0.2) ? [...ex(x.t, d), 0x22, ...u(i), 0x1a] : [...ex(x.t, d), ...set(i)]; } }
    if (r < 40) { const i = R(FIELDS[k].length), f = FIELDS[k][i]; return [...obj(k, d - 1), ...ex(PACKED[f] ? 'i32' : NUM[f] ? f : { h: f, n: 1 }, d - 1), 0xfb, 0x05, ...u(H[k]), ...u(i)]; }
    if (r < 50) { const e = ELEM[a]; return [...obj(a, d - 1), ...index(d), ...ex(PACKED[e] ? 'i32' : NUM[e] ? e : { h: e, n: 1 }, d - 1), 0xfb, 0x0e, ...u(H[a])]; }
    if (r < 60) return [0x10, 0];
    if (r < 65) { const i = R(globals.length); return [...ex(globals[i], d - 1), 0x24, ...u(i)]; }
    if (r < 73 && d > 0) { const c = ex('i32', d - 1); labels.push([]); const b = [...c, 0x04, 0x40, ...stms(1 + R(2), d - 1), ...(P(0.5) ? [0x05, ...stms(1, d - 1)] : []), 0x0b]; labels.pop(); return b; }
    if (r < 82 && d > 1) { locals.push({ t: 'i32', count: 1 }); const c = locals.length - 1; labels.push([0]); const b = [...i32c(2 + R(4)), ...set(c), 0x03, 0x40, ...stms(1 + R(3), d - 1), ...get(c), ...i32c(1), 0x6b, 0x22, ...u(c), 0x0d, 0, 0x0b]; labels.pop(); return b; }
    if (r < 86) { const e = ELEM[a]; return [...obj(a, d - 1), ...index(d), ...ex(PACKED[e] ? 'i32' : NUM[e] ? e : { h: e, n: 1 }, d - 1), ...i32c(R(2)), 0xfb, 0x10, ...u(H[a])]; }
    if (r < 89) return [...obj(a, d - 1), ...index(d), ...obj(a, d - 1), ...index(d), ...i32c(R(2)), 0xfb, 0x11, ...u(H[a]), ...u(H[a])];
    if (r < 93 && ret) { labels.push(null); const b = [...ex('i32', d - 1), 0x04, 0x40, ...ret.flatMap((x) => ex(x, d - 1)), 0x0f, 0x0b]; labels.pop(); return b; }
    if (r < 96) { labels.push([]); const v = ex({ h: k, n: 1 }, d - 1), b = [0x02, 0x40, ...v, 0xd5, 0, 0x1a, ...stms(1, d - 1), 0x0b]; labels.pop(); return b; }
    // Out of several blocks at once, by a table whose targets are all empty.
    const l = labels.map((x, i) => labels.length - i).filter((n, i) => labels[i] && !labels[i].length && !labels.slice(i).includes(null));
    if (l.length > 1) return [...ex('i32', d - 1), 0x04, 0x40, ...ex('i32', d - 1), 0x0e, ...vec(l.map(u)), ...u(l[0]), 0x0b];
    return [...ex(type(), d), 0x1a];
  };
  const code = sigs.map((g, i) => {
    self = i; ret = g.r; labels = []; simple = 0; budget = 160 + R(300);
    locals = g.p.map((t) => ({ t })); const np = g.p.length;
    const own = Array.from({ length: 2 + R(6) }, () => { const t = type(); return { t: nullable(t) }; }); locals.push(...own);
    const body = [...stms(3 + R(5), 3), ...g.r.flatMap((x) => ex(x, 3)), 0x0b];
    return vec([...u(locals.length - np), ...locals.slice(np).flatMap((l) => [1, ...vt(l.t)]), ...body].map((b) => [b]));
  });
  // What takes objects apart, for the digest.
  const A0 = { h: 'any', n: 1 }, X = { kind: { p: [A0], r: ['i32'], b: [...['A', 'B', 'C', 'ai', 'aa', 'i31', 'ab'].flatMap((h, i) => [0x20, 0, 0xfb, 0x14, ...heap(h), 0x41, ...si(1 << i), 0x6c, ...(i ? [0x6a] : [])])] },
    num: { p: [A0, 'i32'], r: ['f64'], b: [0x20, 0, 0xfb, 0x16, 0, 0xfb, 0x02, 0, 0, 0xb7, 0x20, 0, 0xfb, 0x16, 0, 0xfb, 0x02, 0, 2, 0xb9, 0xa0] }, next: { p: [A0], r: [{ h: 'A', n: 1 }], b: [0x20, 0, 0xfb, 0x16, 0, 0xfb, 0x02, 0, 1] },
    more: { p: [A0], r: ['f64', A0, 'i32'], b: [0x20, 0, 0xfb, 0x16, 1, 0xfb, 0x02, 1, 3, 0x20, 0, 0xfb, 0x16, 1, 0xfb, 0x02, 1, 4, 0x20, 0, 0xfb, 0x16, 1, 0xfb, 0x03, 1, 5, 0x20, 0, 0xfb, 0x16, 1, 0xfb, 0x04, 1, 6, 0x6a] },
    ai: { p: [A0, 'i32'], r: ['i32'], b: [0x20, 0, 0xfb, 0x16, 3, 0x20, 1, 0xfb, 0x0b, 3] }, aa: { p: [A0, 'i32'], r: [{ h: 'A', n: 1 }], b: [0x20, 0, 0xfb, 0x16, 4, 0x20, 1, 0xfb, 0x0b, 4] }, len: { p: [A0], r: ['i32'], b: [0x20, 0, 0xfb, 0x16, ARRAY, 0xfb, 0x0f] }, i31: { p: [A0], r: ['i32'], b: [0x20, 0, 0xfb, 0x16, I31, 0xfb, 0x1d] } };
  const xs = Object.values(X), ftype = (g) => [0x60, ...vec(g.p.map(vt)), ...vec(g.r.map(vt))], xt = FT + all.length;
  const blocksAt = xt; // Block types were numbered from there on, so these come after them.
  const types = [[0x50, 0, 0x5f, ...vec(FIELDS.A.map(st))], [0x50, 1, 0, 0x5f, ...vec(FIELDS.B.map(st))], [0x4f, 1, 1, 0x5f, ...vec(FIELDS.C.map(st))], ...Object.values(ELEM).map((e) => [0x5e, ...st(e)]), ...all.map(ftype), ...blocks.map(ftype), ...xs.map(ftype)];
  const sigAt = FT + IMPORTS.length + TAGS.length, xAt = blocksAt + blocks.length, imp = (n, i) => [...str('m'), ...str(n), 0, ...u(FT + i)];
  const bytes = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(2, vec([imp('collect', 0), imp('twice', 1), imp('js', 2)])), ...sec(3, vec([...sigs.map((g, i) => u(sigAt + i)), ...xs.map((g, i) => u(xAt + i))])),
    ...sec(4, [1, 0x70, 0, ...u(nf)]), ...sec(13, vec(TAGS.map((t, i) => [0, ...u(FT + IMPORTS.length + i)]))), ...sec(6, vec(globals.map((g) => [...vt(g), 1, ...(NUM[g] ? [0x41, 0] : [0xd0, ...(H[g.h] < 16 ? heap(g.h) : [H[g.h]])]), 0x0b]))),
    ...sec(7, vec([...sigs.map((g, i) => [...str('f' + i), 0, ...u(fn + i)]), ...Object.keys(X).map((k, i) => [...str(k), 0, ...u(fn + nf + i)])])), ...sec(9, [1, 0, 0x41, 0, 0x0b, ...vec(sigs.map((g, i) => u(fn + i)))]), ...sec(12, [1]),
    ...sec(10, vec([...code, ...xs.map((x) => vec([0, ...x.b, 0x0b].map((b) => [b])))])), ...sec(11, [1, 1, ...vec(Array.from({ length: 16 }, (_, i) => [i * 17 & 255]))])];
  return { bytes: new Uint8Array(bytes), sigs };
}

let junk = [];
function run(seed) {
  const { bytes, sigs } = make(seed); let h = 0x811c9dc5, calls = 0, x; const note = (v) => { for (const c of String(v) + ';') h = Math.imul(h ^ c.charCodeAt(), 0x01000193) >>> 0; };
  const imports = { m: { collect() { if (++calls % 5 === 0 && calls < 400) gc(calls % 3 ? { type: 'minor' } : undefined); junk = Array.from({ length: 40 }, (_, i) => ({ i, x: [i] })); }, twice(n) { if (calls++ % 7 === 0 && calls < 400) gc({ type: 'minor' }); return n * 2 | 0; }, js(v, n) { if (calls++ % 7 === 0 && calls < 400) gc({ type: 'minor' }); return n & 1 ? { was: v, n } : v; } } };
  const show = (v, d = 0) => {
    if (typeof v !== 'object' && typeof v !== 'function') return note(typeof v + String(v)); if (v === null || d > 4) return note('null'); if ('was' in v) { note(v.n); return show(v.was, d + 1); } if (v.js) return note('js' + v.js);
    const k = x.kind(v); note(k); if (k & 1) { note(x.num(v, 0)); show(x.next(v), d + 1); } if (k & 2) { const [a, b, c] = x.more(v); note(a); note(c); show(b, d + 1); }
    if (k & 8) for (let i = 0; i < 4; i++) note(x.ai(v, i)); if (k & 16) for (let i = 0; i < 4; i++) show(x.aa(v, i), d + 1); if (k & (8 | 16 | 64)) note(x.len(v)); };
  try { x = new WebAssembly.Instance(new WebAssembly.Module(bytes), imports).exports; } catch (e) { return 'no module: ' + e.message; }
  let ok = 0, bad = 0; const made = [];
  const arg = (t, i) => t === 'i32' ? i * 3 : t === 'i64' ? BigInt(i) << 33n : NUM[t] ? i / 2 : t.h === 'ext' ? { js: 'v' + i } : t.h === 'any' && i % 3 === 0 ? { js: 'a' + i } : t.h === 'i31' || (i % 2 && (t.h === 'any' || t.h === 'eq')) ? i : made.findLast((m) => { try { return m && typeof m === 'object' && !m.js && !('was' in m) && ({ A: 1, B: 2, C: 4, ai: 8, aa: 16, struct: 1, eq: 127, any: 127 })[t.h] & x.kind(m); } catch { return false; } }) ?? (t.n ? null : i);
  for (let round = 0; round < 12; round++) sigs.forEach((g, f) => {
    try { let r = x['f' + f](...g.p.map((t, i) => arg(t, i + round))); r = g.r.length > 1 ? r : [r]; for (const v of r) { show(v); if (v && typeof v === 'object') made.push(v); } ++ok; } catch (e) { note(e instanceof WebAssembly.Exception ? 'exception' : e.name + e.message); ++bad; } });
  return h.toString(16).padStart(8, '0') + ' ' + ok + ' ' + bad;
}
for (let i = from; i < from + count; i++) print(i, run(i));
