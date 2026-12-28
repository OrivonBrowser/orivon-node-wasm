// Flags: --expose-gc
// WebAssembly that waits for a promise: thousands of calls at once, in any order, with collections while they wait; nested ones; throws, traps and overflows through them.
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = items => [...leb(items.length), ...items.flat()];
const str = s => vec([...s].map(c => [c.charCodeAt(0)]));
const section = (id, body) => [id, ...leb(body.length), ...body];
const I32 = 0x7f, I64 = 0x7e, F64 = 0x7c, REF = 0x6f;
const get = i => [0x20, i], call = i => [0x10, i], END = 0x0b;
const types = [
  [0x60, ...vec([[I32]]), ...vec([[I32]])],                                // 0: i32 -> i32
  [0x60, ...vec([[I32], [I64], [F64], [REF]]), ...vec([[REF]])],           // 1: i32 i64 f64 externref -> externref
  [0x60, ...vec([[F64], [REF]]), ...vec([[REF]])],                         // 2
];
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), END]; return [...leb(b.length), ...b]; };
const program = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec(types)),
  ...section(2, vec([[...str('m'), ...str('wait'), 0, 0], [...str('m'), ...str('mix'), 0, 2], [...str('m'), ...str('plain'), 0, 0]])),
  ...section(3, vec([[0], [1], [0], [0], [0], [0]])),
  ...section(7, vec([[...str('sum'), 0, 3], [...str('keep'), 0, 4], [...str('deep'), 0, 5], [...str('trap'), 0, 6], [...str('caught'), 0, 7], [...str('through'), 0, 8]])),
  ...section(10, vec([
    // sum(n): adds wait(n), wait(n - 1), ... wait(1)
    f([[1, I32]], [0x03, 0x40], get(1), get(0), call(0), 0x6a, 0x21, 1, get(0), 0x41, 1, 0x6b, 0x22, 0, [0x0d, 0], 0x0b, get(1)),
    // keep(a, b, c, r): what it was given is there after the wait: mix(a + b + c + wait(a), r)
    f([[1, I32]], get(0), call(0), 0x21, 4, get(0), 0xb7, get(1), 0xb9, 0xa0, get(2), 0xa0, get(4), 0xb7, 0xa0, get(3), call(1)),
    // deep(n): recurses n times, waits at the bottom and comes back
    f([], get(0), 0x45, [0x04, I32], 0x41, 5, call(0), 0x05, get(0), 0x41, 1, 0x6b, call(5), 0x41, 1, 0x6a, 0x0b),
    // trap(n): waits, then divides by what came
    f([], 0x41, 7, get(0), call(0), 0x6d),
    // caught(n): what the wait throws becomes -1
    f([], [0x06, I32], get(0), call(0), 0x19, 0x41, 0x7f, 0x0b),
    // through(n): JavaScript stands between here and the wait
    f([], get(0), call(2)),
  ])),
]));

const waiting = [];
let nested = 0, made, promised = {};
const instance = new WebAssembly.Instance(program, { m: {
  wait: new WebAssembly.Suspending(n => n < 0 ? Promise.reject(new Error('refused ' + n)) : n > 1e6 ? n - 1e6 : new Promise(go => waiting.push([go, n]))),
  mix: (x, r) => ({ x, r }),
  plain: n => { nested++; return n > 0 ? (promised.through(n - 1).catch(e => print('inner', e.name)), n) : made.sum(1); },
} });
made = instance.exports;
for (const name of Object.keys(made)) promised[name] = WebAssembly.promising(made[name]);
let seed = 1;
const random = n => (seed = Math.imul(seed, 48271) >>> 0) % n;
const settle = async (collect) => {
  let steps = 0;
  while (waiting.length) {
    const i = random(waiting.length), [go, n] = waiting[i];
    waiting[i] = waiting[waiting.length - 1]; waiting.pop(); go(n * 2);
    if (++steps % 64 === 0) await 0;
    if (collect && steps % collect === 0) gc(steps % (4 * collect) === 0 ? undefined : { type: 'minor' });
    if (!waiting.length) for (let k = 0; k < 9; k++) await 0;
  }
};
const outcome = p => p.then(v => 'value ' + v, e => e.name + ': ' + (e instanceof RangeError ? '' : e.message));

(async () => {
  let p = promised.sum(3); print(waiting.length, p instanceof Promise);
  await settle(); print('sum', await p);
  print('no wait', await promised.trap(1000001));

  const many = [];
  for (let i = 0; i < 4000; i++) many.push(promised.keep(i, BigInt(i) * 3n, i / 4, { i }));
  print('waiting', waiting.length);
  gc(); await settle(500);
  let wrong = 0;
  (await Promise.all(many)).forEach(({ x, r }, i) => { if (x !== i + 3 * i + i / 4 + 2 * i || r.i !== i) wrong++; });
  print('wrong', wrong);

  let total = 0;
  for (let round = 0; round < 40; round++) { const q = []; for (let i = 1; i <= 25; i++) q.push(promised.sum(i)); await settle(round % 8 ? 0 : 50); for (const v of await Promise.all(q)) total += v; }
  print('total', total);

  p = [promised.deep(200), promised.deep(500), promised.deep(1e7)];
  await settle(1); for (const q of p) print('deep', await outcome(q));
  for (let i = 0; i < 20; i++) if ((await outcome(promised.deep(1e7))) !== 'RangeError: ') print('no RangeError');

  p = promised.trap(3); await settle(); print('trap', await outcome(p));
  p = promised.trap(0); await settle(); print('trap', await outcome(p));
  print('refused', await outcome(promised.sum(-5)));
  print('caught', await outcome(promised.caught(-6)));
  p = promised.caught(6); await settle(); print('caught', await outcome(p));

  print('through', await outcome(promised.through(30)), nested);
  print('without', (() => { try { return made.sum(1); } catch (e) { return e.name; } })());
  gc(); print('end');
})().catch(e => print('FAILED', e, e.stack));
