// Flags: --expose-gc
// Limit: 120
// A constructor comes to the end of the stack after its receiver was made, and the making ran a collection that moved the context it was called in.
const words = new Map(); let seen = 0, ran = 0;
const args = new Array(6000).fill(1), few = [1, 2, 3];
class Base { constructor() { this.n = arguments.length; } }
function Old() { this.n = arguments.length; }
const made = (target) => new Proxy(target, { get(t, k) { ran++; gc({ type: 'minor' }); return t[k]; } });
// The context super() is called in is young: a closure keeps it.
class Spread extends Base { constructor(young = {}) { const f = () => young; super(...args); this.f = f; } }
class OfOld extends Old { constructor(young = {}) { const f = () => young; super(...args); this.f = f; } }
class Middle extends Base { constructor(...a) { const f = () => a; super(...a); this.f = f; } }
class Twice extends Middle { constructor(young = {}) { const f = () => young; super(...args); this.f = f; } }
const kinds = {
  spread: () => Reflect.construct(Spread, [], made(Base)).n, old: () => Reflect.construct(OfOld, [], made(Old)).n, twice: () => Reflect.construct(Twice, [], made(Base)).n,
  array: () => Reflect.construct(Array, args, made(Array)).length, direct: () => Reflect.construct(Base, args, made(Base)).n, map: () => Reflect.construct(Map, [], made(Map)).size,
};
function deep(depth, f) { if (depth > 0) { const r = deep(depth - 1, f); return r + 0; } return f(); }
for (const [name, f] of Object.entries(kinds)) {
  let right = 0, wrong = 0, ended = 0;
  const want = f();
  const at = (depth) => { try { deep(depth, f) === want ? right++ : wrong++; return true; } catch (e) { ended++; const w = String(e); words.set(w, (words.get(w) ?? 0) + 1); return false; } };
  for (let i = 0; i < 30; i++) at(1000);
  let low = 0, high = 200000; while (high - low > 8) { const middle = (low + high) >> 1; if (at(middle)) low = middle; else high = middle; }
  for (let d = Math.max(0, low - 500); d < low + 1500; d += 3) at(d);
  print(name, wrong, right > 0, ended > 0, ran > 0);
}
print([...words.keys()].join('; '));
