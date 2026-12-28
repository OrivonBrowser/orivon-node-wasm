// Flags: --expose-gc --allow-natives-syntax --stress-compaction --single-threaded
// Memory that held code of JavaScript holds code of WebAssembly after a collection: its frames are known for what they are. One run in some four hits a place of the kind; a build with checks ends there.
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = i => [...leb(i.length), ...i.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)])), sec = (id, b) => [id, ...leb(b.length), ...b];
const module = (n, salt = 0) => new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([[0x60, ...vec([[0x6f]]), ...vec([[0x6f]])]])), ...sec(2, vec([[...str('m'), ...str('w'), 0, 0]])),
  ...sec(3, vec(Array.from({ length: n }, () => [0]))), ...sec(7, vec(Array.from({ length: n }, (_, i) => [...str('f' + i), 0, ...leb(i + 1)]))),
  ...sec(10, vec(Array.from({ length: n }, (_, i) => { const b = [0, 0x41, ...leb(salt), 0x1a]; for (let k = 0; k <= i % 40; k++) b.push(0x20, 0, 0x10, 0, 0x1a); b.push(0x20, 0, 0x0b); return [...leb(b.length), ...b]; })))]));
let walks = 0, wrong = 0; const kept = [];
let inside = false, lost = 0;
const walk = x => { const s = new Error('').stack; walks++; if (inside && !s.includes('wasm://')) lost++; return x; };
for (let round = 0; round < (+arguments[0] || 12); round++) {
  // A few functions with hundreds of calls each: every place that a call comes back to is looked up while the stack is walked.
  let made = [];
  for (let i = 0; i < 6; i++) { const f = Function('walk', 'x', `let y = x + ${round * 10 + i} | 0; ${'walk(y);'.repeat(400)} return y;`); %PrepareFunctionForOptimization(f); f(x => x, 1); f(x => x, 2); %OptimizeFunctionOnNextCall(f); f(walk, 3); made.push(f); }
  made = null; gc(); gc(); gc();
  // Their memory goes to the code of WebAssembly.
  for (let m = 0; m < 30; m++) {
    const inst = new WebAssembly.Instance(module(60, round * 100 + m), { m: { w: walk } }).exports; kept.push(inst);
    for (let i = 0; i < 60; i++) { const held = { m, i }; inside = true; const back = inst['f' + i](held); inside = false; if (back !== held || back.m !== m || back.i !== i) wrong++; }
  }
}
print(walks > 1000, wrong, lost);
