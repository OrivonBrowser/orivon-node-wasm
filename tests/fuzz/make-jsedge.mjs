// Random functions of a few operations each, whose kinds of numbers a compiler learns first and which then get the values at the edges of those kinds: what a processor does in one
// instruction and WebAssembly in several, or not at all. 64-bit integers in two halves, divisions, shifts, conversions, every kind of element with every access of Atomics and DataView,
// loops of Array.prototype that a compiler writes into its code and whose function leaves it by a deopt or a throw, and every way to call with too few and too many arguments.
// Left out as the C library's or a 32-bit processor's own: Math.pow and Math.atan2, whose last bit differs, and offsets of a DataView of 4 GB, which are a RangeError before they are a TypeError.
// The same for the same seed; `program(seed)` gives the text, which calls out(value) for all that is compared. The bits of a NaN are never looked at.
export function program(seed) {
  let s = seed >>> 0, h = 0x1b873593;
  const next = () => { h = (h + 0x9e3779b9) >>> 0; let t = Math.imul(h ^ s ^ (h >>> 16), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); s = (s + (t | 1)) >>> 0; return (t ^ (t >>> 16)) >>> 0; };
  const R = (n) => next() % n, P = (p) => R(1000) < p * 1000, one = (...a) => a[R(a.length)], some = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const lines = [];
  // A minus before a negative number is the operator --, and the whole program no program.
  const sign = (op, x) => op + (op === '-' && x[0] === '-' ? ' ' : '') + x;
  // The values: a kind to learn from, and all that may come after.
  const SMI = ['0', '1', '-1', '2', '7', '-8', '31', '32', '33', '255', '-256', '65535', '1073741823', '-1073741824'];
  const INT = [...SMI, '1073741824', '-1073741825', '2147483647', '-2147483648', '2147483646'];
  const NUM = [...INT, '-0', '0.5', '-0.5', '1.5', '2.5', '-1.5', '2147483648', '4294967295', '4294967296', '-2147483649', '-4294967297', '9007199254740991', '-9007199254740992', '9223372036854775807', '-9223372036854775808', '18446744073709551616', '1e21', '5e-324', '1.7976931348623157e308', '3.4028235677973366e38', '1.401298464324817e-45', '65504', '65520', '5.960464477539063e-8', '0.1', '0.49999999999999994', '4503599627370495.5', 'NaN', 'Infinity', '-Infinity'];
  const BIG = ['0n', '1n', '-1n', '2n', '-2n', '63n', '64n', '65n', '31n', '32n', '33n', '0x7fffffffn', '0x80000000n', '-0x80000000n', '0xffffffffn', '0x100000000n', '-0x100000000n', '0x7fffffffffffffffn', '-0x8000000000000000n', '0xffffffffffffffffn', '0x10000000000000000n', '-0x7fffffffffffffffn', '0x123456789abcdef0n', '-0x123456789abcdef1n', '0xffffffff00000000n', '0x00000001ffffffffn'];
  const ODD = ['undefined', 'null', 'true', 'false', "''", "'12'", "' 0x1f '", "'a'", '[]', '[5]', '({})', '({ valueOf() { return 3; } })', "({ toString() { return '9'; } })"];
  const SETS = { smi: SMI, int: INT, num: NUM, big: BIG };
  // --- arithmetic of numbers
  const leaf = (v, d) => P(0.75) ? one(...v) : one('1', '2', '3', '-1', '0', '31', '16', '5', '-7', '10', '0.5', '2147483647', '-2147483648', '4294967295', '1e10');
  const num = (v, d) => d <= 0 ? leaf(v) : one(
    () => `(${num(v, d - 1)} ${one('+', '-', '*', '/', '%', '&', '|', '^', '<<', '>>', '>>>', '+', '-', '*', '%')} ${num(v, d - 1)})`,
    () => `(${num(v, d - 1)} ${one('/', '%', '/')} ${num(v, d - 1)} | 0)`, () => `(${num(v, d - 1)} ${one('/', '%', '*', '+')} ${num(v, d - 1)} >>> 0)`,
    () => `(${num(v, d - 1)} ${one('+', '-', '*', '/', '%')} ${one('-1', '2', '3', '0', '7', '8', '-8', '10', '1000', '0.5')})`,
    () => `(${sign(one('-', '~', '+', '!'), num(v, d - 1))})`, () => `Math.${one('abs', 'floor', 'ceil', 'round', 'trunc', 'sign', 'fround', 'f16round', 'clz32', 'sqrt')}(${num(v, d - 1)})`,
    () => `Math.${one('imul', 'max', 'min', 'max', 'min')}(${num(v, d - 1)}, ${num(v, d - 1)})`, () => `Math.${one('max', 'min', 'hypot')}(${num(v, d - 1)}, ${num(v, d - 1)}, ${num(v, d - 1)})`,
    () => `(${num(v, d - 1)} ${one('<', '>', '<=', '>=', '==', '===', '!=')} ${num(v, d - 1)} ? ${num(v, d - 1)} : ${num(v, d - 1)})`,
    () => `(${num(v, d - 1)} ${one('|', '&', '>>', '<<', '>>>', '^')} ${one('0', '1', '31', '32', '255', '65535', '-1', '-65536')})`,
    () => `((${num(v, d - 1)} << ${one('24', '16', '8')}) >> ${one('24', '16', '8')})`, () => `(${num(v, d - 1)} >>> ${one('0', '1', '31')})`,
    () => `Number(${num(v, d - 1)})`, () => `(${num(v, d - 1)}, ${num(v, d - 1)})`, () => `(${one('Object.is', 'Math.max')}(${num(v, d - 1)}, -0) ? 1 : ${num(v, d - 1)})`,
    () => `(Number.${one('isInteger', 'isSafeInteger', 'isNaN', 'isFinite')}(${num(v, d - 1)}) ? ${num(v, d - 1)} : ${num(v, d - 1)})`)();
  // --- arithmetic of 64-bit integers
  const wrap = () => `BigInt.as${one('Int', 'Uint')}N(${P(0.75) ? 64 : one('0', '1', '8', '31', '32', '33', '53', '63', '65', '128')}, `;
  const big = (v, d) => d <= 0 ? (P(0.8) ? one(...v) : one(...BIG)) : one(
    () => `${wrap()}${big(v, d - 1)} ${one('+', '-', '*', '&', '|', '^', '+', '-', '*')} ${big(v, d - 1)})`, () => `${wrap()}${big(v, d - 1)} ${one('/', '%')} ${big(v, d - 1)})`,
    () => `${wrap()}${big(v, d - 1)} ${one('<<', '>>')} ${one('0n', '1n', '31n', '32n', '33n', '63n', '64n', '65n', '-1n', '-32n', '-64n', '(' + one(...v) + ' & 127n)', '(' + one(...v) + ' & 63n)')})`,
    () => `${wrap()}${sign(one('-', '~'), big(v, d - 1))})`, () => `${wrap()}${big(v, d - 1)})`, () => `(${big(v, d - 1)} ${one('<', '>', '<=', '>=', '==', '===', '!=')} ${big(v, d - 1)} ? ${big(v, d - 1)} : ${big(v, d - 1)})`,
    () => `BigInt(Number(${big(v, d - 1)}) | 0)`, () => `(${big(v, d - 1)} ? ${big(v, d - 1)} : 5n)`)();
  // --- the elements of buffers
  const KINDS = [['Int8', 1], ['Uint8', 1], ['Int16', 2], ['Uint16', 2], ['Int32', 4], ['Uint32', 4], ['BigInt64', 8], ['BigUint64', 8], ['Float16', 2], ['Float32', 4], ['Float64', 8], ['Uint8Clamped', 1]];
  const element = (i) => {
    const [kind, size] = one(...KINDS), b = kind.startsWith('Big'), float = kind.startsWith('Float'), value = b ? `(typeof x === 'bigint' ? x : 7n)` : `(typeof x === 'bigint' ? 5 : x)`, atomic = !float && kind !== 'Uint8Clamped';
    const at = one('i', 'i & 3', '(i & 1) + 1', 'i | 0'), body = [];
    const buffer = P(0.4) ? `new SharedArrayBuffer(${one('64', '64, { maxByteLength: 128 }')})` : `new ArrayBuffer(${one('64', '64', '64, { maxByteLength: 128 }')})`;
    lines.push(`const b${i} = ${buffer}, t${i} = new ${kind}Array(b${i}${one('', `, ${size * R(3)}`, `, ${size * R(3)}, 4`)}), v${i} = new DataView(b${i}${one('', ', 1', ', 3, 40')});`);
    for (let n = 1 + R(4); n > 0; n--) body.push(one(
      () => `t${i}[${at}] = ${value};`, () => `r.push(t${i}[${at}]);`, () => `t${i}[${at}] ${one('+', '-', '*')}= ${b ? '3n' : one('1', '0.5', '-1')};`, () => `r.push(t${i}[${at}]++);`,
      () => atomic ? `r.push(Atomics.${one('add', 'sub', 'and', 'or', 'xor', 'exchange', 'store')}(t${i}, ${at}, ${value}));` : `r.push(t${i}.at(${at}));`,
      () => atomic ? `r.push(Atomics.compareExchange(t${i}, ${at}, ${one(value, `t${i}[${at}]`, `Atomics.load(t${i}, ${at})`)}, ${b ? '9n' : one('9', '-1', '300', '70000', '-2147483649')}));` : `r.push(t${i}.indexOf(${value}));`,
      () => atomic ? `r.push(Atomics.load(t${i}, ${at}));` : `t${i}.fill(${value}, 1, 3);`,
      () => kind === 'Uint8Clamped' ? '' : `v${i}.set${kind}(${one('i', 'i * 3', '1', '5')}${`, ${value}`}${one('', ', true', ', false', ', i & 1')});`, () => kind === 'Uint8Clamped' ? '' : `r.push(v${i}.get${kind}(${one('i', 'i * 3', '1', '5')}${one('', ', true', ', false', ', i & 1')}));`)());
    return { params: 'x, i', body: `const r = []; ${body.join(' ')} return r;`, learn: (n) => [one(...(b ? BIG : one(SMI, INT, NUM))), one('0', '1', '2', '3')], edge: () => [one(...(b ? BIG : NUM), ...(P(0.2) ? ODD : [])), one('0', '1', '2', '3', '4', '8', '-1', '1.5', '100', '1000000', '-0', 'undefined')], after: P(0.3) ? `b${i}.resize?.(${one('0', '8', '16', '100')});` : '' };
  };
  // --- the loops that a compiler writes into its code
  const loop = () => {
    const fn = one('map', 'filter', 'forEach', 'reduce', 'reduceRight', 'find', 'findIndex', 'findLast', 'some', 'every', 'flatMap'), reduce = fn.startsWith('reduce'), args = reduce ? 'a, e, k' : 'e, k';
    const act = one(() => 'if (k === x) throw k;', () => 'if (k === x) %DeoptimizeFunction(f);', () => 'if (k === x) o.length = k;', () => 'if (k === x) o.push(e, 0.5);', () => 'if (k === x) o[k + 1] = {};', () => 'if (k === x) return y;', () => 'if (k === x) y = {}.y;', () => 'if (k === x) { %DeoptimizeFunction(f); throw y; }', () => '')();
    const result = reduce ? one('a + e', 'a', '[a, e].length + a', 'a - e * y') : one('e + y', 'e > y', 'k', 'e * 1.5', '[e]', '-e', '!e');
    const call = `o.${fn}((${args}) => { ${act} return ${result}; }${reduce && P(0.7) ? ', y' : ''})`;
    const body = one(() => `return ${call};`, () => `try { return ${call}; } catch (e) { return ['caught', e, x, y]; }`, () => `const p = x * 2, q = [y]; try { ${call}; } catch (e) { q.push(e); } finally { q.push(p); } return q;`, () => `let r = 0; for (let j = 0; j < 3; j++) { try { r = ${call}; } catch (e) { r = e; } } return [r, x, y];`)();
    return { params: 'o, x, y', body, learn: () => [one('[1, 2, 3, 4]', '[1, 2, 3, 4]', '[1.5, 2.5, 3.5]', "['a', 'b', 'c']"), '9', one('1', '2')], edge: () => [one('[1, 2, 3, 4]', '[1.5, , 3.5, 4]', '[]', '[1]', '[1, , 3]', "['a', {}.b, 'c']", 'Object.freeze([4, 5, 6])', "({ length: 2, 0: 5, 1: 6, map: [].map, filter: [].filter, reduce: [].reduce, find: [].find, some: [].some })"), one('0', '1', '2', '9'), one('1', '0.5', "'s'", 'undefined', '-0')] };
  };
  // --- the ways to call
  const call = (i) => {
    const names = some(R(6), (n) => 'p' + n), rest = P(0.25), strict = P(0.4) ? "'use strict';" : '', dflt = names.map((n, k) => k > 1 && P(0.2) ? `${n} = ${k}` : n), show = one('arguments.length', '[...arguments]', 'arguments', '[arguments[1], arguments.length]');
    const simple = !rest && dflt.every((n) => !n.includes('=')), kind = R(5);
    const inner = `${simple ? strict : ''} return [${names.join(', ')}${names.length ? ', ' : ''}${rest ? 'z.length, ...z, ' : ''}${show}, typeof this, new.target === undefined];`, params = [...dflt, ...(rest ? ['...z'] : [])].join(', ');
    if (kind === 0) lines.push(`class A${i} { constructor(${params}) { this.v = (function (${params}) { ${inner} }).apply(1, arguments); } } class g${i}_ extends A${i} { ${one('', `constructor(...a) { super(...a, 1); }`, 'constructor(a, b) { super(b, a); this.w = new.target.name; }')} } const g${i} = (...a) => new g${i}_(...a);`);
    else if (kind === 1) lines.push(`function g${i}_(${params}) { ${inner} } const g${i} = g${i}_.bind(${one('null', '1', '{}')}${some(R(4), (n) => ', ' + one('1', '2.5', '{}', "'b'")).join('')});`);
    else if (kind === 2) lines.push(`function g${i}_(${params}) { ${inner} } const g${i} = new Proxy(g${i}_, { ${one('', 'apply(t, h, a) { a.push(1); return Reflect.apply(t, h, a); }')} });`);
    else lines.push(`function g${i}(${params}) { ${inner} }`);
    const list = (n) => some(n, () => one('x', 'y', '1', '{}', 'x + 1', "'c'")).join(', '), g = 'g' + i;
    const way = () => one(() => `${g}(${list(R(8))})`, () => `${g}.call(${one('y', '1', 'null', '')}${''})`, () => `${g}.call(x, ${list(1 + R(7))})`, () => `${g}.apply(y, [${list(R(6))}])`, () => `${g}.apply(y, arguments)`, () => `${g}(...o)`, () => `${g}(x, ...o)`, () => `${g}(...o, ...o, y)`, () => `${g}(...o, 1)`,
      () => `Reflect.apply(${g}, x, o)`, () => `${g}.apply(x, o)`, () => `Reflect.construct(${kind > 2 ? g : 'Object'}, o)`, () => `Reflect.construct(${kind > 2 ? g : 'Array'}, o, ${one('Map', 'Array', 'Object')})`, () => kind > 2 ? `new ${g}(${list(R(7))})` : `${g}()`, () => kind > 2 ? `new ${g}(...o)` : `${g}(x)`,
      () => `Function.prototype.call.call(${g}, ${list(1 + R(4))})`, () => `Math.max(...o, x)`, () => `String.fromCharCode(...o)`, () => `[].concat(...o, x)`)();
    return { params: one('o, x, y', 'o, x, y', 'o, x'), pre: 'var y = arguments[2];', body: `const r = []; ${some(1 + R(3), () => `r.push(${way()});`).join(' ')} return r;`, learn: () => [one('[1, 2, 3]', '[1, 2]', '[]', '[1.5, 2]'), '1', '2'], edge: () => [one('[1, 2, 3]', '[1, , 3]', '[1.5, , 2.5]', '[]', '[{}, {}]', "'abc'", 'new Set([1, 2])', '{ length: 2, 0: 3 }', 'undefined', 'Array(300).fill(1)', 'Array.from({ length: 3000 }, (_, i) => i)', 'new Float64Array(3)', 'arguments_'), one('1', "'q'", '-0', 'null'), one('2', '{}', 'undefined')] };
  };
  lines.push(`const arguments_ = (function () { return arguments; })(4, 5, 6);`,
    `const say = (v, d = 0) => typeof v === 'bigint' ? v + 'n' : Object.is(v, -0) ? '-0' : v === null || typeof v !== 'object' ? String(v) : d > 3 ? '...' : (v.length > 40 ? '#' + v.length + ':' + say(v[v.length - 1]) : Array.isArray(v) || ArrayBuffer.isView(v) ? '[' + Array.from(v, (e, k) => k in v ? say(e, d + 1) : '_').join() + ']' : (Object.prototype.toString.call(v) + Object.keys(v).map((k) => k + ':' + say(v[k], d + 1))));`,
    `const attempt = (f, ...a) => { try { return say(f(...a)); } catch (e) { return e instanceof Error ? e.name : 'thrown ' + say(e); } };`);
  for (let i = 0; i < 6; i++) {
    const kind = R(10); let f;
    if (kind < 3) { const v = ['x', 'y', 'z'], set = one('smi', 'int', 'num', 'smi'), local = P(0.5); f = { params: 'x, y, z', body: local ? `let a = ${num(v, 2)}, b = ${num(v, 2)}; ${P(0.5) ? `for (let i = 0; i < 3; i++) { a = ${num([...v, 'a', 'b', 'i'], 2)}; b = ${num([...v, 'a', 'b', 'i'], 1)}; }` : ''} return [a, b, ${num([...v, 'a', 'b'], 2)}];` : `return ${num(v, 3)};`, learn: () => some(3, () => one(...SETS[set])), edge: () => some(3, () => one(...NUM, ...(P(0.1) ? ODD : []))) }; }
    else if (kind < 5) { const v = ['x', 'y', 'z']; f = { params: 'x, y, z', body: P(0.5) ? `let a = ${big(v, 2)}, b = ${big(v, 1)}; ${P(0.6) ? `for (let i = 0; i < 3; i++) { a = ${big([...v, 'a', 'b'], 2)}; b = ${wrap()}b + a); }` : ''} return [a, b, ${big([...v, 'a', 'b'], 1)}, a < b];` : `return ${big(v, 3)};`, learn: () => some(3, () => one(...BIG)), edge: () => some(3, () => one(...BIG, '(1n << 200n)', '-(1n << 64n)', ...(P(0.1) ? ODD : []))) }; }
    else f = kind < 7 ? element(i) : kind < 8 ? loop() : call(i);
    lines.push(`function f${i}(${f.params}) { ${f.pre ?? ''}${f.body.replaceAll('(f)', `(f${i})`)} }`, `%PrepareFunctionForOptimization(f${i});`);
    const run = (list) => `for (const a of [${list.map((a) => `[${a.join(', ')}]`).join(', ')}]) out(attempt(f${i}, ...a));`;
    const learn = some(4, f.learn), edge = some(10, f.edge);
    lines.push(run(learn));
    for (const tier of some(2, () => one('%OptimizeMaglevOnNextCall', '%OptimizeFunctionOnNextCall', '%CompileBaseline', '%OptimizeFunctionOnNextCall'))) {
      lines.push(`${tier}(f${i});`, run([one(...learn), ...edge.splice(0, 5)]));
      if (f.after) lines.push(f.after);
      lines.push(`%PrepareFunctionForOptimization(f${i});`, run([one(...learn)]));
    }
  }
  return lines.join('\n') + '\n';
}
