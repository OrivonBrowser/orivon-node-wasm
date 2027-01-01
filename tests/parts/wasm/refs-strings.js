// Flags: --expose-gc
// The functions of `wasm:js-string`, on strings of every make: flat ones of one and two bytes, some that wait to be put together, parts of others, ones that stand for another, and what is no string.
const u = (n) => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = (l) => [...u(l.length), ...l.flat()], sec = (id, b) => [id, ...u(b.length), ...b], str = (s) => vec([...s].map((c) => c.charCodeAt()));
const I = 0x7f, E = 0x6f, R = [0x64, 0x6f], ARR = [0x63, 0];
const API = [['cast', [E], [R]], ['test', [E], [I]], ['length', [E], [I]], ['charCodeAt', [E, I], [I]], ['codePointAt', [E, I], [I]], ['equals', [E, E], [I]], ['compare', [E, E], [I]], ['concat', [E, E], [R]], ['substring', [E, I, I], [R]], ['fromCharCode', [I], [R]], ['fromCodePoint', [I], [R]],
  ['fromCharCodeArray', [ARR, I, I], [R]], ['intoCharCodeArray', [E, ARR, I], [I]]];
const n = API.length, sigs = [[0x5e, 0x77, 1], ...API.map(([, p, r]) => [0x60, ...vec(p.map((x) => [x].flat())), ...vec(r.map((x) => [x].flat()))]), [0x60, ...vec([[I]]), ...vec([ARR])], [0x60, ...vec([ARR, [I]]), ...vec([[I]])], [0x60, ...vec([[E], [E]]), ...vec([[I]])]];
// Each through a function of the module's own; `new`, `at`; and one that adds up what many calls in a loop say, with the string in a local.
const own = API.map(([, p], i) => [1 + i, [0, ...p.flatMap((_, k) => [0x20, k]), 0x10, i, 0x0b]]);
const more = [[n + 1, [0, 0x20, 0, 0xfb, 7, 0, 0x0b]], [n + 2, [0, 0x20, 0, 0x20, 1, 0xfb, 0x0d, 0, 0x0b]], [n + 3, [1, 3, I, 3, 0x40, 0x20, 3, 0x20, 0, 0x10, 2, 0x49, 4, 0x40, 0x20, 2, 0x20, 0, 0x20, 3, 0x10, 3, 0x6a, 0x20, 0, 0x20, 1, 0x10, 5, 0x6a, 0x21, 2, 0x20, 3, 0x41, 1, 0x6a, 0x21, 3, 0x0c, 1, 0x0b, 0x0b, 0x20, 2, 0x0b]]];
const funcs = [...own, ...more], names = [...API.map(([k]) => k), 'new', 'at', 'sum'];
const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(sigs)), ...sec(2, vec(API.map(([k], i) => [...str('wasm:js-string'), ...str(k), 0, i + 1]))), ...sec(3, vec(funcs.map(([t]) => [t]))), ...sec(7, vec(names.map((k, i) => [...str(k), 0, n + i]))), ...sec(10, vec(funcs.map(([, b]) => [...u(b.length), ...b])))]);
const x = new WebAssembly.Instance(new WebAssembly.Module(bytes, { builtins: ['js-string'] }), {}).exports;
const long = 'abcdefghijklmnopqrstuvwxyz'.repeat(3), wide = long.slice(0, 20) + '\u20ac\ud83d\ude00' + long;
const cons = () => long + wide, flat = cons(); flat.charCodeAt(3); const thin = ['th', 'in string that is long enough'].join(''); ({})[thin]; const thin2 = ('th' + String(['in string that is long enough'])); ({ [thin2]: 1 })[thin2];
const S = { empty: '', one: 'x', long, wide, cons: cons(), flat, slice: long.slice(5, 40), slice2: wide.slice(5, 40), thin2, number: String(12345.5), null: null, undefined, seven: 7, half: 1.5, object: {}, symbol: Symbol('a'), boxed: Object('abc') };
const t = (f) => { try { const v = f(); return typeof v === 'string' ? `${v.length}:${escape(v.slice(-12))}` : v; } catch (e) { return `${e.name}: ${e.message}`; } };
for (const k in S) {
  print(k, 'cast', t(() => x.cast(S[k])), 'test', x.test(S[k]), 'length', t(() => x.length(S[k])), 'from code', t(() => x.intoCharCodeArray(S[k], x.new(120), 1)));
  for (const i of [0, 1, 21, 25, 77, 78, 1000, -1]) print(' ', i, t(() => x.charCodeAt(k === 'cons' ? cons() : S[k], i)), t(() => x.codePointAt(S[k], i)), t(() => x.substring(k === 'cons' ? cons() : S[k], i, 30)));
  for (const j in S) print(' ', j, t(() => x.equals(S[k], S[j])), t(() => x.compare(S[k], S[j])), t(() => x.concat(S[k], S[j])));
  print('  sum', t(() => x.sum(S[k], 'x')), t(() => x.sum(k === 'cons' ? cons() : S[k], S[k])));
}
for (const c of [0, 65, 255, 256, 0x20ac, 0xd83d, 65535, 65536 + 65, -1, 0x1f600, 0x10ffff, 0x110000]) print(c, t(() => x.fromCharCode(c)), t(() => x.fromCodePoint(c)));
const a = x.new(10); print(x.intoCharCodeArray('hello\u20ac', a, 3), Array.from({ length: 10 }, (_, i) => x.at(a, i)).join()); for (const [b, e] of [[0, 10], [3, 8], [3, 9], [9, 3], [0, 11], [-1, 3], [10, 10]]) print(b, e, t(() => x.fromCharCodeArray(a, b, e)));
print(t(() => x.fromCharCodeArray(null, 0, 0)), t(() => x.intoCharCodeArray('a', null, 0)), t(() => x.intoCharCodeArray('hello', a, 6)), t(() => x.intoCharCodeArray('', a, 10)));
print(t(() => { for (let h = 'y'.repeat(2 ** 20); ;) h = x.concat(h, h); }));
{ let s = 0; for (let i = 0; i < 3000; i++) { const v = x.concat(x.fromCharCode(65 + i % 26), String(i)); s = s * 31 + x.charCodeAt(v, 0) + x.length(v) + x.charCodeAt(x.substring(v, 1, 9), 0) | 0; if (i % 500 === 0) gc({ type: 'minor' }); } print(s); }
