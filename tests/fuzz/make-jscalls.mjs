// Random JavaScript programs that do little but call: functions of every kind that call each other and themselves, with fewer and more arguments than they name, that throw through each other, look at the stack, and change the types and the functions that hot code has seen, in the middle of a chain of calls.
// No sort calls one of them: the compilers write a sort of their own into the code, which compares in another order.
// Of a stack trace the word `new` is left out: V8 forgets it for a constructor that a compiler took into its caller.
// The same for the same seed; `program(seed)` gives the text, which calls out(value) for all that is compared. Every call takes from `fuel`, so that all end; `level` keeps the stack far from its end.
export function program(seed) {
  let s = seed >>> 0, h = 0x51ab37c1;
  const next = () => { h = (h + 0x9e3779b9) >>> 0; let t = Math.imul(h ^ s ^ (h >>> 16), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); s = (s + (t | 1)) >>> 0; return (t ^ (t >>> 16)) >>> 0; };
  const R = (n) => next() % n, P = (p) => R(1000) < p * 1000, one = (...a) => a[R(a.length)];
  const count = 3 + R(6), lines = [], strict = P(0.4), fs = [];
  for (let i = 0; i < count; i++) fs.push({ n: 'f' + i, formals: R(6), kind: one('plain', 'plain', 'plain', 'plain', 'strict', 'arrow', 'method', 'closure', 'rest', 'args', 'default', 'newtarget', 'getter') });
  const classes = Array.from({ length: R(3) }, (_, i) => ({ n: 'C' + i, base: i && P(0.6) ? 'C' + (i - 1) : null, formals: R(4) }));
  let vars = [], temps = 0, inside = null;
  const atom = () => P(0.72) && vars.length ? vars[R(vars.length)] : one('0', '1', '2', '7', '(-1)', '1073741823', '(-1073741824)', '0.5', '(-0)', 'NaN', "'s'", "'12'", 'undefined', 'null', 'true', '3n', 'shared', '[1, 2]', 'G', '({ x: 1 })');
  const int = (d) => d <= 0 ? `(${atom()} | 0)` : one(() => `(${int(d - 1)} + ${int(d - 1)} | 0)`, () => `(${int(d - 1)} - ${one('1', '2', '3')} | 0)`, () => `(${int(d - 1)} ^ ${int(d - 1)})`, () => `Math.imul(${int(d - 1)}, ${int(d - 1)})`, () => `(${atom()} | 0)`)();
  const num = (d) => d <= 0 ? one('u(' + atom() + ')', '1', '2.5') : one(() => `(${num(d - 1)} + ${num(d - 1)})`, () => `(${num(d - 1)} * ${num(d - 1)})`, () => `(${num(d - 1)} - ${num(d - 1)})`, () => int(d - 1), () => `(${num(d - 1)} < ${num(d - 1)} ? ${num(d - 1)} : ${num(d - 1)})`)();
  const value = (d) => one(() => int(d), () => int(d), () => num(d), atom, () => call(d - 1))();
  const args = (f, d) => Array.from({ length: P(0.6) ? f.formals : R(7) }, () => value(d - 1));
  const name = (f) => f.kind === 'method' ? `obj.${f.n}` : f.n;
  function call(d) {
    if (d <= -2) return atom();
    if (classes.length && P(0.1)) { const c = classes[R(classes.length)]; return one(() => `new ${c.n}(${args(c, d).join(', ')}).get()`, () => `new ${c.n}(${args(c, d).join(', ')})`, () => `${c.n}.make(${value(d - 1)})`)(); }
    const self = inside && P(0.3), f = self ? inside : fs[R(fs.length)], n = name(f), a = args(f, d), list = a.join(', ');
    return one(...Array(12).fill(() => `${n}(${list})`), ...Array(3).fill(() => `table[(${int(0)} & 0x7fffffff) % table.length](${list})`), () => `${n}.call(${[atom(), ...a].join(', ')})`, () => `${n}.apply(${atom()}, [${list}])`, () => `${n}(...[${list}])`, () => `Reflect.apply(${n}, ${atom()}, [${list}])`, () => `${n}.bind(${[atom(), ...a.slice(0, 2)].join(', ')})(${a.slice(2).join(', ')})`,
      () => `[${value(d - 1)}, ${value(d - 1)}, 3].map(${n}).length`, () => `[1, 2, 3].reduce(${n}, ${value(d - 1)})`, () => `[1, 2].forEach(${n})`, () => `'abab'.replace(/b/g, ${n}).length`, () => `Array.from({ length: 2 }, ${n}).length`, () => `new Map([[1, 2]]).forEach(${n})`,
      () => `u({ valueOf() { return ${n}(${list}); } })`, () => `twice(${n}, ${value(d - 1)})`, () => `twice((x) => ${n}(${['x', ...a.slice(1)].join(', ')}), ${value(d - 1)})`, () => `(() => ${n}(${list}))()`, ...(f.kind === 'newtarget' ? [() => `new ${n}(${list})`, () => `Reflect.construct(${n}, [${list}], Object)`] : []))();
  }
  const nested = (d) => { const keep = vars.slice(), text = statement(d); vars = keep; return text; };
  const statement = (d) => {
    const t = 't' + temps++;
    const text = one(...Array(5).fill(() => { const e = call(2); return `let ${t} = ${e};`; }), () => `let ${t} = ${value(2)};`, () => `r = ${num(2)};`, () => `r = u(${call(1)}) + u(r);`, () => `if (${int(1)} & 1) { ${d ? nested(d - 1) : ''} } else { r = ${value(1)}; }`,
      () => `for (let i = 0; i < ${1 + R(3)}; i++) { ${d ? nested(d - 1) : ''} r = u(r) + i; }`, () => `try { ${nested(0)} r = ${call(1)}; } catch (e) { caught(e); r = ${value(0)}; }`, () => `try { r = ${call(1)}; } finally { r = u(r) + 1; ${P(0.3) ? 'note(r);' : ''} }`, () => `try { ${d ? nested(d - 1) : ''} if (${int(1)} & 1) throw ${value(1)}; } catch (e) { caught(e); } finally { r = ${value(0)}; }`,
      () => `if (fuel % ${11 + R(40)} === 0) throw new ${one('Error', 'TypeError', 'RangeError')}('m' + ${int(0)});`, () => `if (fuel % ${17 + R(60)} === 0) trace();`, () => `if (fuel === ${R(150)}) { shared = ${atom()}; table.reverse(); G = ${atom()}; }`, () => `if (fuel === ${R(150)}) ${one("obj.x = 's'", 'shared = { x: 2, y: 3 }', 'table.push(table[0])', 'C.prototype.z = 1')};`, () => `if (fuel % ${200 + R(300)} === 0) collect();`, () => `r = shared === undefined ? 0 : u(shared.x) + u(r);`)();
    if (/^let t/.test(text)) vars.push(t);
    return text;
  };
  const body = (f, names) => { const keep = vars; vars = [...names]; inside = f.n.startsWith('C') ? null : f; const list = [`if (--fuel < 0 || level > ${6 + R(40)}) return ${atom()};`, 'level++;', `let r = ${value(0)};`]; vars.push('r'); const own = Array.from({ length: 1 + R(4) }, () => statement(1));
    vars = keep; inside = null; return P(0.75) ? `${list.join(' ')} try { ${own.join('\n')} return r; } finally { level--; }` : `${list.join(' ')} ${own.join('\n')} level--; return r;`; };
  lines.push(`${strict ? "'use strict';" : ''} let fuel = 0, level = 0, shared = { x: 1 }, G = 1; const C = function () {};
const u = (v) => { if (typeof v === 'number') return v; if (typeof v === 'string') return v.length; if (typeof v === 'object' && v !== null && typeof v.valueOf === 'function') { v = v.valueOf(); return typeof v === 'number' ? v : 5; } return typeof v === 'bigint' ? Number(v) : v === undefined ? 3 : 4; };
const where = (e) => String(e.stack).split('\\n').slice(0, 9).map((l) => l.trim().replace('at new ', 'at ').replace(/\\(?[^ (]*?:(\\d+:\\d+)\\)?$/, '$1')).join('|');
const caught = (e) => { if (e instanceof RangeError && /call stack/.test(e.message)) stack = true; out(e instanceof Error ? e.message : e); if (e instanceof Error && fuel % 3 === 0) out(where(e)); };
const note = (v) => out(typeof v === 'object' ? 'object' : v); const trace = () => out(where(new Error('trace'))); const collect = globalThis.gc || (() => {});
const twice = (f, x) => { u(f(x, 1)); return f(x, 2); };`);
  const methods = [];
  for (const f of fs) {
    const p = Array.from({ length: f.formals }, (_, i) => 'p' + i), list = p.join(', ');
    if (f.kind === 'method') methods.push(`${f.n}(${list}) { ${P(0.5) ? 'if (this !== obj) note(typeof this);' : ''} ${body(f, p)} }`);
    else if (f.kind === 'arrow') lines.push(`const ${f.n} = (${list}) => { ${body(f, p)} };`);
    else if (f.kind === 'closure') lines.push(`const ${f.n} = ((k) => { let own = 0; return function ${f.n}(${list}) { own = own + k | 0; ${body(f, [...p, 'own', 'k'])} }; })(${R(5)});`);
    else if (f.kind === 'rest') lines.push(`function ${f.n}(${[...p.slice(1), '...rest'].join(', ')}) { ${body(f, [...p.slice(1), 'rest.length', 'rest[0]'])} }`);
    else if (f.kind === 'args') lines.push(`function ${f.n}(${list}) { ${P(0.3) && p.length ? 'arguments[0] = 7;' : ''} ${body(f, [...p, 'arguments.length', 'arguments[1]'])} }`);
    else if (f.kind === 'default') lines.push(`function ${f.n}(${p.map((x, i) => P(0.5) ? `${x} = ${i ? 'p' + (i - 1) : 'G'}` : x).join(', ')}) { ${body(f, p)} }`);
    else if (f.kind === 'newtarget') lines.push(`function ${f.n}(${list}) { ${body(f, [...p, '(new.target === undefined ? 1 : 2)'])} }`);
    else if (f.kind === 'getter') { lines.push(`function ${f.n}(${list}) { const o = { get v() { ${body({ n: 'Cget' }, p)} } }; return o.v; }`); }
    else lines.push(`function ${f.n}(${list}) { ${f.kind === 'strict' ? "'use strict';" : ''} ${P(0.2) ? 'note(this === undefined ? 0 : typeof this);' : ''} ${body(f, p)} }`);
  }
  lines.push(`const obj = { x: 1, ${methods.join(',\n')} };`);
  for (const c of classes) { const p = Array.from({ length: c.formals }, (_, i) => 'p' + i); lines.push(`class ${c.n} ${c.base ? 'extends ' + c.base : ''} { constructor(${p.join(', ')}) { ${c.base ? `super(${p.slice(0, 2).join(', ')});` : ''} this.v = ${p[0] ?? '1'}; if (--fuel > 0 && level < 20) { level++; try { this.w = ${call(1)}; } finally { level--; } } } get() { ${c.base && P(0.5) ? 'if (fuel & 1) return super.get();' : ''} return u(this.v); } static make(x) { return new this(x, 2); } }`); }
  lines.push(`const table = [${Array.from({ length: 1 + R(5) }, () => { const f = fs[R(fs.length)]; return name(f); }).join(', ')}];`);
  for (let i = 0; i < 3 + R(3); i++) { const f = fs[R(fs.length)]; vars = ['i', 'shared']; lines.push(`for (let i = 0; i < ${12 + R(20)}; i++) { fuel = ${20 + R(140)}; level = 0; try { const v = ${P(0.8) ? `${name(f)}(${args(f, 1).join(', ')})` : call(1)}; if (i % 7 === 0) note(v); } catch (e) { caught(e); } ${P(0.4) ? `if (i === ${6 + R(12)}) { shared = ${atom()}; }` : ''} }`); }
  return lines.join('\n') + '\n';
}
