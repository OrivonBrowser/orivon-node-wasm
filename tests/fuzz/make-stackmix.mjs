// Stacks of every kind mixed at random: a program goes deep through one kind of call after another, and there runs the microtasks, wakes calls of WebAssembly that wait since another depth, starts and resumes
// continuations and generators made elsewhere, ends the stack and catches that, collects, deoptimises and throws. Seeds that 3 divides have no continuations, those with 1 left no calls that wait, the others both: V8 itself ends now and then where they mix. One text for all seeds; the seed says what happens. Needs NW_FLAGS=--wasm-wasmfx on both sides.
// Depths stay under half of what the native d8 has room for, so the end of the stack is met where the program asks for it alone.
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)]));
const section = (id, body) => [id, ...leb(body.length), ...body], REF = 0x6f, I32 = 0x7f, F64 = 0x7c, get = i => [0x20, i], call = i => [0x10, i], END = 0x0b, c8 = [0x63, 8], SLOTS = 4;
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), END]; return [...leb(b.length), ...b]; };
// Types: 0 (ref ref)->ref, 1 (ref)->ref, 2 (ref)->i32, 3 ()->(), 4 (ref)->(), 5 (ref f64)->f64, 6 ()->i32, 7 cont of 4, 8 cont of 3.
const bytes = [0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec([[0x60, 2, REF, REF, 1, REF], [0x60, 1, REF, 1, REF], [0x60, 1, REF, 1, I32], [0x60, 0, 0], [0x60, 1, REF, 0], [0x60, 2, REF, F64, 1, F64], [0x60, 0, 1, I32], [0x5d, 4], [0x5d, 3]])),
  ...section(2, vec([[...str('m'), ...str('next'), 0, 1], [...str('m'), ...str('wait'), 0, 1], [...str('m'), ...str('more'), 0, 2], [...str('m'), ...str('num'), 0, 5]])),
  ...section(3, vec([[0], [4], [5], ...Array.from({ length: SLOTS }, () => [[2], [6]]).flat()])), ...section(13, vec([[0, 3]])),
  ...section(6, vec(Array.from({ length: SLOTS }, () => [...c8, 1, 0xd0, 8, END]))),
  ...section(7, vec([[...str('waits'), 0, 4], [...str('body'), 0, 5], [...str('sum'), 0, 6], ...Array.from({ length: SLOTS }, (_, i) => [[...str('start' + i), 0, 7 + 2 * i], [...str('step' + i), 0, 8 + 2 * i]]).flat()])),
  ...section(10, vec([
    // waits(before, after): what before() gives is waited for, twice, and handed on.
    f([[1, REF]], get(0), call(0), call(1), 0x21, 2, get(1), call(0), call(1), 0x1a, get(2)),
    // body(more): as long as more() says so, suspend.
    f([], [0x03, 0x40], get(0), call(2), [0x04, 0x40], 0xe2, 0, 0x0c, 1, END, END),
    // sum(next, x): with a number that lives across the call.
    f([[1, F64]], get(1), 0x44, 0, 0, 0, 0, 0, 0, 0xe0, 0x3f, 0xa0, 0x21, 2, get(0), get(2), call(3), get(2), 0xa0, get(1), 0xa1),
    ...Array.from({ length: SLOTS }, (_, i) => [
      f([], [0x02, ...c8], get(0), 0xd2, 5, 0xe0, 7, 0xe3, 7, 1, 0, 0, 0, 0x41, 0, 0x0f, END, 0x24, i, 0x41, 1),
      f([[1, ...c8]], 0x23, i, 0x21, 0, 0xd0, 8, 0x24, i, [0x02, ...c8], get(0), 0xe3, 8, 1, 0, 0, 0, 0x41, 0, 0x0f, END, 0x24, i, 0x41, 1)]).flat(),
  ]))];
const text = `
let s = SEED >>> 0; const rnd = n => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; const t = Math.imul(s ^ s >>> 13, 0x297a2d39) >>> 0; return ((t ^ t >>> 16) >>> 0) % n; };
const say = (...a) => out(a.join(' ')), told = e => e instanceof RangeError ? 'RangeError' : e.name + ':' + e.message;
let ops = OPS, spent = 0, K = 0, inside = 0; const shape = { __proto__: { k: 1 } }, forget = () => { K = K + 1 & 1; Object.setPrototypeOf(shape, { k: 1 - K }); };
const pending = [], gens = [], after = (n, p) => p.then(v => say('then', n, v), e => say('failed', n, told(e))); let names = 0;
const hold = () => { let r, j; const p = new Promise((a, b) => { r = a; j = b; }); p.catch(() => {}); pending.push([r, j]); return p; };
const wasm = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(BYTES)), { m: { next: f => f(), wait: new WebAssembly.Suspending(x => x), more: f => f(), num: (f, x) => +f() * 0 + x } }).exports, promising = WebAssembly.promising(wasm.waits);
const kinds = [['return NEXT;', 6000], ['return [1].map(() => NEXT)[0];', 1200], ['return ({ get x() { return NEXT; } }).x;', 1200], ['return new Proxy({}, { get() { return NEXT; } }).x;', 1200], ["return +('' + { toString() { return '' + NEXT; } });", 900], ["return +'a'.replace(/a/g, () => NEXT);", 200],
  ['return new (class { constructor() { this.v = NEXT; } })().v;', 1400], ['return [...(function* () { yield NEXT; })()][0];', 500], ['let r; [2, 1].sort(() => { r ??= NEXT; return 0; }); return r;', 500], ['return wasm.sum(() => NEXT, n + 0.25) - n + r0;', 500], ['return Reflect.apply((a, b) => a + b, null, [0, NEXT]);', 1200], ['return Math.max(...[-1, NEXT]);', 1200], ['let r, bad, e; (async () => { try { r = NEXT; } catch (x) { bad = true; e = x; } })(); if (bad) throw e; return r;', 800]];
const lost = w => say('LOST', w);
const dives = kinds.map(([body]) => new Function('wasm', 'shape', 'lost', 'told', 'say', 'return function go(n, half, act) { if (n === 0) return act(); const o = { n }, d = n + 0.5, r0 = 0; const step = () => { ' + body.replaceAll('NEXT', 'go(n - 1, half, act)') + ' }; let r; if (n === half) { try { r = step(); } catch (e) { say("caught", told(e)); r = 3; } } else r = step(); if (o.n !== n || d - 0.5 !== n) lost(n); return r + (shape.k - shape.k); }')(wasm, shape, lost, told, say));
const endless = n => endless(n + 1) + 1, endlessMap = () => [1].map(endlessMap)[0];
const gen = function* (a) { let i = 0; const o = { a }; try { while (true) { const got = yield act() + i++; if (o.a !== a) lost('gen'); if (got === 7) return 5; } } finally { say('gen ends', a, i); } };
const acts = {
  dive() { const k = rnd(kinds.length), part = [0.002, 0.05, 0.12, 0.25][rnd(4)]; if (spent + part > 0.5) return 0; const n = Math.ceil(kinds[k][1] * part); spent += part; try { return dives[k](n, rnd(2) ? n >> 1 : 0, act); } finally { spent -= part; } },
  wake() { if (!pending.length) return 1; const [r, j] = pending.splice(rnd(pending.length), 1)[0]; if (rnd(5)) r(rnd(100)); else j(new Error('no ' + rnd(9))); %PerformMicrotaskCheckpoint(); return 2; },
  tasks() { %PerformMicrotaskCheckpoint(); return 3; },
  waits() { const n = names++; after('w' + n, promising(() => { act(); return rnd(4) ? hold() : 5; }, () => { act(); return rnd(3) ? n : hold(); })); return 4; },
  begins() { const i = rnd(4), n = names++; let left = 1 + rnd(4); say('starts', i, wasm['start' + i](() => { act(); return left-- > 0 ? 1 : 0; })); return 5; },
  steps() { const i = rnd(4); say('steps', i, wasm['step' + i]()); return 6; },
  gen() { if (gens.length < 3) { gens.push(gen(gens.length)); } const r = gens[rnd(gens.length)].next(rnd(9)); say('gen', r.value, r.done); return 7; },
  waitsAsync() { const n = names++; after('a' + n, (async o => { act(); o.v += await hold(); act(); await null; act(); return o.v; })({ v: n })); return 8; },
  ends() { try { (rnd(2) ? endless : endlessMap)(0); } catch (e) { say('end', told(e)); } return 9; },
  endsOut() { return endless(0); },
  collect() { gc(rnd(2) ? { type: 'minor' } : undefined); return 10; },
  forget() { forget(); return 11; }, forgetCollect() { forget(); gc(); return 12; },
  throws() { throw new Error('low ' + rnd(99)); },
  trace() { const l = Error.stackTraceLimit; Error.stackTraceLimit = 30; const o = {}; Error.captureStackTrace(o); Error.stackTraceLimit = l; say(o.stack.split('\\n').slice(1).map(x => /at (?:async )?(?:new )?([\\w.<>]*)/.exec(x)?.[1].replace(/^.*\\./, '')).join()); return 13; },
  clones() { return structuredCloneLike(() => act()); }, parses() { return JSON.parse('[1,[2]]', (k, v) => k === '1' && !ops-- ? act() : v).length; },
};
const structuredCloneLike = f => d8.serializer.deserialize(d8.serializer.serialize({ get x() { return f(); } })).x;
const order = Object.keys(acts), weigh = [...order.filter(x => MODE === 1 ? x !== 'waits' : MODE === 2 || x !== 'begins' && x !== 'steps'), 'dive', 'dive', 'dive', 'dive', 'wake', 'wake', 'waitsAsync', 'gen', ...(MODE === 1 ? [] : ['waits', 'waits']), ...(MODE ? ['steps', 'steps', 'begins'] : [])];
function act() { let r = 0; for (let n = 1 + rnd(3); n-- > 0 && ops-- > 0;) { const name = weigh[rnd(weigh.length)]; say(name); if (rnd(3)) { try { r = acts[name](); } catch (e) { say(name, 'threw', told(e)); } } else r = acts[name](); } return r; }
while (ops > 0) { try { act(); } catch (e) { say('top', told(e)); } if (!rnd(4)) %PerformMicrotaskCheckpoint(); }
ops = 0; while (pending.length) { pending.shift()[0](1); %PerformMicrotaskCheckpoint(); }
for (let i = 0; i < 4; i++) for (let n = 0; n < 9; n++) try { say('last', i, wasm['step' + i]()); } catch (e) { say('last', i, told(e)); break; }
%PerformMicrotaskCheckpoint();
`;
export const program = seed => text.replaceAll('MODE', seed % 3).replace('SEED', seed).replace('OPS', 40 + seed % 7 * 40).replace('BYTES', JSON.stringify(bytes));
