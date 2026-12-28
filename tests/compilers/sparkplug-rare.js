// Flags: --allow-natives-syntax --expose-gc
// What Sparkplug asks of builtins that hardly any program needs: a call with more arguments than its short form can say, import.meta, and names that are looked up as the code runs.
const show = (v) => Array.isArray(v) ? v.map(show).join() : String(v);
const twice = (name, f, ...a) => { const before = show(f(...a)); %CompileBaseline(f); const after = show(f(...a)); print(name, before, before === after ? "" : "but Sparkplug says " + after); };
const count = function (...v) { return [v.length, v.at(-1), this === undefined || this === globalThis ? "none" : this.name].join(":"); }, o = { name: "o", count, get far() { return count; } };
for (const n of [3, 254, 255, 256, 300, 5000]) { const list = Array.from({ length: n }, (_, i) => i).join();
  twice("calls with " + n, (0, eval)(`(function (count, o) { "use strict"; return [count(${list}), o.count(${list}), o["far"](${list}), new (class { constructor(...v) { this.v = v.length; } })(${list}).v, (0, o.count)(${list}), o?.count(${list})]; })`), count, o);
  twice("calls in with " + n, (0, eval)(`(function (count, o) { with (o) { return [count(${list}), far(${list})]; } })`), count, o);
  twice("spread " + n, (0, eval)(`(function (count, o, a) { "use strict"; return [count(...a), o.count(...a), count(${list}, ...a), Math.max(${list}, ...a)]; })`), count, o, [1, 2]); }
// One name at a time in the scope of a script, of a function that changes it (a cell), and of one that does not.
{ let changes = 1; const stays = 2; globalThis.known = 3; const bump = () => ++changes;
  twice("lookups", (0, eval)(`(function (code, own) { eval(code); return (function () { return (() => 0)() + typeof own + own + typeof missing + typeof known + known + typeof Math + typeof hidden; })(); })`), "var hidden = 1", 5);
  const inner = (code, changing, still) => { const up = () => { changing++; return changing; }; up(); const reads = (function (c) { eval(c); return () => [typeof changing, changing, typeof still, still, typeof nowhere, typeof known, (changing = changing + 1, changing)]; })(code); return [reads, up]; };
  for (const code of ["1", "var other = 1"]) { const [reads] = inner(code, 1, 2); print("eval " + code, show(reads())); %CompileBaseline(reads); print("eval " + code, show(reads()), show(reads())); } bump(); }
Realm.eval(Realm.current(), `let ofScript = 1; const fixedOfScript = 2; ofScript = 5; function reads(code) { eval(code); return (() => [typeof ofScript, ofScript, typeof fixedOfScript, fixedOfScript])(); }
  function keeps(code) { eval(code); return () => [typeof ofScript, ofScript, typeof fixedOfScript, fixedOfScript]; }`);
twice("a script's names", reads, "1"); { const make = (0, eval)("(function (code) { eval(code); return () => [typeof ofScript, ofScript, typeof fixedOfScript, fixedOfScript]; })"); twice("a script's names, kept", make("1")); twice("a script's names, in it", keeps("1")); twice("a script's names, hidden in it", keeps("var ofScript = 'mine'")); twice("a script's names, hidden", make("var ofScript = 'mine'")); }
// A class whose fields, brands and accessors are defined and read by Sparkplug.
twice("class", (0, eval)(`(function (k) { class A { #a = 1; static #s = 2; #m() { return this.#a; } get #g() { return 7; } set #g(v) { this.#a = v; } [k] = 4; m() { this.#g = 5; return [this.#m(), this.#g, A.#s, #a in this, this[k]]; } } class B extends A { m() { return [super.m(), super["m"]().length]; } } return new B().m(); })`), "key");
import("data:text/javascript," + `export let n = 1; export const f = () => [typeof import.meta, Object.keys(import.meta).length >= 0, import.meta === import.meta, n++, n]; export function baseline() { %CompileBaseline(f); return f(); }`).then((m) => print("module", show(m.f()), show(m.baseline()), m.n), (e) => print("module threw", e));
