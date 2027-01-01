// d8 --expose-gc --wasm-wasmfx cont-graphs.js -- <wasm-module-builder.js> <from> <count>: random graphs of continuations that wait. A cell is an instance whose global holds one, whose local holds
// a key, whose value in a WeakMap holds the next cell; so each is reached only after the one before it was looked at. Cells are dropped, gone on with and looked at between collections of each kind.
d8.file.execute(arguments[0]); const from = Number(arguments[1] || 0), count = Number(arguments[2] || 20); let bad = 0, checks = 0, seed;
const b = new WasmModuleBuilder(), rr = b.addType(kSig_r_r), rv = b.addType(kSig_r_v), crr = b.addCont(rr), crv = b.addCont(rv), tag = b.addTag(kSig_v_v), g = b.addGlobal(wasmRefNullType(crv), true, false).index;
const hold = b.addFunction('hold', rr).addBody([kExprSuspend, tag, kExprLocalGet, 0]).exportFunc();
// Two stacks deep: the outer one resumes the inner one, which suspends to the first.
const deep = b.addFunction('deep', rr).addBody([kExprLocalGet, 0, kExprRefFunc, hold.index, kExprContNew, crr, kExprResume, crr, 0]).exportFunc();
for (const [n, f] of [['start', hold], ['startDeep', deep]]) b.addFunction(n, kSig_v_r).addBody([
  kExprBlock, kWasmRef, crv, kExprLocalGet, 0, kExprRefFunc, f.index, kExprContNew, crr, kExprResume, crr, 1, kOnSuspend, tag, 0, kExprUnreachable, kExprEnd, kExprGlobalSet, g]).exportFunc();
const give = b.addFunction('give', rr).addBody([kExprLocalGet, 0]).exportFunc();
b.addFunction('bound', kSig_v_r).addBody([kExprLocalGet, 0, kExprRefFunc, give.index, kExprContNew, crr, kExprContBind, crr, crv, kExprGlobalSet, g]).exportFunc(); // One that never ran holds the key.
b.addFunction('finish', kSig_r_v).addBody([kExprGlobalGet, g, kExprResume, crv, 0]).exportFunc();
const module = b.toModule();
const fail = (w) => { if (bad++ < 20) print('bad', seed, w); };
const whole = (v, id, w) => { checks++; if (!v || v.id !== id || v.list.length !== 5 || v.list.some((x, j) => x.j !== id * 3 + j)) fail(w + ' ' + id + (v ? ' broken' : ' gone')); };
function program (s) {
  const R = (n) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return (s >>> 8) % n; }; let ids = 0, junk; const maps = [new WeakMap(), new WeakMap(), new WeakMap()], live = [], weak = [];
  const collect = () => { switch (R(6)) { case 0: case 1: gc(); break; case 2: gc({ type: 'minor' }); break; case 3: for (let i = 0; i < 8; i++) junk = Array.from({ length: 20000 }, (_, k) => ({ k })); break; case 4: gc({ type: 'major', flavor: 'last-resort' }); break; case 5: gc({ type: 'minor' }); gc({ type: 'minor' }); gc(); } };
  // A cell that holds {depth} more behind it, and what is to be found there.
  const cell = (depth) => { const id = ++ids, m = maps[R(3)], c = new WebAssembly.Instance(module).exports, key = R(4) ? { id } : Symbol('k' + id), v = { id, list: Array.from({ length: 5 }, (_, j) => ({ j: id * 3 + j })), next: null }, e = { id, m, next: null, bound: false };
    if (depth) [v.next, e.next] = cell(depth - 1); m.set(key, v); c[['start', 'startDeep', 'bound'][R(3)]](key); if (R(5) === 0) weak.push([new WeakRef(key), e]); return [c, e]; };
  const walk = (c, e, w) => { for (; e; e = e.next) { if (R(9) === 0) collect(); const key = c.finish(), v = e.m.get(key); whole(v, e.id, w); if (!v) return; c = v.next; } };
  for (let i = 0, n = 10 + R(20); i < n; i++) switch (R(6)) {
    case 0: case 1: live.push(cell(R(6))); break; case 2: if (R(3) === 0) cell(R(5)); else collect(); break; case 3: collect(); break; case 4: if (live.length) { const [c, e] = live.splice(R(live.length), 1)[0]; walk(c, e, 'walk'); } break;
    case 5: collect(); for (const [r, e] of weak) { const k = r.deref(); if (k !== undefined) whole(e.m.get(k), e.id, 'weak'); } }
  collect(); for (const [c, e] of live) walk(c, e, 'last');
}
for (seed = from; seed < from + count; seed++) program((seed * 2654435761 + 99) >>> 0);
print('programs', count, 'bad', bad, 'checks', checks);
