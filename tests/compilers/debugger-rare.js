// Flags: --allow-natives-syntax --enable-inspector --no-lazy-feedback-allocation
// A debugger that stops everywhere: first a step into everything, then a breakpoint at every place it offers. The interpreter has a handler for a break in place of a bytecode of each length, and code of the compilers is thrown away under its running function.
let places = [], action = "Debugger.resume", id = 0, script = "", offered = []; const scripts = new Map();
const ask = (method, params = {}) => send(JSON.stringify({ id: ++id, method, params }));
function receive(message) { const m = JSON.parse(message);
  if (m.method === "Debugger.scriptParsed" && m.params.url) scripts.set(m.params.url, m.params.scriptId);
  if (m.result?.locations) offered = m.result.locations;
  if (m.method === "Debugger.paused") { const f = m.params.callFrames[0]; places.push(f.functionName + ":" + f.location.lineNumber + ":" + f.location.columnNumber); if (f.functionName === "run") action = "Debugger.resume"; ask(places.length < 900 ? action : "Debugger.resume"); } }
ask("Debugger.enable");
const text = `(function () { const o = { zero() { return 0; }, one(a) { return a; }, two(a, b) { return a + b; }, many(...v) { return v.length; }, get g() { return 5; }, *gen(a, b, c) { yield a; yield* [b, c]; } };
class A { constructor(a, b, c) { this.v = [a, b, c]; } } class B extends A { constructor(...v) { super(...v, 3); this.w = 1; } }
function one(a) { return a; } function two(a, b) { return a * b; } function many(...v) { return v.at(-1); } function guarded() { try { o.none(1, 2); } catch (e) { return two(e.name.length, 2); } finally { one(1); } }
function all(x) { let s = o.zero() + o.one(x) + o.two(x, 2) + o.many(x, 2, 3, 4);
  s += two(x, 1) + one(x) + many(1, 2, x); s += o.many(...[1, 2], x) + new A(1, 2, x).v.length + new B(1, x).w + o.g;
  for (const v of o.gen(1, x, 3)) s += v; const { a = o.two(1, 1), ...r } = { b: x }; s += a + r.b;
  with ({ inner: (a, b) => a - b }) { s += inner(5, 1) + one(2) + two(3, 4); }
  s += eval("one(x) + 1"); s += [3, 1, 2].sort((a, b) => o.two(a, -b)).at(-1); guarded(); debugger; return s + \`\${o.two(x, x)}\`; }
return all; })()\n//# sourceURL=`;
const hash = (list) => list.reduce((h, p) => { for (const c of p) h = h * 31 + c.charCodeAt(0) | 0; return h; }, 0);
function run(tier, how) {
  const url = `${tier}-${how}.js`, all = (0, eval)(text + url); all(1); all(2);
  if (tier === "sparkplug") %CompileBaseline(all); if (tier === "turbofan") { %PrepareFunctionForOptimization(all); all(1); all(2); %OptimizeFunctionOnNextCall(all); all(2); }
  places = []; let breakpoints = 0;
  if (how === "steps") { action = "Debugger.stepInto"; %ScheduleBreak(); } else { action = "Debugger.resume"; ask("Debugger.getPossibleBreakpoints", { start: { scriptId: scripts.get(url), lineNumber: 0, columnNumber: 0 } }); for (const l of offered) { ask("Debugger.setBreakpoint", { location: { scriptId: l.scriptId, lineNumber: l.lineNumber, columnNumber: l.columnNumber } }); breakpoints++; } }
  const r = all(4); action = "Debugger.resume"; const seen = places; places = []; print(url, r, breakpoints, seen.length, hash(seen), seen.slice(0, 5).join(" "), seen.slice(-3).join(" ")); }
for (const tier of ["interpreter", "sparkplug", "turbofan"]) for (const how of ["steps", "breakpoints"]) run(tier, how);
