// Flags: --allow-natives-syntax --no-lazy-feedback-allocation
// A getter that C++ gives to one kind of object alone, called by optimized code that does not know the receiver: a builtin has to look at each, and at whether it may be read at all.
const div = new d8.dom.Div(); let p = div, found; while (p && !found) { p = Object.getPrototypeOf(p); found = Object.getOwnPropertyDescriptor(p, "nodeType")?.get; }
const g = found, xs = [div, {}, 1, [], new Proxy(div, {}), new d8.dom.EventTarget(), Object.create(div), () => 1, "a", null, undefined, new Date(0), new Map(), /a/, new d8.dom.Div()];
function mid(x) { return g.call(x); }
function top(x) { return g.call(x); }
const all = (f) => print(xs.map((x) => { try { return f(x); } catch (e) { return e.name; } }).join());
%PrepareFunctionForOptimization(mid); all(mid); %OptimizeMaglevOnNextCall(mid); mid(div); all(mid); all(mid);
%PrepareFunctionForOptimization(top); all(top); %OptimizeFunctionOnNextCall(top); top(div); all(top); all(top);
