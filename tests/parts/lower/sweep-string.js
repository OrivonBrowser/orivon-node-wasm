// Every function of String on short, long, sliced, joined, one and two byte strings.
load(new Error().stack.match(/(\/.*\/)[^/]*\.js/)[1] + 'common.inc');
const cons = () => { let s = 'left-side-of-a-rope'; for (let i = 0; i < 3; i++) s += i + 'right-side'; return s; }, sliced = () => ('0123456789abcdefghijklmnopqrstuvwxyz' + 'q').slice(3, 30);
const receivers = [() => '', () => 'abcabc', () => ' \t\u00a0Mixed CASE \u00df\ufeff', () => 'x\ud83d\ude00y\ud83dz\u0130i\u0307', cons, sliced, () => 12.5, () => new String('obj'), () => null, () => ['ab', 'c'], () => 'a-b-c\u2028'];
const S = { ab: () => 'ab', b: () => 'b', dash: () => '-', sur: () => '\ud83d', nfd: () => 'NFD', dol: () => "[$&$1$`$'$$]", rei: () => /B/gi, rey: () => /[a-c]/y, reu: () => /./gu, rs: () => ({ [Symbol.replace]: () => 'R', [Symbol.split]: () => 'S', [Symbol.match]: () => 'M', [Symbol.matchAll]: () => 'A', [Symbol.search]: () => 'F' }) };
const few = [V.u, V.z, V.one, V.m1, V.three, V.nan, V.inf, V.a, V.re, V.id, V.thr, V.vo, ...Object.values(S)], one = [...Object.values(V), ...Object.values(S)].map((m) => [m]);
for (const [n, f, k, how] of functionsOf('String.prototype', String.prototype)) {
  const args = how === 'get' ? [[]] : /repeat|pad/.test(n) ? [[], ...product([V.u, V.z, V.one, V.m1, V.three, V.nan, V.minf, V.f, V.vo, V.thr, V.holes, () => 41, () => '64'], [V.u, V.a, V.s, V.uni, S.ab, V.n, V.thr])] : [[], ...one, ...product(few, few), ...product([V.z, V.a], [V.u, V.one], [V.u, V.three])];
  sweep(n, f, k, receivers, args, how); }
for (const [n, f, k, how] of functionsOf('String', String)) sweep(n, f, k, [() => String], [[], ...one, ...product(few, few), [() => ({ raw: ['a', 'b', 'c'] }), V.one, V.s3], [() => ({ raw: { length: 2, 0: 'p', 1: 'q' } }), V.uni]], how);
sweep('new String', String, 'x', [() => undefined], [[], ...one], 'new'); sweep('String()', String, 'x', [() => undefined], [[], ...one], 'call');
for (const f of [parseInt, parseFloat, isNaN, isFinite, encodeURI, encodeURIComponent, decodeURI, decodeURIComponent, escape, unescape]) sweep(f.name, f, 'x', [() => undefined], [[], ...one, ...product([() => '0x1fz', () => ' -12.5e3x', () => '1e1000', () => '%41%zz', () => '%E2%82%AC', () => '%u20ac%', () => '\ud800', () => '101', V.b1], [V.u, () => 2, () => 16, () => 36, () => 37, V.one, V.s3])], 'call');
