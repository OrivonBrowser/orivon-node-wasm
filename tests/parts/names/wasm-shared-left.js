// Flags: --allow-natives-syntax --wasm-shared --expose-gc
// Tiers: liftoff wasmturbo wasmtier default
// Shared objects of WebAssembly: allocated by code, references written, swapped and compared atomically in both orders while a collector works, pause, and the strings that are shared.
import('../wasm/lib.mjs').then(({ mod, T, get, i32, i64, u, said }) => {
  T.sany = [0x65, 0x6e]; T.seq = [0x65, 0x6d]; T.sextern = [0x65, 0x6f]; T.si31 = [0x65, 0x6c]; const Q = ['refnull', 'seq'], RQ = ['ref', 'seq'], X = ['refnull', 'sextern'], RX = ['ref', 'sextern'], S = ['ref', 0], A = ['ref', 1], a = (op, ...rest) => [0xfe, op, ...rest];
  const ref = (t) => [0x63, 0x65, t], funcs = [], types = [[0x65, 0x5f, 4, ...ref(0x6d), 1, 0x7f, 1, 0x7e, 1, ...ref(0x6f), 1], [0x65, 0x5e, ...ref(0x6d), 1], [0x65, 0x5e, 0x7f, 1], [0x65, 0x5e, 0x7e, 1]], sigs = new Map();
  const fn = (x, p, r, b, l) => { const k = JSON.stringify([p, r]); if (!sigs.has(k)) { sigs.set(k, types.length); types.push({ p, r }); } funcs.push({ t: sigs.get(k), b, x, l }); };
  // A reference to an i31 and one to an object: what a barrier must tell apart.
  const small = [get(0), 0xfb, 0x1f];
  fn('make', ['i32'], [S], [small, get(0), get(0), 0xac, 0xd0, 0x65, 0x6f, 0xfb, 0, 0]); fn('array', ['i32'], [A], [get(0), 0xfb, 7, 1]); fn('ints', ['i32'], [['ref', 2]], [get(0), 0xfb, 7, 2]); fn('longs', ['i32'], [['ref', 3]], [get(0), 0xfb, 7, 3]); fn('i31', ['i32'], [RQ], [small]);
  fn('value', [Q], ['i32'], [get(0), 0xfb, 0x14, 0x65, 0x6c, 4, 0x7f, get(0), 0xfb, 0x16, 0x65, 0x6c, 0xfb, 0x1d, 5, get(0), 0xd1, 4, 0x7f, i32(-1), 5, i32(-2), 0x0b, 0x0b]);
  fn('is', [Q, Q], ['i32'], [get(0), get(1), 0xd3]);
  for (const [o, n] of [[0, 'seq'], [1, 'acq']]) {
    fn('get' + n, [S], [Q], [get(0), a(0x5c, o, 0, 0)]); fn('set' + n, [S, Q], [], [get(0), get(1), a(0x5f, o, 0, 0)]); fn('swap' + n, [S, Q], [Q], [get(0), get(1), a(0x65, o, 0, 0)]); fn('cas' + n, [S, Q, Q], [Q], [get(0), get(1), get(2), a(0x66, o, 0, 0)]);
    fn('setx' + n, [S, X], [], [get(0), get(1), 0xfb, 5, 0, 3]); fn('swapx' + n, [S, X], [X], [get(0), 0xfb, 2, 0, 3, get(0), get(1), 0xfb, 5, 0, 3]); fn('getx' + n, [S], [X], [get(0), 0xfb, 2, 0, 3]);
    fn('aget' + n, [A, 'i32'], [Q], [get(0), get(1), a(0x67, o, 1)]); fn('aset' + n, [A, 'i32', Q], [], [get(0), get(1), get(2), a(0x6a, o, 1)]); fn('aswap' + n, [A, 'i32', Q], [Q], [get(0), get(1), get(2), a(0x70, o, 1)]); fn('acas' + n, [A, 'i32', Q, Q], [Q], [get(0), get(1), get(2), get(3), a(0x71, o, 1)]);
    // A new object into an old one, and at once.
    fn('fresh' + n, [S, 'i32'], [Q], [get(0), [get(1), 0xfb, 0x1f], get(1), i64(5), 0xd0, 0x65, 0x6f, 0xfb, 0, 0, a(0x65, o, 0, 0)]); fn('small' + n, [S, 'i32'], [Q], [get(0), get(1), 0xfb, 0x1f, a(0x65, o, 0, 0)]);
    for (const [k, op] of [['add', 0], ['sub', 1], ['and', 2], ['or', 3], ['xor', 4], ['xchg', 5]]) { fn(k + n, [S, 'i32'], ['i32'], [get(0), get(1), a(0x60 + op, o, 0, 1)]); fn('l' + k + n, [S, 'i64'], ['i64'], [get(0), get(1), a(0x60 + op, o, 0, 2)]); fn('a' + k + n, [['ref', 2], 'i32', 'i32'], ['i32'], [get(0), get(1), get(2), a(0x6b + op, o, 2)]); fn('al' + k + n, [['ref', 3], 'i32', 'i64'], ['i64'], [get(0), get(1), get(2), a(0x6b + op, o, 3)]); }
    fn('icas' + n, [S, 'i32', 'i32'], ['i32'], [get(0), get(1), get(2), a(0x66, o, 0, 1)]); fn('lcas' + n, [S, 'i64', 'i64'], ['i64'], [get(0), get(1), get(2), a(0x66, o, 0, 2)]);
  }
  fn('pause', ['i32'], ['i32'], [3, 0x40, a(4), get(0), i32(1), 0x6b, 0x22, 0, 0x0d, 0, 0x0b, get(0)]);
  let e; try { e = new WebAssembly.Instance(new WebAssembly.Module(mod({ types, funcs }))).exports; } catch (x) { print(said(x)); return; }
  const one = (f, ...a) => { try { return f(...a); } catch (x) { return said(x); } }, kept = [], out = [], v = (q) => q === undefined ? '.' : typeof q === 'string' ? q : typeof q === 'number' ? 'n' + q : e.value(q);
  for (let round = 0; round < 3; round++) { if (round === 1) for (const f of Object.values(e)) %WasmTierUpFunction(f);
    const s = e.make(1), arr = e.array(8), o1 = e.make(2), o2 = e.make(3); gc(); const l = [];
    for (const n of ['seq', 'acq']) { const g = (k, ...a) => l.push(v(one(e[k + n], ...a)));
      g('get', s); one(e['set' + n], s, o1); l.push(e.is(e['get' + n](s), o1)); g('swap', s, o2); l.push(e.is(e['get' + n](s), o2)); g('cas', s, o1, null); l.push(e.is(e['get' + n](s), o2)); g('cas', s, o2, e.i31(7)); g('get', s); g('cas', s, e.i31(7), e.i31(-1073741824)); g('get', s); g('swap', s, null); g('get', s); g('cas', s, null, o1); g('get', s);
      for (const i of [0, 7, 8, -1]) { g('aset', arr, i, o1); g('aget', arr, i); g('aswap', arr, i, e.i31(i)); g('acas', arr, i, e.i31(i), o2); g('acas', arr, i, e.i31(i), o1); g('aget', arr, i); g('aset', arr, i, null); }
      g('get', null); g('swap', null, o1); g('aget', null, 0);
      // Many new objects into old ones, with collections between.
      for (let i = 0; i < 400; i++) { const old = e['fresh' + n](s, i); if (i % 97 === 0) { gc(); l.push(e.value(old)); } e['aset' + n](arr, i & 7, e['small' + n](s, i)); if (i % 131 === 0) l.push(e.value(e['aget' + n](arr, i & 7))); } gc({ type: 'minor' });
      for (const x of ['shared', 'text \u4e2d', '', null, 'long '.repeat(20), 5.5]) { one(e['setx' + n], s, x); l.push(one(e['getx' + n], s)); l.push(one(e['swapx' + n], s, x + '!')); l.push(one(e['getx' + n], s)); }
      const ia = e.ints(4), la = e.longs(4);
      for (const x of [0, 1, -1, 0x7fffffff, -0x80000000, 5]) { for (const k of ['add', 'sub', 'and', 'or', 'xor', 'xchg']) { l.push(e[k + n](s, x), e['l' + k + n](s, BigInt(x) * 0x100000001n), e['a' + k + n](ia, x & 3, x), e['al' + k + n](la, x & 3, BigInt(x) << 31n)); } l.push(e['icas' + n](s, x, 9), e['icas' + n](s, 9, x), e['lcas' + n](s, BigInt(x), 3n), e['lcas' + n](s, BigInt(x) * 0x100000001n, 4n)); }
      l.push(one(e['aadd' + n], ia, 4, 1), one(e['alxor' + n], la, -1, 1n), one(e['add' + n], null, 1)); }
    l.push(e.pause(5)); out.push(l.map((x) => typeof x === 'bigint' ? x + 'n' : String(x)).join(' ')); kept.push(s, arr); }
  print(out[0]); for (const o of out) if (o !== out[0]) print('other:', o);
}).then(() => import('../wasm/lib.mjs')).then(({ mod, T, get, u, said, hash }) => {
  // The strings of js-string, all shared.
  const X = ['refnull', 'sextern'], R = ['ref', 'sextern'], N = ['refnull', 0], names = { concat: [[X, X], [R]], substring: [[X, 'i32', 'i32'], [R]], fromCharCode: [['i32'], [R]], fromCodePoint: [['i32'], [R]], length: [[X], ['i32']], charCodeAt: [[X, 'i32'], ['i32']], codePointAt: [[X, 'i32'], ['i32']], equals: [[X, X], ['i32']], compare: [[X, X], ['i32']], cast: [[X], [R]], test: [[X], ['i32']] }, list = Object.keys(names);
  const e = new WebAssembly.Instance(new WebAssembly.Module(mod({ types: list.map((n) => ({ p: names[n][0], r: names[n][1] })), imports: list.map((n, i) => ['wasm:js-string', n, 0, u(i)]), funcs: list.map((n, i) => ({ t: i, b: [names[n][0].map((_, k) => get(k)), 0x10, i], x: n })) }), { builtins: ['js-string'] }), {}).exports;
  const strings = ['', 'a', 'abc', '\u00e9', 'x\u4e2d\ud83d\ude00', '\ud83d', '\ude00', 'L'.repeat(50), 'left ' + String(Math.abs(-12345)) + ' and right part', ('0123456789ABCDEF' + 'y'.repeat(9)).slice(3, 24), '12', null, 5], ints = [0, 1, 2, 3, 12, 13, 49, 50, -1, 0x7fffffff, -0x80000000, 0xd83d, 0x1f600, 0x110000];
  const tell = (r) => typeof r === 'string' ? 's' + [...Array(r.length).keys()].map((i) => r.charCodeAt(i).toString(16)).join('.') : String(r); const first = {};
  for (let round = 0; round < 3; round++) { if (round) for (const f of Object.values(e)) %WasmTierUpFunction(f); for (const n of list) { const P = names[n][0], sets = P.map((t) => t === 'i32' ? ints : strings), all = sets.reduce((acc, s) => acc.flatMap((a) => s.map((x) => [...a, x])), [[]]), r = all.map((a) => { try { return tell(e[n](...a)); } catch (x) { return said(x); } });
    if (!round) { first[n] = r; print(n, r.length, hash(r.join('\n')), r.filter((_, i) => i % Math.ceil(r.length / 9) === 4).join(' ').slice(0, 300)); } else r.forEach((x, i) => { if (x !== first[n][i]) print(n, round, i, x, 'not', first[n][i]); }); } if (round === 1) gc(); }
}).catch((e) => print(e.stack));
