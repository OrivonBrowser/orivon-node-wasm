// Orders of memory that V8 promises, asked of the code it makes: several threads, millions of rounds. On a processor that keeps stores in order (x64) most of this cannot fail; on ARM it can.
//   d8 [flags] litmus.js -- [steps in thousands]       every line says how often the forbidden answer came
// The lines `free` ask with plain stores what the others ask with atomic ones: where they see nothing at all, this machine shows no reordering and the others prove little.
const ROUNDS = 1000 * +(arguments[0] ?? 200);
// A module: message passing, store buffering and independent reads, with plain, atomic and fenced accesses of WebAssembly.
const leb = (n) => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; }, sec = (id, b) => [id, ...leb(b.length), ...b], vec = (l) => [...leb(l.length), ...l.flat()], name = (s) => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))];
const get = (i) => [0x20, i], K = (n) => [0x41, ...(() => { const o = []; for (;;) { const b = n & 127; n >>= 7; if (n === 0 && !(b & 64) || n === -1 && b & 64) { o.push(b); return o; } o.push(b | 128); } })()];
const st = [0x36, 2, 0], ld = [0x28, 2, 0], ast = [0xfe, 0x17, 2, 0], ald = [0xfe, 0x10, 2, 0], fence = [0xfe, 3, 0], xchg = [0xfe, 0x41, 2, 0];
// (a, b, v): stores v to a, then to b.  (a, b) -> loads a, then b: a * 65536 + b.  (a, b, v) -> stores v to a, then loads b.
const both = (first, between, second) => [...get(0), ...get(2), ...first, ...between, ...get(1), ...get(2), ...second], reads = (first, between, second) => [...get(0), ...first, ...K(65536), 0x6c, ...between, ...get(1), ...second, 0x6a], stl = (first, between, second) => [...get(0), ...get(2), ...first, ...between, ...get(1), ...second];
const FUNCS = { ss: both(st, [], st), ssr: both(st, [], ast), ssf: both(st, fence, st), ssx: both(st, [], [...xchg, 0x1a]), ll: reads(ld, [], ld), lla: reads(ald, [], ld), llf: reads(ld, fence, ld), laa: reads(ald, [], ald), sl: stl(st, [], ld), sla: stl(ast, [], ald), slf: stl(st, fence, ld) };
const names = Object.keys(FUNCS), type = (n) => names[n].startsWith('ss') ? 0 : names[n][0] === 'l' ? 1 : 2;
// Beside them enough functions that the module is large and goes the direct way (4 KB).
const filler = Array.from({ length: 200 }, (_, i) => [...get(0), ...get(1), 0x6a, ...K(i * 77), 0x6c, ...get(0), 0x73, ...get(1), 0x74, ...get(0), 0x6a]);
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([[0x60, 3, 127, 127, 127, 0], [0x60, 2, 127, 127, 1, 127], [0x60, 3, 127, 127, 127, 1, 127]])), ...sec(2, vec([[...name('e'), ...name('m'), 2, 3, 2, 2]])),
  ...sec(3, vec([...names.map((_, i) => [type(i)]), ...filler.map(() => [1])])), ...sec(7, vec(names.map((n, i) => [...name(n), 0, ...leb(i)]))), ...sec(10, vec([...names.map((n) => FUNCS[n]), ...filler].map((b) => [...leb(b.length + 2), 0, ...b, 11])))]);
const js = `const jsf = { ss(a, b, v) { M[a >> 2] = v; M[b >> 2] = v; }, ssr(a, b, v) { M[a >> 2] = v; Atomics.store(M, b >> 2, v); }, ssx(a, b, v) { M[a >> 2] = v; Atomics.exchange(M, b >> 2, v); }, ll(a, b) { const x = M[a >> 2]; return x * 65536 + M[b >> 2] | 0; }, lla(a, b) { const x = Atomics.load(M, a >> 2); return x * 65536 + M[b >> 2] | 0; }, sl(a, b, v) { M[a >> 2] = v; return M[b >> 2]; }, sla(a, b, v) { Atomics.store(M, a >> 2, v); return Atomics.load(M, b >> 2); } };
jsf.laa = (a, b) => Atomics.load(M, a >> 2) * 65536 + Atomics.load(M, b >> 2) | 0; jsf.ssf = jsf.ssx; jsf.llf = jsf.lla; jsf.slf = jsf.sla;`;
// Rounds of a few hundred steps, each on two lines of memory of its own. The sides start together; what each saw lies in memory, and side 0 looks at it once all have ended.
const source = `let M, F; ${js}
onmessage = ({ data: { memory, module, way, side, sides, shape, use, steps, rounds } }) => { M = new Int32Array(memory.buffer); F = way === 'js' ? jsf : new WebAssembly.Instance(module, { e: { m: memory } }).exports;
  const f = F[use[side]], X = (i) => 1024 + i * 128, Y = (i) => 32768 + i * 128, SAW = (s) => 16384 + s * 256, mine = SAW(side); let bad = 0;
  const step = { mp: [(i, v) => { f(X(i), Y(i), v); }, (i) => { M[mine + i] = f(Y(i), X(i)); }], sb: [(i, v) => { M[mine + i] = f(X(i), Y(i), v); }, (i, v) => { M[mine + i] = f(Y(i), X(i), v); }],
    iriw: [(i, v) => { f(X(i), X(i) + 64, v); }, (i, v) => { f(Y(i), Y(i) + 64, v); }, (i) => { M[mine + i] = f(X(i), Y(i)); }, (i) => { M[mine + i] = f(Y(i), X(i)); }] }[shape][side], backwards = shape === 'mp' && side === 1;
  const split = (x, v) => [(x >>> 16) === v, (x & 65535) === v], wrong = { mp: (i, v) => { const [y, x] = split(M[SAW(1) + i], v); return y && !x; }, sb: (i, v) => M[SAW(0) + i] !== v && M[SAW(1) + i] !== v, iriw: (i, v) => { const [a, b] = split(M[SAW(2) + i], v), [c, d] = split(M[SAW(3) + i], v); return a && !b && c && !d; } }[shape];
  for (let n = 1; n <= rounds; n++) { const v = n % 32000; if (side === 0) { for (let s = 1; s < sides; s++) while (Atomics.load(M, s * 16) !== n); Atomics.store(M, 0, n); } else { Atomics.store(M, side * 16, n); while (Atomics.load(M, 0) !== n); }
    if (backwards) for (let i = steps - 1; i >= 0; i--) step(i, v); else for (let i = 0; i < steps; i++) step(i, v);
    if (side) { Atomics.store(M, side * 16 + 1, n); while (Atomics.load(M, 1) !== n); } else { for (let s = 1; s < sides; s++) while (Atomics.load(M, s * 16 + 1) !== n); for (let i = 0; i < steps; i++) if (wrong(i, v)) bad++; Atomics.store(M, 1, n); } }
  postMessage(bad); };`;
const STEPS = 200, module = new WebAssembly.Module(bytes); let failed = 0;
const run = (way, shape, use, allowed) => { const memory = new WebAssembly.Memory({ initial: 2, maximum: 2, shared: true }), rounds = Math.ceil(ROUNDS / STEPS);
  const ws = use.map((_, side) => { const w = new Worker(source, { type: 'string' }); w.postMessage({ memory, module: way === 'js' ? null : module, way, side, sides: use.length, shape, use, steps: STEPS, rounds }); return w; });
  const bad = ws.map((w) => w.getMessage())[0]; for (const w of ws) w.terminate(); if (!allowed && bad) failed++;
  print(`${allowed ? 'free' : bad ? 'BAD ' : 'ok  '} ${way} ${shape} ${use.join(' ')}: ${bad} of ${rounds * STEPS}`); };
for (const way of ['js', 'wasm']) {
  run(way, 'mp', ['ss', 'll'], true); run(way, 'sb', ['sl', 'sl'], true);
  for (const w of ['ssr', 'ssf', 'ssx']) for (const r of ['lla', 'llf']) run(way, 'mp', [w, r]);
  for (const f of ['sla', 'slf']) run(way, 'sb', [f, f]);
  run(way, 'iriw', ['ssr', 'ssr', 'laa', 'laa']); }
print(failed ? `${failed} FAILED` : 'all ok'); if (failed) quit(1);
