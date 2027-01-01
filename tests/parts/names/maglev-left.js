// Flags: --allow-natives-syntax --no-maglev-loop-peeling --maglev-object-tracking
// Tiers: default turbolev
// Nodes that Maglev makes for floats with holes, for numbers used as an index, and for constants that a number is held against. Each function is optimized by Maglev, asked, and asked again after each deopt.
const say = (v) => (Object.is(v, -0) ? '-0' : typeof v === 'object' && v ? '[' + Array.from(v, say).join() + ']' : typeof v === 'function' ? 'f' : String(v));
const ask = (name, make, warm, then) => { const f = make(), out = []; const one = (a) => { try { return say(f(...a)); } catch (e) { return e.constructor.name; } };
  for (let round = 0; round < 2; round++) for (const a of then) { %PrepareFunctionForOptimization(f); for (const w of warm) one(w); %OptimizeMaglevOnNextCall(f); one(warm[0]); out.push(one(a)); }
  // One code for all that follow, until it is thrown away.
  %PrepareFunctionForOptimization(f); for (const w of warm) one(w); %OptimizeMaglevOnNextCall(f); one(warm[0]); for (const a of then) out.push(one(a));
  print(name, out.join(' ')); };
const H = [1.5, , 3, -0, 4294967295, 2147483648, NaN, 0.5, 1, 2, -1, 1073741823, 1073741824, -1073741824, -1073741825, 2147483647, -2147483648, 1e300, Infinity], D = [], at = H.map((_, i) => i).concat(1, 40), S = [10, 20, 30, 40];
for (const x of H) D.push(x ?? 7.5);
const every = (f) => at.map((i) => [i]);
// An index that is a float, read past the end before: CheckedFloat64ToUint32, CheckedHoleyFloat64ToUint32.
ask('uint32', () => (i) => S[D[i]], [[9], [2], [11]], every());
ask('uint32 holey', () => (i) => S[H[i]], [[9], [2], [11]], every());
ask('uint32 math', () => (x) => S[x * 0.5], [[2], [4], [90]], [[0], [-0], [1], [2], [6], [7], [8], [-2], [NaN], [2 ** 33], [2 ** 32], [2 ** 34]]);
ask('uint32 string', () => (i) => 'abcd'[D[i]], [[9], [2], [11]], every());
ask('uint32 string holey', () => (i) => 'abcd'[H[i]], [[9], [2], [11]], every());
const TA = [new Uint8Array(0), new Uint8Array(2), new Uint8Array(3), new Uint8Array(9)];
ask('uint32 length', () => (k) => S[TA[k].length], [[1], [2], [3]], [[0], [1], [2], [3], [4]]);
ask('smi length', () => (k) => { const s = [1, 2]; s[0] = TA[k].length; return s; }, [[1], [2]], [[0], [1], [2], [3], [4]]);
ask('smi length known', () => (k) => { const n = TA[k].length, s = [1, 2]; s[n & 1] = n; return [n, s, n + 1, { n }.n]; }, [[1], [2]], [[0], [1], [2], [3], [4]]);
// Into an array of small integers: CheckedSmiTagHoleyFloat64.
ask('smi holey', () => (i) => { const s = [1, 2]; s[0] = H[i]; return s; }, [[2], [9], [8]], every());
ask('smi float', () => (i) => { const s = [1, 2]; s[0] = D[i]; return s; }, [[2], [9], [8]], every());
ask('smi field', () => { class P { constructor() { this.x = 1; } } return (i) => { const p = new P(); p.x = H[i]; return p.x; }; }, [[2], [9], [8]], every());
{ let cell = 1; const set = (v) => { cell = v; }; set(3); set(4); ask('smi cell', () => (i) => { cell = H[i]; return cell; }, [[2], [9], [8]], every()); }
// A choice between floats that may be holes.
ask('phi index', () => (i, c) => { const v = c ? H[i] : H[8]; return [S[v], v * 2]; }, [[8, true], [9, true], [8, false]], every());
ask('phi index true', () => (i, c) => { let v = 1.5; if (c) v = H[i]; const w = v * 0.5; return S[v] + w; }, [[8, true], [9, true], [2, true]], at.map((i) => [i, true]));
ask('phi smi', () => (i, c) => { const v = c ? H[i] : H[8]; const s = [1, 2]; s[0] = v; return [s[0], v * 1.5]; }, [[8, true], [9, true], [8, false]], at.map((i) => [i, true]));
ask('phi number', () => (i, c) => { const v = c ? H[i] : H[0]; const d = [1.5, 2.5]; d[1] = v; return [d[1], v * 1.5]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
ask('phi trunc', () => (i, c) => { const v = c ? H[i] : H[0]; return [v | 0, v * 1.5, v >>> 1, ~v]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
ask('phi loop', () => (i, n) => { let v = H[i], t = 0; for (let k = 0; k < n; k++) { t += v; v = H[(i + k) % 8]; } return [t, v, v | 0]; }, [[0, 1], [7, 2], [2, 1]], at.map((i) => [i, 1]).concat(at.map((i) => [i, 9])));
{ let any = {}; const put = (v) => { any = v; }; put('x'); put(1); put(2.5); ask('phi kept', () => (i, c) => { const v = c ? H[i] : H[0]; any = v; return [any, v * 1.5]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true])); }
{ let num = 1.5; const put = (v) => { num = v; }; put(2.5); put(3.5); ask('phi float cell', () => (i, c) => { const v = c ? H[i] : H[0]; num = v; const w = num; return [w, v * 1.5]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
  ask('float cell', () => (i) => { num = H[i]; return num; }, [[0], [7], [8]], every()); }
ask('phi math', () => (i, c) => { const v = c ? H[i] : H[0]; return [Math.max(v, 0), Math.abs(v), Math.floor(v), Number(v), +v, -v]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
ask('phi push', () => (i, c) => { const v = c ? H[i] : H[0], a = [0.5]; a.push(v); a.push(v * 2); return a; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
ask('phi compare', () => (i, c) => { const v = c ? H[i] : H[0]; return [v === undefined, v == null, v < 2, v === v, typeof v, !v]; }, [[0, true], [7, true], [8, false]], at.map((i) => [i, true]));
// A constant that a store must repeat: CheckFloat64SameValue.
globalThis.gConst = 1.5; globalThis.gZero = -0; globalThis.gNaN = NaN;
ask('constant', () => (a, b) => { gConst = a + b; return gConst; }, [[1, 0.5], [0.75, 0.75]], [[1, 0.5], [0.25, 1.25]]);
ask('constant -0', () => (a, b) => { gZero = a * b; return gZero; }, [[-0.5, 0], [0, -1.5]], [[-0.5, 0], [0, -1.5]]);
ask('constant NaN', () => (a, b) => { gNaN = a - b; return gNaN; }, [[Infinity, Infinity]], [[NaN, 0.5], [0.5, NaN]]);
globalThis.gThen = 1.5; ask('constant changed', () => (a, b) => { gThen = a + b; return gThen; }, [[1, 0.5]], [[1, 0.5], [1, 1], [0.5, 1], [-0, -0]]);
globalThis.gZ2 = -0; ask('constant 0', () => (a, b) => { gZ2 = a * b; return gZ2; }, [[-0.5, 0]], [[0.5, 0], [-0.5, 0]]);
{ let c = 1.5; const g = () => c; g(); ask('constant slot', () => (a, b) => { c = a + b; return g(); }, [[1, 0.5]], [[1, 0.5], [0.5, 1], [1, 1], [NaN, 1]]); }
// Truth of what is known.
ask('truth', () => (s) => { const n = s.length; return [Boolean(s), !s, !!s, s ? 1 : 2, n, s && 5, s || 6]; }, [['a'], ['bc']], [['a'], [''], ['x'.repeat(3)]]);
ask('truth string', () => (a, b) => { const s = `${a}${b}`; const t = !!s; return [t, Boolean(a + s)]; }, [['a', 'b'], ['bc', '']], [['a', ''], ['', ''], ['', 'q']]);
ask('truth smi', () => (i) => { const s = S[i] - 0; const v = S[i]; return [Boolean(v), !!v, !v, !!s]; }, [[1], [2]], [[1], [0], [7]]);
{ const Z = [0, 1, 2]; ask('truth zero', () => (i) => { const v = Z[i]; return [!!v, Boolean(v), !v]; }, [[1], [2]], [[1], [0], [2]]); }
// What has no single shape.
const its = [[1, 2], new Set([3]), new Map([[4, 5]]), 'ab', new Uint8Array([6]), (function* () { yield 7; })(), { [Symbol.iterator]() { return [8][Symbol.iterator](); } }, { a: 1, [Symbol.iterator]: Array.prototype.values, length: 0 }, { b: 1, c: 2, [Symbol.iterator]() { return { next() { return { done: true }; } }; } }];
ask('iterator', () => (k) => { let r = ''; for (const v of its[k]) r += v + ';'; return r; }, its.map((_, k) => [k]), its.map((_, k) => [k]).concat([[20]]));
ask('iterator spread', () => (k) => { const [x, y] = its[k]; return [x, y]; }, its.map((_, k) => [k]), its.map((_, k) => [k]).concat([[20]]));
const arrs = [[1, 2], [1.5, 2.5], [{}, 1], [1, , 2], [1.5, , 2], ['a', , {}], [], [[]], [undefined], Array(5)];
ask('literal', () => (k, v) => { const r = [...arrs[k], v, , v]; return [r.length, r.filter((x) => typeof x !== 'object').join('.')]; }, arrs.map((_, k) => [k, k % 2 ? 1 : 0.5]).concat(arrs.map((_, k) => [k, 'q'])), arrs.map((_, k) => [k, k]).concat(arrs.map((_, k) => [k, 2.5]), [[2, 's']]));
// Numbers that a function of Maglev's gives are small integers where they can be: so a place that saw only those is drawn in with the float itself, which may be a hole. The last argument says which of its uses a call takes.
const compiled = (f, warm) => { %PrepareFunctionForOptimization(f); for (const i of warm) f(i); %OptimizeMaglevOnNextCall(f); f(warm[0]); return f; };
const lh = () => compiled((i) => H[i], [2, 1, 9, 8]), ld = () => compiled((i) => D[i], [2, 9, 0, 8]), inside = at.filter((i) => i < H.length);
const three = () => inside.flatMap((i) => [[i, 1], [i, 2], [i, 3]]);
for (const [n, fresh] of [['holey', lh], ['float', ld]]) {
  ask(n + ' cell smi', () => { const l = fresh(); let c = 1; const put = (v) => { c = v; }; put(2); return (i, m) => { const v = l(i); if (m & 2) c = v; const r = [v, c]; c = 1; return r; }; }, [[2, 2], [9, 3], [7, 1]], three());
  ask(n + ' smi kept', () => { const l = fresh(); let k = 1.5; k = 's'; return (i, m) => { const v = l(i); if (m & 2) { const t = typeof v; k = v; return [t, k, v]; } return v; }; }, [[2, 2], [9, 3], [7, 1]], three());
  ask(n + ' smi start', () => { const l = fresh(); return (i, m) => { const v = l(i); if (m & 2) { const t = 'abcabc'.startsWith('bc', v); return [t, v, S[v]]; } return v; }; }, [[2, 2], [9, 3], [7, 1]], three());
  ask(n + ' smi push', () => { const l = fresh(); return (i, m) => { const v = l(i), a = [1, 2]; if (m & 2) a.push(v, 1); else a.push(1); return a; }; }, [[2, 2], [9, 3], [7, 1]], three());
  ask(n + ' smi ctor', () => { const l = fresh(); return (i, m) => { const v = l(i); if (m & 2) return new Array(v, v); return v; }; }, [[2, 2], [9, 3], [7, 1]], three());
  // In a loop the choice is a float for its uses there; what comes after it wants a small integer.
  const uses = { index: 'S[v]', typeofIndex: '[typeof v, S[v]]', typeofKeep: '[typeof v, v, [{}, v][1]]', startIndex: '["abcabc".startsWith("bc", v), S[v]]', startOnly: '"abc".startsWith("b", v) + " " + S[v]', start: '["abcabc".startsWith("bc", v), S[v], v]', startKeep: '["abcabc".startsWith("bc", v), v]', trunc: '[v | 0, v & 3, v]', typeofTrunc: '[typeof v, v | 0, v + 1]', shift: '[v << 1, v >>> 1]', array: '(() => { const a = [1, 2]; a[1] = v; return a; })()', char: '"abcdef".charCodeAt(v)', text: '`${v}`' };
  for (const [u, text] of Object.entries(uses)) ask(`${n} loop ${u}`, () => new Function('l', 'S', `return (n, j, m) => { // ${n}\n let v = l(8), w = 0; for (let i = 0; i < n; i++) { w += v * 1.5; v = l(j); } return m & 2 ? [w, ${text}] : w; }`)(fresh(), S), [[2, 8, 2], [2, 7, 1], [3, 9, 3], [1, 7, 1]], inside.flatMap((i) => [[2, i, 1], [1, i, 3]]).concat([[0, 0, 3]]));
}
{ const kept = []; for (const [u, text] of [['start', '["abcabc".startsWith("bc", n), "q", n]'], ['keep', '[{}, n][1]'], ['push', '(() => { const a = [1, 2]; a.push(n); return a; })()'], ['index', '[S[n], n, n * 0.5]'], ['cell', '(() => { let c = 1; c = n; return () => c; })()()']]) ask('length ' + u, () => new Function('TA', 'S', `return (k) => { const n = TA[k].length; return ${text}; }`)(TA, S), [[1], [2]], [[0], [1], [2], [3], [4]]); }
// An array as long as a number says, and its iterator: the length is held as the number was.
for (const [n, of, warm, asks] of [['float', (x) => x * 0.5, [[4], [8]], [[4], [0], [-0], [3], [-2], [2 ** 26], [2 ** 33], [NaN]]], ['holey', (i) => H[i], [[2], [9]], every()], ['length', (k) => TA[k].length, [[1], [2]], [[0], [1], [2], [3], [4]]]])
  for (const [m, text] of [['values', 'a.values().next().done'], ['keys', '(() => { const it = a.keys(); return [it.next().value, it.next().value, it.next().done]; })()'], ['loop', '(() => { let r = 0; for (const x of a) if (r++ > 9) break; return r; })()'], ['length', '[a.length, a.length + 0.5]']])
    ask(`array ${n} ${m}`, () => new Function('of', 'H', 'TA', `return (x) => { const a = new Array(${of.toString().replace(/^\(.*?\) => /, '').replace(/\b[ik]\b/g, 'x')}); return ${text}; }`)(of, H, TA), warm, asks.filter(([x]) => n !== 'holey' || !(H[x] > 1e6 && H[x] < 4e9)));
ask('constant cell', () => { let c = 1.5; const put = (v) => { c = v; }; return (a, b, t) => { const v = a + b; if (t) c = v; return [v, c]; }; }, [[1.5, 2], [1, 2.5]], [[1, 0.5, true], [0.75, 0.75, true], [1, 2.5], [1, 1, true], [1, 0.5, true]]);
ask('constant cell -0', () => { let c = -0; const put = (v) => { c = v; }; return (a, b, t) => { const v = a * b; if (t) c = v; return [v, c]; }; }, [[1.5, 0.5], [1, 2.5]], [[-0.5, 0, true], [0, -1.5, true], [0.5, 0, true]]);
ask('constant cell NaN', () => { let c = NaN; const put = (v) => { c = v; }; return (a, b, t) => { const v = a * b; if (t) c = v; return [v, c]; }; }, [[1.5, 0.5], [1, 2.5]], [[NaN, 0, true], [Infinity, 0, true], [0.5, 1, true]]);
// Iterators found by a road that no compiler draws in.
{ const p = new Proxy([5, 6], {}), bad = new Proxy({}, {}), notObject = new Proxy({ [Symbol.iterator]() { return 1; } }, {}), sum = () => (x) => { let r = ''; for (const v of x) r += v + ';'; return r; }; ask('iterator of a proxy', sum, [[p]], [[p], [[3]], [5], [bad], [notObject], [undefined]]); ask('spread of a proxy', () => (x) => [...x, 1], [[p]], [[p], [[3]], [bad]]); }
