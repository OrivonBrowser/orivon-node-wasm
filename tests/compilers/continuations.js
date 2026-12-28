// Flags: --expose-gc --wasm-wasmfx
// Stack switching: thousands of continuations at once, resumed in any order with collections between; ones that throw, trap, overflow, are thrown into, dropped, used twice, bound and switched.
const source = `
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = items => [...leb(items.length), ...items.flat()];
const str = s => vec([...s].map(c => [c.charCodeAt(0)]));
const section = (id, body) => [id, ...leb(body.length), ...body];
const I32 = 0x7f, I64 = 0x7e, F64 = 0x7c, REF = 0x6f, CONT = 0x5d, END = 0x0b;
const get = i => [0x20, i], set = i => [0x21, i], call = i => [0x10, i], i32 = n => [0x41, n], ref = t => [0x63, t], fn = name => [0xd2, at(name)];
const NEW = 0xe0, BIND = 0xe1, SUSPEND = 0xe2, RESUME = 0xe3, RESUME_THROW = 0xe4, SWITCH = 0xe6;
const func = (p, r) => [0x60, ...vec(p.map(x => [x].flat())), ...vec(r.map(x => [x].flat()))];
const types = [
  func([I32], [I32]),                                // 0: a generator, and what {yield} gives and takes
  [CONT, 0],                                         // 1: a generator that waits
  func([], [I32, ref(1)]),                           // 2: what a handler of {yield} gets
  func([I32, I32], [I32]),                           // 3
  func([I32], []),                                   // 4: an exception
  func([I32, I64, F64, REF, I32], [I32]),            // 5: a generator with more to hold
  [CONT, 5],                                         // 6
  func([], [I32]),                                   // 7: the tag of the pairs
  func([REF], [I32]),                                // 8
  func([I32, REF, I32], []),                         // 9
  [0x4e, 2, ...func([I32, ref(11)], [I32]), CONT, 10], // 10, 11: one of a pair that switch to each other
  func([ref(1), I32], [I32]),                        // 12: a generator that holds another
  [CONT, 12],                                        // 13
];
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), END]; return [...leb(b.length), ...b]; };
const kinds = ['sum', 'deep', 'trap', 'thrower', 'catcher', 'through', 'endless', 'nest'];
const signatures = { sum: 0, deep: 0, trap: 0, thrower: 0, catcher: 0, through: 0, endless: 0, nest: 0, holder: 5, ping: 10, keeper: 12, make: 3, step: 3, kill: 3, hold: 9, twice: 0, pair: 0, drop: 0, link: 0, outside: 0 };
const names = Object.keys(signatures), at = name => 2 + names.indexOf(name);
const yields = [SUSPEND, 0], store = [0x26, 0], load = [0x25, 0], none = [0xd0, 1];
// In a function (i, x): resumes, and answers what was yielded, with the continuation in the table at i, or 1000000 + what was returned.
const run = (...resume) => f([[1, ...ref(1)]], [0x02, 2], get(1), get(0), load, resume, set(1), get(0), none, store, get(1), [0x41, 0xc0, 0x84, 0x3d], 0x6a, 0x0f, END, set(2), set(1), get(0), get(2), store, get(1));
const bodies = {
  // sum(n): yields the sum of what it was given, until that is 0
  sum: f([[1, I32]], [0x03, 0x40], get(1), get(0), 0x6a, 0x22, 1, yields, 0x22, 0, [0x0d, 0], END, get(1)),
  // deep(n): waits n frames down, and in every 16th on the way back
  deep: f([], get(0), 0x45, [0x04, I32], i32(3), yields, 0x05, get(0), i32(1), 0x6b, call(at('deep')), i32(1), 0x6a, get(0), i32(15), 0x71, [0x04, I32], i32(0), 0x05, get(0), yields, END, 0x6a, END),
  trap: f([], i32(7), get(0), yields, 0x6d),
  thrower: f([], get(0), yields, [0x08, 1]),
  // catcher(n): yields twice what is thrown into it
  catcher: f([], [0x02, I32], [0x1f, 0x40, 1, 0x00, 1, 0], get(0), yields, 0x0f, END, 0x00, END, i32(2), 0x6c, yields),
  // through(n): JavaScript stands between here and the handler
  through: f([], get(0), call(0)),
  endless: f([], get(0), call(at('endless')), i32(1), 0x6a),
  // nest(n): n continuations in each other, and the innermost waits
  nest: f([], get(0), 0x45, [0x04, I32], i32(9), yields, 0x05, get(0), i32(1), 0x6b, fn('nest'), [NEW, 1], [RESUME, 1, 0], i32(1), 0x6a, END),
  holder: f([], get(4), yields, get(3), call(1), 0x6a, get(0), 0x6a, get(1), 0xa7, 0x6a, get(2), 0xaa, 0x6a),
  // ping(n, other): the two of a pair count down in turns
  ping: f([], [0x03, 0x40], get(0), 0x45, [0x04, 0x40], i32(42), 0x0f, END, get(0), i32(1), 0x6b, get(1), [SWITCH, 11, 2], set(1), set(0), [0x0c, 0], END, 0x00),
  // keeper(c, n): waits, and then resumes c with what came
  keeper: f([], [0x02, 2], get(1), yields, get(0), [RESUME, 1, 1, 0, 0, 0], 0x0f, END, 0x1a, i32(1), 0x6a),
  make: f([], get(0), get(1), [0x25, 1], [0xfb, 0x17, 0], [NEW, 1], store, get(0)),
  step: run(RESUME, 1, 1, 0, 0, 0),
  kill: run(RESUME_THROW, 1, 1, 1, 0, 0, 0),
  // hold(i, r, n): four of the five arguments are bound before it starts
  hold: f([], get(0), get(2), get(2), 0xac, get(2), 0xb7, get(1), fn('holder'), [NEW, 6], [BIND, 6, 1], store),
  // twice(i): resumes a continuation again that has been resumed
  twice: f([], [0x02, 2], i32(5), get(0), load, [RESUME, 1, 1, 0, 0, 0], 0x0f, END, 0x1a, 0x1a, i32(1), get(0), load, [RESUME, 1, 0]),
  pair: f([], get(0), fn('ping'), [NEW, 11], fn('ping'), [NEW, 11], [RESUME, 11, 1, 1, 2]),
  // drop(n): n continuations that wait, each in the place of the one before
  drop: f([[1, ...ref(1)]], [0x03, 0x40], [0x02, 2], get(0), fn('sum'), [NEW, 1], [RESUME, 1, 1, 0, 0, 0], 0x0f, END, set(1), 0x1a, i32(0), get(1), store, get(0), i32(1), 0x6b, 0x22, 0, [0x0d, 0], END, i32(0)),
  // link(n): what is in the table at 0 is held by a keeper, that one by the next, n times
  link: f([[1, ...ref(1)]], [0x03, 0x40], [0x02, 2], get(0), i32(0), load, fn('keeper'), [NEW, 13], [BIND, 13, 1], [RESUME, 1, 1, 0, 0, 0], 0x0f, END, set(1), 0x1a, i32(0), get(1), store, get(0), i32(1), 0x6b, 0x22, 0, [0x0d, 0], END, i32(0)),
  outside: f([], get(0), yields),
};
const program = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec(types)),
  ...section(2, vec([[...str('m'), ...str('plain'), 0, 0], [...str('m'), ...str('seen'), 0, 8]])),
  ...section(3, vec(names.map(n => [signatures[n]]))),
  ...section(4, vec([[...ref(1), 0, ...leb(5000)], [0x70, 0, kinds.length]])),
  ...section(13, vec([[0, 0], [0, 4], [0, 7]])),
  ...section(7, vec(['sum', 'make', 'step', 'kill', 'hold', 'twice', 'pair', 'drop', 'link', 'outside'].map(n => [...str(n), 0, at(n)]))),
  ...section(9, vec([[0x02, 1, 0x41, 0, END, 0x00, ...vec(kinds.map(n => [at(n)]))], [0x03, 0x00, ...vec([[at('holder')], [at('ping')], [at('keeper')]])]])),
  ...section(10, vec(names.map(n => bodies[n]))),
]));
const { exports: x } = new WebAssembly.Instance(program, { m: { plain: n => x.outside(n), seen: r => r.i } });
const make = (i, kind) => x.make(i, kinds.indexOf(kind));
`;
eval(source.replace(/^const /gm, 'var '));
const outcome = go => { try { return go(); } catch (e) { return e.name + ': ' + (e instanceof RangeError ? '' : e instanceof WebAssembly.Exception ? 'thrown' : e.message); } };
let seed = 1;
const random = n => (seed = Math.imul(seed, 48271) >>> 0) % n;

make(0, 'sum'); print('sum', x.step(0, 5), x.step(0, 6), x.step(0, 7), x.step(0, 0), outcome(() => x.step(0, 1)));

// 4,000 at once: what each has summed is what this side has.
const COUNT = 4000, sums = [];
for (let i = 0; i < COUNT; i++) { make(i, 'sum'); if (i % 3) sums[i] = x.step(i, i); else sums[i] = 0; }
gc();
let wrong = 0;
for (let k = 0; k < 40000; k++) {
  const i = random(COUNT), n = 1 + random(100);
  if (x.step(i, n) !== (sums[i] += n)) wrong++;
  if (k % 4000 === 0) gc(); else if (k % 500 === 0) gc({ type: 'minor' });
}
for (let i = 0; i < COUNT; i += 2) if (x.step(i, 0) !== 1000000 + sums[i]) wrong += sums[i] ? 1 : 0;
gc(); for (let i = 1; i < COUNT; i += 2) if (x.step(i, 1) !== sums[i] + 1) wrong++;
print('wrong', wrong);

wrong = 0;
for (let i = 0; i < 1000; i++) x.hold(i, { i }, i);
gc();
for (let i = 0; i < 1000; i++) if (x.step(i, 2 * i) !== 2 * i) wrong++;
gc({ type: 'minor' }); gc();
for (let i = 999; i >= 0; i--) if (x.step(i, 7) !== 1000000 + 7 + 4 * i) wrong++;
print('held', wrong);

for (const n of [5, 100, 600]) {
  make(1, 'deep'); let r = x.step(1, n), seen = [];
  while (r < 1000000) { seen.push(r); if (seen.length % 5 === 0) gc(); r = x.step(1, 1); }
  print('deep', n, seen.length, seen.slice(-3), r);
}
for (let i = 0; i < 20; i++) { make(1, 'endless'); const r = outcome(() => x.step(1, 1)); if (i === 0 || r !== 'RangeError: ') print('endless', r); }

make(1, 'trap'); print('trap', x.step(1, 4), x.step(1, 2)); make(1, 'trap'); x.step(1, 4); print('trap', outcome(() => x.step(1, 0)));
make(1, 'thrower'); print('thrower', x.step(1, 4), outcome(() => x.step(1, 0)));
make(1, 'catcher'); print('catcher', x.step(1, 4), x.kill(1, 30), x.step(1, 8));
make(1, 'catcher'); print('catcher', x.step(1, 4), x.step(1, 9));
make(1, 'catcher'); x.step(1, 4); x.kill(1, 30); print('killed', outcome(() => x.kill(1, 31)), outcome(() => x.step(1, 1)));
make(1, 'sum'); print('killed before it ran', outcome(() => x.kill(1, 1)), outcome(() => x.step(1, 1)));
make(1, 'through'); print('through', outcome(() => x.step(1, 1)));
print('outside', outcome(() => x.outside(1)), outcome(() => x.sum(1)));
make(1, 'sum'); print('twice', outcome(() => x.twice(1)), outcome(() => x.step(1, 1)));
for (const n of [1, 10, 60]) { make(1, 'nest'); print('nest', x.step(1, n), (gc(), x.step(1, 100))); }
make(1, 'nest'); x.step(1, 40); print('nest killed', outcome(() => x.kill(1, 1)));
print('pair', x.pair(0), x.pair(1), x.pair(100001));
for (let i = 0; i < 3000; i++) x.pair(3);
// A chain that hangs on its last one, between others that are dropped.
make(0, 'sum'); x.step(0, 5);
for (let i = 1; i <= 200; i++) { make(i, 'nest'); x.step(i, i % 5); x.link(1); make(i, 'nest'); if (i % 50 === 0) gc(); }
gc({ type: 'minor' }); gc(); print('linked', x.step(0, 7));
print('dropped', x.drop(16000)); gc();
print('last', x.step(0, 5), x.step(0, 0));

// A thread that ends while its continuations wait.
for (let i = 0; i < 4; i++) {
  const worker = new Worker(source.replace(/\n$/, '') + `
    for (let i = 0; i < 300; i++) { make(i, ['sum', 'nest', 'deep'][i % 3]); x.step(i, 20); }
    postMessage(x.step(0, 5)); if (${i % 2}) for (;;) x.drop(100); onmessage = () => {};`, { type: 'string' });
  print('worker', worker.getMessage()); worker.terminate();
}
print('end');
