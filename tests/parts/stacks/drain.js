// Flags: --allow-natives-syntax --expose-gc
// Calls that wait for a promise, begun at one depth and gone on with at another: the microtasks run while thousands of frames lie on other stacks of the engine, and what they do throws, overflows, collects or waits again.
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 12, 2, 0x60, 1, 0x6f, 1, 0x6f, 0x60, 2, 0x6f, 0x6f, 1, 0x6f, 2, 13, 2, 1, 109, 1, 119, 0, 0, 1, 109, 1, 112, 0, 1, 3, 2, 1, 0, 7, 5, 1, 1, 97, 0, 2, 10, 21, 1, 19, 0, 0x20, 0, 0x20, 0, 0x10, 0, 0x10, 1, 0x10, 0, 0x20, 0, 0x10, 1, 0x1a, 0x20, 0, 0x0b]);
let seed = 7; const random = n => ((seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 8) % n, down = (n, g) => { const o = { n }; const r = n === 0 ? g() : down(n - 1, g); if (o.n !== n) print('LOST'); return r; };
const endless = n => endless(n + 1) + 1, waiting = [], log = {}; const count = what => { log[what] = (log[what] ?? 0) + 1; };
const acts = [() => 0, () => gc({ type: 'minor' }), () => { try { endless(0); } catch (e) { count(e.name); } }, () => { throw new Error('act'); }, () => { endless(0); }, () => down(random(3000), () => begin()), () => { for (let i = 0; i < 3; i++) begin(); }, () => JSON.stringify([{ toJSON: () => begin() }]), () => gc()];
let begun = 0;
const pair = (k, r) => { if (k.ok !== 1) print('LOST k'); if (random(4) === 0) acts[random(acts.length)](); return k; };
const wait = k => { const p = random(3); return p === 0 ? Promise.resolve(k) : new Promise((go, fail) => { waiting.push(random(5) ? () => go(k) : () => fail(new Error('refused'))); }); };
const call = WebAssembly.promising(new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { w: new WebAssembly.Suspending(wait), p: pair } }).exports.a);
const begin = () => { if (begun++ > 1500) return; const o = { ok: 1 }; call(o).then(v => count(v === o ? 'right' : 'WRONG'), e => count(e.name + (e instanceof RangeError ? '' : ' ' + e.message))); };
for (let i = 0; i < 200; i++) down(random(2500), begin);
for (let turn = 0; turn < 4000 && waiting.length; turn++) { const k = random(waiting.length); const go = waiting.splice(k, 1 + random(4)); down(random(4000), () => { for (const g of go) g(); %PerformMicrotaskCheckpoint(); }); }
let all = 0; for (const k in log) all += k === 'RangeError' ? 0 : log[k]; print(JSON.stringify(log), waiting.length, down(4000, () => 'end'));
