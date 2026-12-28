// Flags: --allow-natives-syntax --expose-gc --stack-size=900
// Every bytecode whose operands may be wide, with operands of two bytes and of four: hundreds and tens of thousands of registers, constants, feedback slots and context slots lie before those that are used.
// Each program is made with narrow operands too, and all three must say the same.
"use strict";
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const SIZES = [["narrow", 0, 0], ["wide", 300, 300], ["extra wide", 33000, 66000]];
const sloppy = (text) => (0, eval)(text);
// Registers: {n} variables that hold a value. Constants and feedback: {c} strings, all different, and as many loads of a global.
const registers = (n) => (n ? "var " + range(n, (i) => `r${i}=${i & 63}`).join(",") + ";" : "");
const constants = (c) => (c ? range(c, (i) => `t="c${i}";`).join("") : "");
const slots = (c) => (c ? range(c, (i) => `o.k${i};`).join("") : "");
// More than {c} bytes of code that a jump has to go over.
const far = (c) => (c > 300 ? "t=t*3|0;".repeat(c / 5 | 0) : c ? "t=t*3|0;".repeat(80) : "");

const BODIES = {
  // What takes a register or a feedback slot.
  arithmetic: `
    let a = x + 7, b = 3n, s = "s" + x; const out = [];
    out.push(a + x, a - x, a * x, a / x, a % x, a ** x, a | x, a ^ x, a & x, a << x, a >> x, a >>> x);
    out.push(a + 1000, a - 1000, a * 1000, a / 1000, a % 1000, a ** 2, a | 1000, a ^ 1000, a & 1000, a << 3, a >> 1, a >>> 1, a ** 1000, a << 1000, a >> 1000, a >>> 1000);
    out.push(a + 100000, a - 100000, a * 100000, a / 100000, a % 100000, a ** 100000, a | 100000, a ^ 100000, a & 100000, a << 100000, a >> 100000, a >>> 100000);
    out.push(a == x, a === x, a < x, a > x, a <= x, a >= x, "q" in o, o instanceof Object, -a, ~a, !a, typeof a, +s, typeof b, -b);
    let i = a; i++; ++i; i--; out.push(i, i++, b * b, "" + s + "w", s + "_const"); { const at = { w5_: 1, _w5: 2 }; out.push(at["w" + x + "_"], at[s + "_c"], at["_w" + x], at["_" + "w5"], at["w5" + "_"]); const w = "w5"; out.push(at[w + "_"], at["_" + w]); } a = b; out.push(a++ + b);
    return out.map(String).join();`,
  properties: `
    const out = [], k = "key" + x; class P { get g() { return this.v + 1; } m() { return "m" + this.v; } } class Q extends P { #p = 5; v = 4; constructor() { REGISTERS super(); SLOTS this.#p = this.v + 1; this.w = 3; } m() { REGISTERS SLOTS return super.m() + super.g + this.#p; } set(v) { REGISTERS SLOTS this.#p = v; return this.#p; } has(z) { return #p in z; } }
    const q = new Q(); out.push(q.m(), q.set(9), q.m(), q.has(q), q.has(o));
    const l = { a: x, [k]: 2, b: [x, 1.5, "z"], f() { return this.a; }, __proto__: { up: 3 } }; l.c = 7; l[k + 1] = 8; o[k] = l.up; out.push(JSON.stringify(l), l.f(), o[k], delete l.a, delete l[k], JSON.stringify(l));
    out.push(JSON.stringify([...l.b, , 4, ...[5, 6]]), JSON.stringify({ ...l, z: 1 }), [].length, /a(b)c/.exec("zabc")[1]);
    for (const n in l) out.push(n, l[n]);
    const tag = (s, ...v) => s.raw.join("|") + v; out.push(tag\`x\${x}y\`); const [d, e = 9, ...r] = [x, undefined, 1, 2]; const { c, ...rest } = l; globalThis.w3 = 1; w3 = x; out.push(w3, typeof w3, typeof nothing); l["comp" + x] = 1; class H { #h = x; [k + "h"] = this.#h; constructor(...v) { REGISTERS SLOTS this.last = v.length; } static #s() { return 6; } static t(z) { REGISTERS SLOTS z.#h = z.#h + H.#s(); return z.#h; } } out.push(H.t(new H(1, 2)), new H()[k + "h"]); class I extends P { constructor(...v) { REGISTERS SLOTS const go = () => super(); go(); this.v = v.length; } } out.push(new I(1, 2).v, new (class extends I { constructor(...v) { REGISTERS SLOTS super(...v, 1); } })(1).v);
    class R { [k] = 1; static [k + 2] = 5; } out.push(new R()[k], R[k + 2]); out.push(d, e, r.length, c, JSON.stringify(rest));
    function K(v) { this.v = v; } K.prototype.one = function () { return this.v; }; K.prototype.two = function () { return 2 * this.v; }; K.prototype.three = 3; const kk = new K(x); out.push(kk.one(), kk.two(), kk.three);
    return out.join();`,
  calls: `
    const out = [], f = (...v) => v.length + ":" + v, m = { f(...v) { return "m" + v.length + v; } }, rest = [1, 2, 3]; class A { constructor(...v) { this.v = v; } } class B extends A { constructor(...v) { super(...v, 9); } } class C extends A {}
    out.push(f(), f(x), f(x, 2), f(x, 2, 3), m.f(), m.f(x), m.f(x, 2), m.f(x, 2, 3), f(...rest), m.f(x, ...rest), new A(x, 1).v, new A(...rest).v, new B(x).v, new C(x, 2).v, new A(...rest, x).v);
    out.push(Math.max(x, ...rest), Reflect.construct(B, [x]).v, f.call(null, x), f.apply(null, rest), f(...rest, x), m.f(...rest, x, ...rest), m["f"](...rest, 1), %MaxSmi() > x, eval("x + 1"), (() => { try { new (class extends A { constructor() { } })(); } catch (e) { return e.name; } })());
    for (const v of rest) { if (v == 2) continue; out.push(v); } for (const v of new Set(rest)) out.push(v); for (const [i, v] of rest.entries()) { out.push(i, v); if (i) break; }
    try { null.z; } catch (e) { out.push(e.name); } try { throw x; } catch (e) { const g = () => e; out.push(g()); } finally { out.push("f"); }
    try { late; let late = 1; } catch (e) { out.push(e.name); } switch (x) { case 1: out.push("one"); case 5: out.push("five"); case 6: out.push("six"); break; default: out.push("none"); }
    return out.join();`,
  // Each kind of jump, over nothing and over more than its operand holds: what is far lies in the constants (JumpIf...Constant).
  jumps: `
    const out = []; let u, n = null, z = 0, w = "w";
    if (x > 100) { FAR out.push(1); } if (!(x > 1)) { FAR out.push(2); } if (z) { FAR out.push(3); } if (!w) { FAR out.push(4); } if (u !== undefined) { FAR out.push(5); } if (o === undefined) { FAR out.push(6); } if (n !== null) { FAR out.push(7); } if (o === null) { FAR out.push(8); }
    if (x > 100 && (() => 1)()) { FAR } out.push(o?.q, u?.q.q.q, n?.[(() => { FAR return 1; })()]); u ??= x; n ?? out.push("n"); w ?? out.push("never"); if (u == null) { FAR out.push(9); } if (o != null) { out.push("o"); } else { FAR }
    { const v = u?.a?.(() => 1); out.push(v); const y = o ?? (() => { return 1; })(); out.push(y === o); const h = n ?? (x > 1 ? "h" : 0); out.push(h); } const c = x > 100 ? (() => { FAR return 1; })() : "c"; out.push(c);
    for (const k in { a: 1, b: 2 }) { if (k == "z") { FAR } out.push(k); } for (const k in { a: 1 }) { FAR out.push(k); } for (const v of [1, 2]) { if (v > 5) { FAR } out.push(v); } while (z < 2) { z++; if (z > 9) { FAR } } do { z++; } while (z < 5); out.push(z);
    function D(v) { FAR if (v) return { v }; this.w = 1; } class E extends Object { constructor(v) { super(); FAR if (v) return { v }; } } out.push(JSON.stringify([new D(1), new D(0), new E(1), new E(0)]));
    return out.join();`,
  generators: `
    const out = []; function* g(a) { REGISTERS SLOTS let i = a; try { while (i < a + 3) { const got = yield i++; if (got) out.push("got" + got); } yield* [7, 8]; } finally { out.push("end"); } return i; }
    const it = g(x); out.push(it.next().value, it.next("A").value, it.next().value, it.next().value, it.next().value, JSON.stringify(it.next()));
    const early = g(1); early.next(); out.push(JSON.stringify(early.return(4))); const bad = g(1); bad.next(); try { bad.throw(new RangeError("r")); } catch (e) { out.push(e.message); }
    return out.join();`,
};
// The scope is looked up as the program runs: \`with\` and an eval that may declare. Sloppy code.
const LOOKUP = `
    const out = []; var v1 = 1; let v2 = x; const v3 = 3; with (o) { out.push(q, typeof q, v1, typeof v1, v2, typeof v2, v3, typeof nothing, w1(2), w2(3)); q = 5; v1 = 6; out.push(q, v1); }
    (function (code) { eval(code); (() => { CONSTANTS SLOTS out.push(typeof Math, typeof nothing, typeof v1, v2, typeof v2, Math.abs(-2)); })(); out.push(v1, typeof v1, v2, typeof v2, v3, typeof v3, typeof nothing, typeof globalThis, Math.abs(-1), typeof Math, fresh, w1(4)); v2 = 8; v1 = 9; fresh = 2; out.push(fresh); (function () { out.push(v1, v2, typeof v2, fresh); })(); })("var fresh = 1");
    out.push(v1, v2, eval("var made = 4; let inner = () => made; inner()"), made, delete o.q, delete o.nothing); o.q = 1; { const own = { q: 1, w: 2 }; out.push(delete own.q, delete own["w"], Object.keys(own).length); with (own) { out.push(w1(5), typeof w1, typeof Array, isNaN(1)); }
      const pick = (...v) => v[v.length - 1], two = { q: 1 }; with (own) { out.push(pick(ZEROS w1(6))); } out.push(pick(ZEROS delete two.q), two.q); } return out.join();`;
globalThis.w1 = (v) => "g" + v;

const kept = {};
function check(name, say) {
  const answers = SIZES.map(([size, r, c]) => { let a; try { a = String(say(r, c)); } catch (e) { a = "threw " + e; } gc(); return [size, a]; });
  kept[name] = 1;
  if (answers.every(([, a]) => a === answers[0][1])) print(name, answers[0][1]); else for (const [size, a] of answers) print("DIFFER", name, size, a.slice(0, 400));
}
const o = () => ({ q: 1, w2: (v) => "o" + v });
function run(f, tier) { const first = f(5, o(), 0); if (tier === "baseline") { %CompileBaseline(f); return first === f(5, o(), 0) ? first : "after Sparkplug: " + f(5, o(), 0); }
  if (tier === "maglev" || tier === "turbofan") { %PrepareFunctionForOptimization(f); f(5, o(), 0); f(6, o(), 0); if (tier === "maglev") %OptimizeMaglevOnNextCall(f); else %OptimizeFunctionOnNextCall(f); const then = f(5, o(), 0); return first === then ? first : "after " + tier + ": " + then; }
  return first; }
// Arrays taken apart, iterators that are closed and that say what is no object.
BODIES.iterators = `
    const out = [], rest = [1, 2, 3]; const [a, b] = [x, 2]; const [c, d = 4, ...e] = rest; let g, h; [g, h] = [h, a]; [o.a, o.b] = [1, 2]; out.push(a, b, c, d, e.length, g, h, o.a + o.b); for (const [i, j] of [[1, 2], [3, 4]]) out.push(i + j); for (const v of rest) { if (v === 2) continue; out.push(v); } for (const v of "ab") out.push(v); for (const v of new Map([[1, 2]])) out.push(v[1]);
    const it = (v) => ({ n: 0, [Symbol.iterator]() { return this; }, next() { return v ?? { value: this.n++, done: this.n > 4 }; }, return() { out.push("closed"); return {}; } }); for (const v of it()) { if (v === 1) break; out.push(v); } out.push([...it()].length); try { for (const v of it(5)) out.push(v); } catch (e) { out.push(e.name); } try { const [z] = it(6); } catch (e) { out.push(e.name); } try { for (const v of it()) throw new RangeError("t"); } catch (e) { out.push(e.message); }
    const [p, , q] = it(); out.push(p, q); out.push(Math.max(...it())); function* all() { FAR yield* it(); } out.push([...all()].join("")); return out.join();`;
for (const [name, body] of Object.entries(BODIES)) for (const tier of globalThis.TIERS ?? ["interpreter", "baseline", "maglev", "turbofan"]) check(name + " " + tier, (r, c) => {
  const text = (body) => body.replaceAll("FAR", far(c)).replaceAll("REGISTERS", registers(r)).replaceAll("SLOTS", slots(Math.min(c, 300)));
  // Sparkplug takes no function here whose code is over 8 MB, nor one with 5,000 calls and no branch, which context cells make of many variables.
  if (tier === "baseline") { c = Math.min(c, globalThis.TIERS ? 1000 : 3000); if (globalThis.TIERS) r = Math.min(r, 1000); }
  return run(sloppy(`(function (x, o, t) { "use strict"; ${registers(r)} ${name === "jumps" ? "" : constants(c) + slots(c)} ${text(body)} })`), tier); });
// A jump over more than two bytes where the constants need two bytes themselves.
check("jumps, more constants", (r, c) => run(sloppy(`(function (x, o, t) { "use strict"; ${constants(Math.min(c, 300))} ${BODIES.jumps.replaceAll("FAR", far(c))} })`)));
check("jumps, most constants", (r, c) => run(sloppy(`(function (x, o, t) { "use strict"; ${constants(c)} ${BODIES.jumps.replaceAll("FAR", far(c && 300))} })`)));
check("lookup", (r, c) => run(sloppy(`(function (x, o, t) { ${registers(r)} ${constants(c)} ${slots(c)} ${LOOKUP.replace("CONSTANTS", constants(c)).replace("SLOTS", slots(c)).replaceAll("ZEROS", "0,".repeat(r))} })`)));
check("lookup, no registers", (r, c) => run(sloppy(`(function (x, o, t) { ${constants(c)} ${slots(c)} ${LOOKUP.replace("CONSTANTS", constants(c)).replace("SLOTS", slots(c)).replaceAll("ZEROS", "0,".repeat(r))} })`)));
// Context slots: {n} variables that an inner function holds, and the last of them read and written, in the function's own scope, a block's, a catch's and an eval's.
check("contexts", (r, c) => { const n = c, all = (k, w) => (n ? `${w} ${range(n, (i) => `${k}${i}=${i & 63}`).join(",")};` : ""), use = (k) => (n ? `() => [${range(n, (i) => k + i)}].length` : "() => 0");
  return run(sloppy(`(function (x, o, t) { const out = []; ${all("a", "let")} let last = x, cell = 1; const fixed = x + 1, hold = ${use("a")}; const deep = () => { REGS let own = 1; const k = () => (own++, last++, own + last + fixed + cell); last += own; cell += last; return k() + own + last + fixed; }; out.push(deep(), last, cell); last = 5; cell = 1; const inner = () => { last++; cell += fixed; return last + cell + fixed; }; out.push(inner(), inner(), last, cell, fixed); last = 40; out.push(last, inner(), hold() >= 0);
    { ${all("b", "let")} let z = 1; const y = 2, h = ${use("b")}; const i2 = () => (z += y, z + last + fixed); out.push(i2(), z, y, h() >= 0); z = 9; out.push(i2()); }
    for (let k = 0; k < 2; k++) { ${n > 300 ? "" : all("d", "let")} const h = () => k + last; out.push(h()); }
    out.push(eval(\`"use strict"; ${all("e", "let").replaceAll("let", "var")} var ev = 1; const g = () => (ev += 2, ${use("e").slice(6)}, ev); g(); ev\`)); return out.join(); })`.replaceAll("REGS", registers(r)))); });
// The variables of a module are numbered, those it exports upwards and those it imports downwards.
const modules = [];
for (const [size, r, c] of SIZES) { const n = Math.min(c, 33000), names = range(n, (i) => "m" + i), url = (text) => "data:text/javascript," + text;
  const a = `${n ? `export let ${names.map((m, i) => m + "=" + i % 7).join(",")};` : ""} export let last = 5; export function up() { last++; const k = () => last += 2; return k() + last; }`;
  const b = `import { ${names.concat("last", "up").join(",")} } from ${JSON.stringify(url(a))}; export const all = () => { ${n ? "let t = 0;" + names.map((m) => `t+=${m};`).join("") : ""} return [last, up(), last, typeof last]; };`;
  modules.push(import(url(b)).then((m) => m.all().join(), (e) => "threw " + String(e).slice(0, 200))); }
Promise.all(modules).then((all) => print("modules", all.every((a) => a === all[0]) ? all[0] : "DIFFER " + all.join(" | ")));
// An iterator that answers with what is no object, or an async one that is asked and closed: the jump over the error is as far as the error is long, so nothing here makes it longer than its operand.
const slow = (async () => { const out = [], src = { n: 0, [Symbol.asyncIterator]() { return this; }, async next() { return { value: this.n++, done: this.n > 3 }; }, async return() { out.push("closed"); return {}; } };
  const f = sloppy(`(async function (src, out, o) { ${registers(300)} ${slots(300)} for await (const v of src) { out.push(v); if (v === 1) break; } async function* g() { ${registers(300)} yield* src; } src.n = 0; for await (const v of g()) out.push("g" + v); return out.join(); })`); return f(src, out, {}); })();
slow.then((a) => print("async", a), (e) => print("async threw", e));
// Variables that change after a function holds them are in cells of their own. {c} of them lie before the last, which is changed from its function and from one with a context of its own.
check("context cells", (r, c) => { const v = range(c, (i) => "a" + i), step = v.map((a) => a + "++;").join("");
  return run(sloppy(`(function (x, o, t) { ${c ? `let ${v.join("=1,")}=1;` : ""} let last = x; const hold = () => { ${step} last++; let own = 1; const k = () => own++; last += own; k(); return last + own; }; return hold() + last; })`)); });
let script = 0;
check("a script's own variables", (r, c) => { const k = "s" + script++ + "_", v = range(Math.min(c, 66000), (i) => k + i); // A name of a script is taken for good.
  Realm.eval(Realm.current(), `${v.length ? `let ${v.join("=1,")}=1;` : ""} let ${k}last = 5; function ${k}f(code) { eval(code); const was = [typeof ${k}last, ${k}last]; ${k}last = 6; return was + "," + ${k}last; }`);
  return sloppy(k + "f")("1") + sloppy(k + "f")(`var ${k}last = 9`); });
// A switch in a generator for each place where it goes on.
check("many yields", (r, c) => { const n = c, f = sloppy(`(function* (x) { ${"yield x;".repeat(n)} yield x + 1; yield x + 2; return 3; })`), it = f(5); for (let i = 0; i < n; i++) if (it.next().value !== 5) return "wrong at " + i; return [it.next().value, it.next().value, it.next().value]; });
check("many cases", (r, c) => run(sloppy(`(function (x, o, t) { const out = []; for (const v of [0, 1, 2, 3, ${c}, ${c + 1}, -1]) switch (v) { ${range(c + 4, (i) => `case ${i}: ${i < 4 || i === c ? `out.push("c", v > 3);` : ""} break;`).join("")} default: out.push("d"); } return out.length; })`)) > 0);
// The class: its fields are defined by a function of their own, and what \`super\` names is loaded with a constant and a slot.
check("class fields", (r, c) => { const n = Math.min(c, 40000), C = sloppy(`(class { ${range(n, (i) => `["f${i % 100}"]=${i};`).join("")} ["la" + "st"] = 7; })`), o = new C(); return o.last === 7 && (n === 0 || o.f99 === n - 1); });
check("super", (r, c) => { const f = sloppy(`(function (o) { class A { get g() { return this.v; } m() { return "m" + this.v; } constructor(...v) { this.v = v.length; } } class B extends A { constructor(...v) { const pick = (...v) => v[v.length - 1]; pick(${"0,".repeat(r)} super(...v, 1)); this.w = 1; } #p = 2; both() { let t; ${constants(c)} ${slots(c).replaceAll("o.", "this.")} this.#p += 1; return super.g + super.m() + this.#p; } } const pick = (...v) => v[v.length - 1]; class D extends A { x = 1; constructor(...v) { const go = () => { ${registers(r)} return pick(super(...v, 5)); }; go(); } }
  const gone = () => { ${registers(r)} const own = { q: 1, w: 2 }; const was = delete own.q; return was + Object.keys(own).join(); }; return [new B(1, 2).both(), new D(1).v, new D(1, 2).x, gone()]; })`); return f({}); });
check("generator of many registers", (r, c) => { const n = c, f = sloppy(`(function* (x) { ${registers(n)} const got = yield x + ${n ? "r0" : "0"}; return got + ${n ? `r${n - 1}` : "0"}; })`), it = f(5); it.next(); const last = it.next(1); return last.done && last.value === 1 + (n ? n - 1 & 63 : 0); });
// Blocks that are counted.
check("block counters", (r, c) => { if (c > 300) c = 66000; %DebugToggleBlockCoverage(true); const f = sloppy(`(function (x, o, t) { ${range(c, (i) => `if(t){t=0}`).join("")} if (x) t = 1; else t = 2; return t; })`), a = [f(5, o(), 0), f(0, o(), 0)]; %DebugToggleBlockCoverage(false); return a; });
