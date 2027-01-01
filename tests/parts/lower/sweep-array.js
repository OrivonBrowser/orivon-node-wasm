// Every function of Array on arrays of each kind of elements, with holes, frozen, of a species, on things like arrays and on what is none.
load(new Error().stack.match(/(\/.*\/)[^/]*\.js/)[1] + 'common.inc');
class Sub extends Array {} class Other extends Array { static get [Symbol.species]() { return Array; } }
const receivers = [() => [], () => [3, 1, 2, 1], () => [1.5, -0, NaN, 2.5], () => ['b', { x: 1 }, null, undefined, 'a'], () => [1, , 3, , 5], () => [1.5, , NaN], () => ['x', , [1, [2]]], () => Object.freeze([1, 2, 3]), () => Object.seal(['p', 'q']), () => Sub.from([4, 5, 6]), () => Other.of(7, 8), () => { const a = [1, 2, 3]; a[40] = 9; return a; }, () => ({ length: 3, 0: 'x', 2: 'z' }), () => new Proxy([1, 2, 3], {}), () => 'str', () => new Uint8Array([5, 4, 6]), () => (function () { return arguments; })(1, 2, 3), () => undefined];
const one = Object.values(V).map((m) => [m]);
const few = [V.u, V.z, V.one, V.m1, V.three, V.nan, V.inf, V.minf, V.f, V.a, V.vo, V.id, V.cmp, V.thr], less = [V.u, V.z, V.one, V.m1, V.inf, V.o, V.cmp];
const tuples = [[], ...one, ...product(few, few), ...product(less, less, less), [V.z, V.one, V.a, V.u, V.dbl], [V.one, V.one, V.holes, V.o, V.n, V.three]];
for (const [n, f, k, how] of functionsOf('Array.prototype', Array.prototype)) for (const [i, r] of receivers.entries()) sweep(n + '/' + i, f, k, [r], how === 'get' ? [[]] : i < 5 ? tuples : tuples.slice(0, 90), how);
for (const [n, f, k, how] of functionsOf('Array', Array, ['fromAsync'])) sweep(n, f, k, [() => Array, () => Sub, () => Object, () => undefined], how === 'get' ? [[]] : tuples, how);
const small = tuples.filter((t) => !(t.length === 1 && typeof t[0]() === 'number' && t[0]() > 1e6));
sweep('new Array', Array, 'x', [() => undefined], small, 'new'); sweep('Array()', Array, 'x', [() => undefined], small, 'call');
