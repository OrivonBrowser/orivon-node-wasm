// Flags: --allow-natives-syntax --expose-gc --wasm-wasmfx
// Continuations and calls that wait for a promise, in each other at random: begun, resumed, thrown into and dropped at any depth of JavaScript, with collections, exceptions and ends of the stack between.
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)]));
const section = (id, body) => [id, ...leb(body.length), ...body], REF = 0x6f, I32 = 0x7f, get = i => [0x20, i], set = i => [0x21, i], call = i => [0x10, i], END = 0x0b, C = [0x63, 1], none = [0xd0, 1], put = [0x26, 0], take = [0x25, 0];
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), END]; return [...leb(b.length), ...b]; };
const step = resume => f([[1, ...C]], [0x02, 2], get(1), get(0), take, get(0), none, put, resume, 0x0f, END, set(2), set(1), get(0), get(2), put, get(1));
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec([[0x60, 1, REF, 1, REF], [0x5d, 0], [0x60, 0, 2, REF, ...C], [0x60, 2, REF, REF, 1, REF], [0x60, 1, I32, 0], [0x60, 2, I32, REF, 1, REF], [0x60, 1, REF, 0]])),
  ...section(2, vec([[...str('m'), ...str('cb'), 0, 0], [...str('m'), ...str('pair'), 0, 3], [...str('m'), ...str('wait'), 0, 0]])), ...section(3, vec([[0], [4], [5], [5], [0]])), ...section(4, vec([[...C, 0, 32]])), ...section(13, vec([[0, 0], [0, 6]])),
  ...section(7, vec(['body', 'make', 'step', 'kill', 'waits'].map((n, i) => [...str(n), 0, 3 + i]))),
  ...section(10, vec([
    f([[1, REF]], get(0), call(0), 0xe2, 0, call(0), 0xe2, 0, set(1), get(0), get(1), call(1)),
    f([], get(0), 0xd2, 3, 0xe0, 1, put), step([0xe3, 1, 1, 0, 0, 0]), step([0xe4, 1, 1, 1, 0, 0, 0]),
    f([[1, REF]], get(0), call(0), call(2), call(0), set(1), get(0), get(1), call(1)),
  ]))]);
let seed = 1, budget = 0, trace = 0, serial = 0; const random = n => ((seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 8) % n, note = x => { trace = Math.imul(trace, 31) + x | 0; }, seen = {};
const down = (n, g) => { const o = { n }; const r = n === 0 ? g() : down(n - 1, g); if (o.n !== n) print('LOST'); return r; }, endless = n => endless(n + 1) + 1;
const ask = g => { try { const r = g(); note(r?.id ?? 3); } catch (e) { const what = e instanceof RangeError ? 'RangeError' : e instanceof WebAssembly.Exception ? 'exception' : `${e.name} ${e.message}`; seen[what] = (seen[what] ?? 0) + 1; note(what.length); } };
const object = () => ({ id: ++serial, ok: 1 });
const acts = [() => { }, () => gc({ type: 'minor' }), () => gc(), () => ask(() => endless(0)), () => { throw new Error('act'); }, () => { const i = random(32); m.make(i); ask(() => m.step(i, object())); }, () => ask(() => m.step(random(32), object())), () => ask(() => m.step(random(32), object())), () => ask(() => m.kill(random(32), object())),
  () => { const i = random(32); m.make(i); let left = random(4); const go = () => { ask(() => m.step(i, object())); if (left--) down(random(900), go); }; go(); }, () => { promising(object()).then(v => { note(v.id); }, e => { note(e.name.length); }); }, () => m.step(random(32), object()), () => ask(() => m.body(object()))];
const cb = o => { if (o.ok !== 1) print('LOST o'); if (budget-- > 0 && random(3)) { const act = acts[random(acts.length)]; if (random(4)) act(); else down(random(700), act); } return o; };
const m = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { cb, pair: (k, r) => { if (k.ok !== 1 || r.ok !== 1) print('LOST pair'); return k; }, wait: new WebAssembly.Suspending(o => random(4) ? Promise.resolve(o) : Promise.reject(new Error('refused'))) } }).exports, promising = WebAssembly.promising(m.waits);
(async () => { for (let s = 1; s <= 120; s++) { seed = s * 7919; budget = 120; trace = 0; for (let k = 0; k < 12; k++) down(random(600), () => ask(() => acts[5 + random(8)]())); for (let k = 0; k < 40; k++) await 0; print(s, trace, serial); } print(JSON.stringify(seen)); })().catch(e => print('FAILED', e));
