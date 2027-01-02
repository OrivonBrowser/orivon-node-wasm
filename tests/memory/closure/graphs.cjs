// node --expose-gc [--experimental-wasm-jspi] graphs.cjs <from> <count> [every]: random graphs of what a collection reaches late. WeakMaps whose keys hang on vm contexts, scripts, callbacks,
// waiting calls (JSPI), AsyncLocalStorage, channels and other WeakMaps' values; contexts hold each other; then all or most is dropped, and collections of each kind come from everywhere.
// A script's key is no question where it is gone (Node 24 frees it too).
// Whatever can still be reached, by WeakRef too, has to be whole. Prints one line, the same on every engine; `bad` lines say what was not whole.
const vm = require('node:vm'), { AsyncLocalStorage } = require('node:async_hooks'), dc = require('node:diagnostics_channel'), v8 = require('node:v8'), inspector = require('node:inspector');
const from = Number(process.argv[2] || 0), count = Number(process.argv[3] || 10); let bad = 0, checks = 0, seed = 0;
const fail = (what) => { if (bad++ < 20) console.log('bad', seed, what); };
const payload = (id) => ({ id, list: Array.from({ length: 6 }, (_, j) => ({ j: id * 7 + j, s: 'p' + id + '_' + j })), next: null });
const whole = (p, id, where) => { checks++; if (!p) return fail(where + ' gone ' + id); if (p.id !== id || p.list.length !== 6 || p.list.some((x, j) => x.j !== id * 7 + j || x.s !== 'p' + id + '_' + j)) fail(where + ' broken ' + id); };
// (import "m" "wait" (func (param externref) (result externref))) (func (export "f") (param externref externref) (result externref) local.get 1 call 0 drop local.get 0): param 0 is the key it alone holds
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 12, 2, 96, 1, 111, 1, 111, 96, 2, 111, 111, 1, 111, 2, 10, 1, 1, 109, 4, 119, 97, 105, 116, 0, 0, 3, 2, 1, 1, 7, 5, 1, 1, 102, 0, 1, 10, 11, 1, 9, 0, 32, 1, 16, 0, 26, 32, 0, 11]);
const waits = WebAssembly.promising ? WebAssembly.promising(new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { wait: new WebAssembly.Suspending((p) => p) } }).exports.f) : async (k, p) => { await p; return k; };
const als = new AsyncLocalStorage(), turn = () => new Promise((ok) => setImmediate(ok)); let junk, session, onPause = null;
const pause = (f) => { if (!session) { session = new inspector.Session(); session.connect(); session.post('Debugger.enable'); session.on('Debugger.paused', () => { const g = onPause; onPause = null; g?.(); }); } onPause = f; debugger; onPause = null; };
async function program (s) {
  const R = (n) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return (s >>> 8) % n; }, one = (...a) => a[R(a.length)];
  let ids = 0; const maps = [new WeakMap(), new WeakMap()], held = [], weak = [], waiting = [], contexts = [], scripts = [], registry = new FinalizationRegistry((h) => { whole(h.p, h.id, 'held value'); if (h.strong) fail('finalized but held ' + h.id); if (R(4) === 0) gc(); });
  const push = (n) => { for (let i = 0; i < n; i++) junk = Array.from({ length: 20000 }, (_, k) => ({ k })); };
  const collect = (d = 0) => { switch (R(d ? 7 : 11)) {
    case 0: case 1: case 2: gc(); break; case 3: gc({ type: 'minor' }); break; case 4: push(1 + R(6)); break; case 5: gc({ type: 'major', flavor: 'last-resort' }); break; case 6: gc({ type: 'minor' }); gc({ type: 'minor' }); gc(); break;
    case 7: vm.runInNewContext('gc(); gc()', { gc }); break; case 8: pause(() => collect(1)); break; case 9: [3, 1, 2].sort((a, b) => { gc(); return a - b; }); break; case 10: JSON.stringify({ toJSON () { gc(); return 1; } }); } };
  // An entry: a key, its value in one of the maps; perhaps the value holds the key of a next one, or a map of its own.
  const entry = (key, depth) => { const id = ++ids, m = one(...maps), p = payload(id); m.set(key, p); const e = { id, m, next: null }; if (depth > 0) { const k = one(() => ({ k: id }), () => Symbol('k' + id), () => [id], () => () => id)(); p.next = k; e.next = entry(k, depth - 1); } if (R(12) === 0) { const own = new WeakMap(); p.own = own; maps.push(own); if (maps.length > 6) maps.splice(R(maps.length), 1); } return e; };
  const see = (key, e, where) => { for (; e; e = e.next) { const p = e.m.get(key); whole(p, e.id, where); if (!p || !e.next) return; key = p.next; if (key === null || key === undefined) return fail(where + ' without next ' + e.id); } };
  const holders = [
    () => { const c = vm.createContext(one({}, { gc }, { deep: { a: [1] } })); const k = vm.runInContext(one('globalThis.k = { a: 1 }', 'globalThis.k = Symbol("c")', 'var k = function () { return 7 }; k', 'globalThis.k = [new Map([[1, {}]])]; k', 'const kk = {}; globalThis.get = () => kk; kk'), c); contexts.push(c); if (contexts.length > 1 && R(2)) { one(...contexts).other = c; c.back = one(...contexts); } return [c, k]; },
    () => { const k = {}, f = vm.compileFunction('return k', [], { contextExtensions: [{ k }], importModuleDynamically: () => k }); return [f, k]; },
    () => { const k = {}, sc = new vm.Script('import("x"); () => ' + ids, { filename: 'x' + ids, importModuleDynamically: Object.assign(() => k, { k }) }); scripts.push(sc); return [sc, k, 'soft']; },
    () => { const c = vm.createContext({}), k = {}; c.f = vm.runInContext('(o) => { const m = new WeakMap(); m.set(o, { o }); return { m, r: new WeakRef(o) }; }', c)(k); c.k = k; return [c, k]; },
    () => { const k = {}; let go; const h = { p: waits(k, new Promise((ok) => { go = ok; })) }; h.go = go; return [h, k, 'wait']; },
    () => { const k = {}; let go; const p = als.run({ k }, async () => { await new Promise((ok) => { go = ok; }); return als.getStore().k; }); return [{ p, go }, k, 'wait']; },
    () => { const k = {}, ch = dc.channel('ch' + s + '_' + ids), f = () => k; ch.subscribe(f); return [{ ch, f }, k]; },
    () => { const k = {}; return [new Proxy({}, { get: () => k }), k]; },
    () => { const k = {}, g = (function* () { yield 1; return k; })(); g.next(); return [g, k]; },
    () => { const k = {}, inner = vm.createContext({ k }), outer = vm.createContext({ inner }); inner.outer = outer; return [new WeakRef(outer) && outer, k]; },
  ];
  const make = () => { let [h, k, how] = one(...holders)(); const e = entry(k, R(4)), all = { h, r: new WeakRef(k), hr: new WeakRef(h), e, how }; const id = 1e6 + ids;
    if (R(3) === 0) registry.register(k, { p: payload(id), id, strong: false });
    if (R(3) === 0) held.push(all); else { all.h = null; weak.push(all); if (how === 'wait') waiting.push({ go: h.go, e, p: h.p }); } };
  const look = () => { for (const a of weak) { const k = a.r.deref(); if (k !== undefined) see(k, a.e, 'weak'); } for (const a of held) { const k = a.r.deref(); if (k === undefined) { if (a.how !== 'soft') fail('a held key is gone'); } else see(k, a.e, 'held'); } };
  const steps = 8 + R(20);
  for (let i = 0; i < steps; i++) { switch (R(9)) {
    case 0: case 1: case 2: make(); break; case 3: collect(); break; case 4: collect(); look(); break; case 5: await turn(); if (R(2)) look(); break; case 6: { const n = R(contexts.length + 1); contexts.splice(n, 3); scripts.splice(0, 2); if (held.length) held.splice(R(held.length), 1); break; }
    case 7: if (waiting.length) { const w = waiting.splice(R(waiting.length), 1)[0]; if (R(2)) collect(); w.go(1); const k = await w.p; if (R(2)) collect(); see(k, w.e, 'waited'); } break;
    case 8: if (R(6) === 0) await gc({ execution: 'async' }); else if (R(12) === 0) v8.queryObjects(WeakMap); else await Promise.resolve().then(() => collect()); } }
  collect(); look(); await turn(); await turn(); look();
  for (const w of waiting) { w.go(1); see(await w.p, w.e, 'waited last'); } return ids;
}
// A build with V8's test features collects at every <every>th allocation too (--allow-natives-syntax).
const every = Number(process.argv[4] || 0), at = every ? new Function('a', '%SetAllocationTimeout(a, a)') : () => {};
(async () => { let n = 0; at(every); for (seed = from; seed < from + count; seed++) n += await program((seed * 2654435761 + 12345) >>> 0); at(-1); console.log('programs', count, 'bad', bad); if (process.env.SHOW) console.log('entries', n, 'checks', checks); })().catch((e) => { console.log('ended by', e); process.exitCode = 1; });
