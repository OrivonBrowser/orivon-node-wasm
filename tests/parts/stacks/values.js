// Flags: --expose-gc --wasm-wasmfx --allow-natives-syntax
// Tiers: default wasmturbo tiers direct
// What goes from one stack to another: values of every type, 0 to 16 of them, mixed, as the arguments of a continuation (some bound before), with a suspension, back with the resumption, with the end, and with an exception thrown into one that waits;
// the same through promises. A collection runs while they are on their way. Every value is told, NaNs by their bits.
let s = 77; const rnd = n => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; return ((s ^ s >>> 16) >>> 0) % n; };
const leb = n => { const r = []; do { r.push(Number(BigInt(n) & 127n) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return r; }, sleb = v => { const r = []; v = BigInt(v); for (;;) { const b = Number(v & 127n); v >>= 7n; if ((v === 0n && !(b & 64)) || (v === -1n && b & 64)) { r.push(b); return r; } r.push(b | 128); } };
const vec = items => [...leb(items.length), ...items.flat()], str = t => vec([...t].map(c => [c.charCodeAt(0)])), section = (i, b) => [i, ...leb(b.length), ...b], f = (locals, code) => { const b = [...vec(locals), ...code, 0x0b]; return [...leb(b.length), ...b]; };
const I32 = 0x7f, I64 = 0x7e, F32 = 0x7d, F64 = 0x7c, V128 = 0x7b, REF = 0x6f, TYPES = [I32, I64, F32, F64, V128, REF], refs = Array.from({ length: 8 }, (_, i) => ({ ref: i }));
const bits32 = [0, 1, -1, 0x7fffffff, -0x80000000, 0x7fc00001, 0x7f800001, -0x800000, 0x3fc00000, 77], bits64 = [0n, 1n, -1n, 2n ** 63n - 1n, -(2n ** 63n), 0x7ff8000000000001n, 0x7ff0000000000001n, 0x3ff8000000000000n, 0xffffffffn, 1n << 32n];
const le = (v, n) => Array.from({ length: n }, (_, i) => Number(BigInt.asUintN(8, BigInt(v) >> BigInt(8 * i))));
// Floats are made of integers, so that a constant of NaN has its bits; the referenced objects are globals 0 to 7.
const constant = t => { const a = bits32[rnd(10)], b = bits64[rnd(10)], c = bits64[rnd(10)]; switch (t) { case I32: return [0x41, ...sleb(a)]; case I64: return [0x42, ...sleb(b)]; case F32: return [0x43, ...le(a, 4)]; case F64: return [0x44, ...le(b, 8)]; case V128: return [0xfd, 12, ...le(b, 8), ...le(c, 8)]; default: return [0x23, rnd(8)]; } };
const zero = t => t === REF ? [0xd0, REF] : t === V128 ? [0xfd, 12, ...Array(16).fill(0)] : t === I32 ? [0x41, 0] : t === I64 ? [0x42, 0] : t === F32 ? [0x43, 0, 0, 0, 0] : [0x44, ...Array(8).fill(0)];
const list = (n, no) => Array.from({ length: n }, () => { let t; do t = TYPES[rnd(6)]; while (t === no); return t; });
const show = v => typeof v === 'object' ? v === null ? 'null' : 'r' + v.ref : '' + v;
const build = (P, S, T, R, cut, how) => {
  // Types: 0 P->R, 1 P[cut..]->R, 2 T->R, 3 S->T, 4 ()->(S, cont T), 5 ()->(), 6.. getters; conts 10, 11, 12; 13 S->()
  const types = [[0x60, ...vec(P.map(t => [t])), ...vec(R.map(t => [t]))], [0x60, ...vec(P.slice(cut).map(t => [t])), ...vec(R.map(t => [t]))], [0x60, ...vec(T.map(t => [t])), ...vec(R.map(t => [t]))], [0x60, ...vec(S.map(t => [t])), ...vec(T.map(t => [t]))]];
  types.push([0x5d, 0], [0x5d, 1], [0x5d, 2]); types.push([0x60, 0, ...vec([...S.map(t => [t]), [0x63, 6]])], [0x60, 0, 0], [0x60, 0, 1, I32], [0x60, 0, 1, I64], [0x60, 0, 1, REF], [0x60, ...vec(S.map(t => [t])), 0]);
  const globals = [], first = 8, slot = l => { const at = first + globals.length; globals.push(...l); return at; }, gp = slot(P), gs = slot(S), gt = slot(T), gr = slot(R);
  const keep = (l, at) => l.map((_, i) => [0x24, ...leb(at + l.length - 1 - i)]).flat(), push = l => l.map(constant).flat();
  const body = [...P.map((_, i) => [0x20, ...leb(i), 0x24, ...leb(gp + i)]).flat(), 0x10, 0, ...push(S), 0xe2, 0, 0x10, 0, ...keep(T, gt), ...push(R)];
  const start = [...push(P.slice(cut)), ...push(P.slice(0, cut)), 0xd2, 1, 0xe0, 4, 0xe1, 4, 5, 0xe3, 5, 1, 0, 0, 0, 0x00];
  // With an exception thrown into the one that waits: its handler keeps S again, as the exception's values, and answers R.
  const caught = [...P.map((_, i) => [0x20, ...leb(i), 0x24, ...leb(gp + i)]).flat(), 0x02, 12 + 1, 0x1f, 0x40, 1, 0, 1, 0, ...push(S), 0xe2, 0, 0x00, 0x0b, 0x00, 0x0b, 0x10, 0, ...keep(S, gs), ...push(R)];
  types.push([0x60, 0, ...vec(S.map(t => [t]))]);
  const go = [0x02, 7, ...start, 0x0b, 0x21, 0, 0x10, 0, ...keep(S, gs), ...(how === 'throw' ? [...push(S), 0x20, 0, 0xe4, 6, 1, 0] : [...push(T), 0x20, 0, 0xe3, 6, 0]), 0x10, 0, ...keep(R, gr)];
  const getters = globals.flatMap((t, i) => { const g = [0x23, ...leb(first + i)]; return t === V128 ? [[10, [...g, 0xfd, 29, 0]], [10, [...g, 0xfd, 29, 1]]] : [t === REF ? [11, g] : t === I32 ? [9, g] : t === F32 ? [9, [...g, 0xbc]] : t === F64 ? [10, [...g, 0xbd]] : [10, g]]; });
  return { count: getters.length, parts: [P, S, T, R], bytes: new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, vec(types)), ...section(2, vec([[...str('m'), ...str('gc'), 0, 8], ...refs.map((_, i) => [...str('m'), ...str('r' + i), 3, REF, 0])])),
    ...section(3, vec([[0], [8], ...getters.map(([t]) => [t])])), ...section(13, vec([[0, 3], [0, 12]])), ...section(6, vec(globals.map(t => [t, 1, ...zero(t), 0x0b]))), ...section(7, vec([[...str('go'), 0, 2], ...getters.map((_, i) => [...str('g' + i), 0, ...leb(3 + i)])])), ...section(9, vec([[3, 0, 1, 1]])),
    ...section(10, vec([f([], how === 'throw' ? caught : body), f([[1, 0x63, 6]], go), ...getters.map(([, c]) => f([], c))]))]) }; };
let collections = 0; const m = { gc: () => { if (++collections % 3 === 0) gc({ type: 'minor' }); if (collections % 31 === 0) gc(); }, ...Object.fromEntries(refs.map((r, i) => ['r' + i, r])) };
const lengths = [0, 1, 2, 3, 5, 9, 16];
for (let n = 0; n < 160; n++) { const [P, S, T, R] = [0, 0, 0, 0].map(() => list(lengths[rnd(7)])), cut = rnd(P.length + 1), how = n % 4 === 3 ? 'throw' : 'resume', { bytes, count } = build(P, S, T, R, cut, how);
  let said; try { const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m }).exports; for (let k = 0; k < 3; k++) e.go(); said = Array.from({ length: count }, (_, i) => show(e['g' + i]())).join(' '); } catch (e) { said = `${e.name}: ${e.message}`; } print(n, how, [P, S, T, R].map(l => l.length).join(), cut, said); }
// --- the same through promises: a function of P that gives them to one that waits, and gives back what that answers
const promised = async n => { const P = list(lengths[rnd(7)], V128), T = list([0, 1, 1, 2, 5, 9][rnd(6)], V128), held = P.map((t, i) => [t, i]);
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, vec([[0x60, ...vec(P.map(t => [t])), ...vec(T.map(t => [t]))]])), ...section(2, vec([[...str('m'), ...str('w'), 0, 0]])), ...section(3, vec([[0]])), ...section(7, vec([[...str('f'), 0, 1]])), ...section(10, vec([f([], [...P.map((_, i) => [0x20, ...leb(i)]).flat(), 0x10, 0, ...(T.length && T.length < 3 ? [] : [])])]))]);
  const some = t => t === REF ? refs[rnd(8)] : t === I64 ? bits64[rnd(10)] : [0, -0, 1.5, -1, 2 ** 31, 2 ** 53, NaN, 1e300, 5e-324, -Infinity][rnd(10)], answer = T.map(some), given = P.map(some); let got;
  const e = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { w: new WebAssembly.Suspending(async (...a) => { got = a; m.gc(); await null; if (n % 9 === 8) throw refs[n % 8]; return T.length === 1 ? answer[0] : T.length ? new Set(answer.map((v, i) => v)).size === answer.length ? new Set(answer) : answer : undefined; }) } }).exports;
  const tell = v => Object.is(v, -0) ? '-0' : typeof v === 'bigint' ? v + 'n' : Array.isArray(v) ? '[' + v.map(tell) + ']' : show(v); let r; try { r = tell(await WebAssembly.promising(e.f)(...given)); } catch (x) { r = 'threw ' + show(x) + (x instanceof Error ? x.message : ''); } print('promise', n, P.length, T.length, got.map(tell).join(' '), '->', r); };
(async () => { const all = []; for (let n = 0; n < 120; n++) { const p = promised(n); if (n % 5) await p; else all.push(p); } await Promise.all(all); print('end'); })();
