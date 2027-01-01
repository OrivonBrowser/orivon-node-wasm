// Liftoff asks for room once: functions of few bytes with thousands of locals or parameters, called to the end of the stack.
const leb = (n) => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const vec = (l) => [...leb(l.length), ...l.flat()], sec = (id, b) => [id, ...leb(b.length), ...b];
const make = (type, locals, params) => {
  const P = Array(params).fill(type), body = [1, ...leb(locals), type, 0x20, 0, 0x45, 0x04, 0x40, 0x41, 0, 0x0f, 0x0b, 0x20, 0, 0x41, 1, 0x6b];
  for (let i = 0; i < params; i++) body.push(0x20, ...leb(i + 1)); body.push(0x10, 0, 0x41, 1, 0x6a, 0x0b);
  return Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([[0x60, ...vec([0x7f, ...P].map((x) => [x])), 1, 0x7f]])), ...sec(3, [1, 0]), ...sec(7, vec([[1, 102, 0, 0]])), ...sec(10, vec([[...leb(body.length), ...body]]))]);
};
for (const [t, name] of [[0x7f, 'i32'], [0x7e, 'i64'], [0x7c, 'f64'], [0x7b, 'v128']]) for (const [l, p] of [[1, 0], [100, 0], [5000, 0], [20000, 0], [10, 300], [10, 900]]) {
  if (t === 0x7b && p) continue;
  const { f } = new WebAssembly.Instance(new WebAssembly.Module(make(t, l, p))).exports, rest = Array(p).fill(t === 0x7e ? 1n : 1); let ends = '';
  for (let i = 0; i < 3; i++) try { f(1e7, ...rest); ends += 'no end '; } catch (e) { ends += e.name + ' '; }
  print(name, l, p, ends, f(0, ...rest));
}
