// Flags: --allow-natives-syntax --maglev --maglev-inlining --maglev-escape-analysis
// An exception leaves an optimized frame whose object f.arguments made; the next optimized frame at its address is deoptimized.
let fail = false;
const box = { v: 1 }; box.v = 2; box.v = 1;
function inner() { if (fail) throw middle.arguments[0].x; }
function middle() { inner(); }
function outer() { const o = { x: 7 }; middle(o); }
function use(o) { return o.y; }
function next() { const o = { y: 3 }; const s = box.v + 1; return s + use(o); }
function none() { return box.v + 1; }
%PrepareFunctionForOptimization(middle);
%PrepareFunctionForOptimization(use);
function call(f) { try { return f(); } catch (e) { return e; } }
function callback() { try { [1].forEach(target); } catch (e) { return e; } return seen; }
let target, seen;
function round(name, how, optimize) {
  for (const after of [next, none]) {
    fail = false; box.v = 1;
    for (const f of [outer, after]) { %PrepareFunctionForOptimization(f); f(); f(); %OptimizeMaglevOnNextCall(f); f(); }
    if (optimize) optimize();
    fail = true;
    const e = how(outer);
    box.v = "a";
    print(name, after.name, e, how(after), after());
  }
}
round('interpreter', call);
round('maglev', call, () => { fail = false; %PrepareFunctionForOptimization(call); call(outer); call(none); %OptimizeMaglevOnNextCall(call); call(none); });
round('turbofan', call, () => { fail = false; %PrepareFunctionForOptimization(call); call(outer); call(none); %OptimizeFunctionOnNextCall(call); call(none); });
round('builtin', f => { target = () => { seen = undefined; seen = f(); }; return callback(); });
