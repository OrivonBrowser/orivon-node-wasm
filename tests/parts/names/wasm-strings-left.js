// Flags: --allow-natives-syntax --wasm-stringref --wasm-shared --expose-gc --wasm-imported-strings-utf8
// Tiers: liftoff wasmturbo wasmtier default
// What WebAssembly imports from JavaScript and V8 knows by itself: methods of strings, numbers and views given as bound calls, and the encoders of text, for shared strings too. Asked three times: before the code is optimized, by optimized code, and by code that must not assume the import (another instance gave another function).
import('../wasm/lib.mjs').then(({ mod, T, get, i32, u, said, hash }) => {
  T.string = 0x67; T.sextern = [0x65, 0x6f]; T.bytes = 0; T.sbytes = 1;
  const call = Function.prototype.call, bind = (f) => call.bind(f), P = DataView.prototype, S = ['refnull', 'string'], RS = ['ref', 'string'], E = 'extern', A = ['refnull', 0], RA = ['ref', 0], SA = ['refnull', 1], RSA = ['ref', 1], SE = ['refnull', 'sextern'], RSE = ['ref', 'sextern'];
  const tell = (v) => typeof v === 'string' ? JSON.stringify(v) : typeof v === 'bigint' ? v + 'n' : Object.is(v, -0) ? '-0' : typeof v === 'object' && v ? 'object' : String(v);
  const types = (sig) => [[0x5e, 0x78, 1], [0x65, 0x5e, 0x78, 1], { p: sig[0], r: sig[1] }];
  const strings = ['', 'a', 'ABC', 'xxfooxx', 'xxnullxx', '\u00c4\u00d6\u0130I', '\u0391\u03a3', '\ud800x', '\ud83d\ude00', 'A'.repeat(40) + 'b', 'left Part and ' + String(Math.abs(-12345)) + ' Right', ('0123456789ABCDEFGHIJ' + 'x'.repeat(9)).slice(3, 24), '1.5', ' -0x1f ', '-0', '1e400', 'Infinityx', '.', '12345678901234567890'];
  const ints = [0, 1, -1, 2, 5, 7, 40, 0x20000000, 0x40000000, 0x7fffffff, -0x80000000];
  const ask = (name, sig, real, other, args, { builtins, one } = {}) => {
    const bytes = mod({ types: types(sig), imports: [[builtins ?? 'm', name.split(' ')[0], 0, u(2)]], funcs: [{ t: 2, b: [sig[0].map((_, k) => get(k)), 0x10, 0], x: 'f' }] });
    const imports = (f) => ({ m: { [name.split(' ')[0]]: f } }), out = []; let module; try { module = new WebAssembly.Module(bytes, builtins ? { builtins: [builtins.slice(5)] } : {}); } catch (e) { print(name, said(e)); return; }
    const make = (f) => new WebAssembly.Instance(module, imports(f)).exports.f, one1 = (f, a) => { try { return tell(f(...a)); } catch (e) { return e.name + ' ' + e.message; } };
    const f = make(real); for (const a of args) out.push(one1(f, a)); print(name, args.length > 80 ? hash(out.join('\n')) + ' ' + out.filter((_, i) => i % Math.ceil(args.length / 24) === 0).join(' ') : out.join(' '));
    for (let round = 0; round < 3; round++) { if (round < 2) %WasmTierUpFunction(f); if (round === 1) for (let i = 0; i < 100; i++) one1(f, args[i % args.length]); if (round === 2) { if (!other) break; const g = make(other); print(name, 'other', one1(g, args[0]), one1(g, args[1])); } args.forEach((a, i) => { const r = one1(f, a); if (r !== out[i]) print(name, 'round', round, i, r, 'not', out[i]); }); }
  };
  for (const [n, s, r] of [['null', S, S], ['', RS, RS]]) {
    ask('toLowerCase ' + n, [[s], [r]], bind(String.prototype.toLowerCase), () => 'foo', [...strings, null].map((x) => [x]));
    ask('indexOf ' + n, [[s, s, 'i32'], ['i32']], bind(String.prototype.indexOf), () => 77, strings.flatMap((x) => ['', 'foo', 'x', 'A', null].flatMap((y) => ints.slice(0, 7).map((i) => [x, y, i]))).concat(ints.map((i) => ['xxfooxx', 'foo', i]), [[null, 'a', 0], [null, null, 0], ['', null, 0]]));
    ask('parseFloat ' + n, [[s], ['f64']], parseFloat, () => 77, [...strings, null].map((x) => [x]));
    ask('toString int ' + n, [['i32', 'i32'], [r]], bind(Number.prototype.toString), () => 'foo', ints.flatMap((x) => [2, 10, 16, 36, 1, 37, 0, -10].map((y) => [x, y])));
    ask('toString float ' + n, [['f64'], [r]], bind(Number.prototype.toString), () => 'foo', [0, -0, 1, 1.5, -1234.5, NaN, Infinity, -Infinity, 1e21, 1e-7, 2 ** 53, 5e-324, 1.7976931348623157e308, 0.1 + 0.2].map((x) => [x]));
    ask('toLocaleLowerCase ' + n, [[s, s], [r]], bind(String.prototype.toLocaleLowerCase), () => 'foo', [['I', 'az'], ['ABC', 'en'], ['ABC', null], [null, 'en'], ['I', 'zz-']]);
  }
  ask('indexOf extern', [[E, E, 'i32'], ['i32']], bind(String.prototype.indexOf), () => 77, [['xxfooxx', 'foo', 0], ['xxfooxx', 'foo', 3], [null, 'a', 0], [5, '5', 0], ['5', 5, 0]]);
  // Views: every kind, both orders of bytes, at each side of the end, with a buffer that was given away, one that shrank, and what is no view.
  const fresh = () => { const b = new ArrayBuffer(24); new Uint8Array(b).set([0x80, 1, 2, 0xff, 0xf0, 0x7f, 6, 0x87, 8, 9, 0x8a, 11, 0xc0, 13, 14, 15]); return b; };
  const gone = new DataView(fresh()); gone.buffer.transfer(); const rb = new ArrayBuffer(24, { maxByteLength: 48 }), shrunk = new DataView(rb, 8, 16), tracking = new DataView(rb, 8); rb.resize(12); const rb2 = new ArrayBuffer(16, { maxByteLength: 48 }), after = new DataView(rb2, 12); rb2.resize(8); const gs = new SharedArrayBuffer(16, { maxByteLength: 32 }), gsv = new DataView(gs, 4); gs.grow(20);
  const views = [new DataView(fresh()), new DataView(fresh(), 3, 9), new DataView(new SharedArrayBuffer(16)), gone, shrunk, tracking, after, gsv, null, {}, new Uint8Array(8), 5], sizes = { Int8: 1, Uint8: 1, Int16: 2, Uint16: 2, Int32: 4, Uint32: 4, Float32: 4, Float64: 8, BigInt64: 8, BigUint64: 8 };
  const wt = (k) => /Big/.test(k) ? 'i64' : k === 'Float32' ? 'f32' : k === 'Float64' ? 'f64' : 'i32', vals = (k) => /Big/.test(k) ? [0x8001020304050607n, -2n] : /Float/.test(k) ? [1.5, NaN, -0] : [0x81828384 | 0, 7];
  for (const [k, size] of Object.entries(sizes)) { const at = [0, 1, 8 - size, 9 - size, 24 - size, 25 - size, -1, 0x7fffffff, -0x80000000]; const order = size > 1 ? ['i32'] : [], orders = size > 1 ? [[0], [1], [2]] : [[]];
    ask('get' + k, [[E, 'i32', ...order], [wt(k)]], bind(P['get' + k]), () => /Big/.test(k) ? 7n : 7, views.flatMap((v) => at.flatMap((i) => orders.map((o) => [v, i, ...o]))));
    ask('set' + k, [[E, 'i32', wt(k), ...order], []], bind(P['set' + k]), () => {}, views.flatMap((v) => at.flatMap((i) => orders.flatMap((o) => vals(k).map((x) => [v, i, x, ...o])))));
    for (const v of views.slice(0, 3)) print(k, [...new Uint8Array(v.buffer)].join()); }
  ask('byteLength', [[E], ['f64']], bind(Object.getOwnPropertyDescriptor(P, 'byteLength').get), () => 7, views.map((v) => [v]));
  // Text from and to arrays of bytes, and from bytes of the module without an array between.
  const utf8 = [0x61, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80, 0xff, 0xc3, 0xed, 0xa0, 0x80, 0x62, 0x41, 0x42, 0x43, 0x44];
  for (const [kind, X, R, arr, at, sh] of [['plain', E, ['ref', 'extern'], RA, 0, 0], ['shared', SE, RSE, RSA, 1, 1]]) { const N = ['refnull', at];
    const m = { types: [[0x5e, 0x78, 1], [0x65, 0x5e, 0x78, 1], { p: [N, 'i32', 'i32'], r: [R] }, { p: [X], r: [arr] }, { p: [X], r: ['i32'] }, { p: [X, N, 'i32'], r: ['i32'] }, { p: ['i32', 'i32'], r: [R] }, { p: [X, 'i32'], r: ['i32'] }, { p: ['i32', 'i32', 'i32', 'i32'], r: [R] }],
      imports: [['wasm:text-decoder', 'decodeStringFromUTF8Array', 0, u(2)], ['wasm:text-encoder', 'encodeStringToUTF8Array', 0, u(3)], ['wasm:text-encoder', 'measureStringAsUTF8', 0, u(4)], ['wasm:text-encoder', 'encodeStringIntoUTF8Array', 0, u(5)]],
      funcs: [{ t: 8, b: [get(0), get(1), 0xfb, 9, at, 0, get(2), get(3), 0x10, 0], x: 'from' }, { t: 7, l: [arr, 'i32', 'i32'], b: [get(0), 0x10, 1, 0x21, 2, 0x20, 2, 0xfb, 15, 0x21, 4, i32(17), 0x21, 3, 2, 0x40, 3, 0x40, get(4), 0x45, 0x0d, 1, get(4), i32(1), 0x6b, 0x22, 4, 0x1a, get(3), i32(31), 0x6c, get(2), get(4), 0xfb, 13, at, 0x6a, 0x21, 3, 0x0c, 0, 0x0b, 0x0b, get(3), get(2), 0xfb, 15, 0x6a], x: 'to' },
        { t: 4, b: [get(0), 0x10, 2], x: 'measure' }, { t: 7, l: [arr], b: [i32(1), i32(12), 0xfb, 6, at, 0x21, 2, get(0), get(2), get(1), 0x10, 3], x: 'into' }], data: [[1, utf8.length, ...utf8]] };
    let e; try { e = new WebAssembly.Instance(new WebAssembly.Module(mod(m), { builtins: ['text-decoder', 'text-encoder'] }), {}).exports; } catch (x) { print(kind, said(x)); continue; }
    for (let round = 0; round < 3; round++) { if (round) for (const f of Object.values(e)) %WasmTierUpFunction(f); const one = (f, ...a) => { try { return tell(f(...a)); } catch (x) { return said(x); } };
      print(kind, 'from', [[0, 20, 0, 20], [0, 10, 0, 10], [1, 2, 0, 2], [2, 9, 0, 9], [16, 4, 1, 3], [0, 20, 3, 2], [0, 20, 5, 25], [15, 6, 0, 1], [20, 0, 0, 0], [21, 0, 0, 0], [-1, 1, 0, 1], [0x3fffffff, 1, 0, 1], [0x7fffffff, 1, 0, 1], [0, -1, 0, 0], [0, 4, 2, 9], [0, 4, 3, 1]].map((a) => one(e.from, ...a)).join(' '));
      for (const f of ['to', 'into']) print(kind, f, [...strings, null, 5].map((x) => one(e[f], x, 0)).join(' ')); print(kind, 'measure', [...strings, null, 5].map((x) => one(e.measure, x)).join(' ')); print(kind, 'into', ['', 'abc', '\u00e9\u20ac', 'abcdefghijklm'].flatMap((x) => [0, 9, 10, 12, 13, -1].map((i) => one(e.into, x, i))).join(' ')); if (round === 1) gc(); } }
  // Functions that JavaScript has not seen yet, given to it by code and wrappers of every tier.
  { const F = 'func', out = []; const m = { types: [{ p: ['i32'], r: ['i32'] }, { p: ['i32'], r: [F] }, { p: [F], r: ['i32'] }, { p: [], r: [F, F] }], imports: [['m', 'take', 0, u(2)]], tables: [[0x70, 0, 40]], funcs: [{ t: 1, b: [get(0), 0x25, 0], x: 'give' }, { t: 2, b: [get(0), 0x10, 0], x: 'pass' }, { t: 0, b: [get(0), 0x25, 0, 0x10, 0], x: 'takeOf' }, { t: 3, b: [0xd2, 37, 0xd2, 38], x: 'two' }, ...Array.from({ length: 36 }, (_, i) => ({ t: 0, b: [get(0), i32(i), 0x6a] }))], elems: [[0, ...i32(0), 0x0b, 36, ...Array.from({ length: 36 }, (_, i) => i + 5)]] };
    const e = new WebAssembly.Instance(new WebAssembly.Module(mod(m)), { m: { take: (f) => f === null ? -1 : typeof f === 'function' ? f(100) : -2 } }).exports;
    for (let i = 0; i < 36; i++) { if (i === 6) for (const k of ['give', 'pass', 'takeOf', 'two']) %WasmTierUpFunction(e[k]); if (i === 12) for (let k = 0; k < 2000; k++) { e.give(k % 3); e.takeOf(k % 3); } const g = i % 2 ? e.give(i)(1) : e.takeOf(i); out.push(g); if (i === 20) gc(); } print(out.join(), e.give(37), e.takeOf(37), e.give(3) === e.give(3), e.give(3).name, said((() => { try { return e.pass(e.give); } catch (x) { return x; } })()), e.two().map((f) => f(1)).join()); }
}).catch((e) => print(e.stack));
