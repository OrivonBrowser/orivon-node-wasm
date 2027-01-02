// Limit: 120
// Tiers: liftoff,default,direct
// 150 times to the end of the stack in WebAssembly whose frames are large with the engine and small in memory (made by large-frames-again.js, whose shapes these are): each takes hundreds of the engine's stacks.
// Where those are ended and made anew each time, the program stops for ever after some 31,000 in all (1596, vjoin-1).
const u = (n) => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const s = (n) => { const r = []; n = BigInt(n); for (;;) { const b = Number(n & 127n); n >>= 7n; if (n === 0n && !(b & 64) || n === -1n && b & 64) return r.push(b), r; r.push(b | 128); } };
const f64 = (x) => [0x44, ...new Uint8Array(new Float64Array([x]).buffer)], get = (i) => [0x20, ...u(i)], set = (i) => [0x21, ...u(i)], i32 = (n) => [0x41, ...s(n)], splat = [0xfd, 0x11];
const vec = (a) => [...u(a.length), ...a.flat()], sec = (id, b) => [id, ...u(b.length), ...b], push = (to, from) => { for (const b of from) to.push(b); };
// The type, a value that depends on the first parameter, how two are joined, what makes an i32 of one.
const T = { i32: [0x7f, (i) => [...get(0), ...i32(i * 7 + 3), 0x6a], [0x73], []], i64: [0x7e, (i) => [...get(0), 0xac, 0x42, ...s(i * 7 + 3), 0x7c], [0x85], [0xa7]],
  f64: [0x7c, (i) => [...get(0), 0xb7, ...f64(i + 0.5), 0xa0], [0xa0], [0xfc, 2]], s128: [0x7b, (i) => [...get(0), ...splat, ...i32(i), ...splat, 0xfd, 0xae, 1], [0xfd, 0x51], [0xfd, 0x1b, 0]] };
const REC = [...get(0), 0x04, 0x7f, ...get(0), ...i32(1), 0x6b, 0x10, 0, 0x05, ...i32(0), 0x0b];
const sum = (t, n, at) => { const c = []; for (let i = 0; i < n; i++) { push(c, (at ?? T[t][1])(i)); if (i) push(c, T[t][2]); } push(c, T[t][3]); return c; };
const shapes = {
  locals(t, n) { const c = []; for (let i = 0; i < n; i++) { push(c, T[t][1](i)); push(c, set(i + 1)); } push(c, REC); push(c, sum(t, n, (i) => get(i + 1))); c.push(0x6a); return { locals: [[n, T[t][0]]], c }; },
  // The same values after the call as before it, in no local.
  again(t, n) { return { c: [...sum(t, n), ...REC, 0x6a, ...sum(t, n, (i) => T[t][1](n - 1 - i)), 0x6a] }; },
  // Each variable at its address in memory, as unoptimised code has it.
  memory(t, n) { const c = [...get(0), ...i32(7), 0x71, ...set(1)], at = (i) => [...get(1), ...i32(1024 + i * 4), 0x6a];
    for (let i = 0; i < n; i++) push(c, [...at(i), ...get(0), 0x36, 2, 0]); push(c, REC); for (let i = 0; i < n; i++) push(c, [...at(i), 0x28, 2, 0, 0x6a]); return { locals: [[1, 0x7f]], c }; },
  // Read before the call, twice, with nothing written between.
  loads(t, n) { const at = (i) => [...get(0), ...i32(255), 0x71, 0x28, 2, ...u(64 + i * 4)]; return { c: [...sum('i32', n, at), ...sum('i32', n, (i) => at(n - 1 - i)), 0x6a, ...REC, 0x6a] }; },
  calls(t, n) { const c = [...sum(t, n), ...REC, 0x6a]; for (let k = 0; k < 4; k++) push(c, [...get(0), 0x10, 1, 0x6a, ...sum(t, n, (i) => T[t][1]((i * (2 * k + 3)) % n)), 0x6a]); return { c }; },
  operands(t, n) { const c = []; for (let i = 0; i < n; i++) push(c, T[t][1](i)); push(c, REC); push(c, set(1)); for (let i = 1; i < n; i++) push(c, T[t][2]); push(c, [...T[t][3], ...get(1), 0x6a]); return { locals: [[1, 0x7f]], c }; },
  parameters(t, n) { const c = [...get(0), 0x04, 0x7f, ...get(0), ...i32(1), 0x6b]; for (let i = 0; i < n; i++) push(c, T[t][1](i)); push(c, [0x10, 0, 0x05, ...i32(0), 0x0b, ...sum(t, n, (i) => get(i + 1)), 0x6a]); return { more: Array(n).fill(T[t][0]), c }; },
  // So many blocks that it goes to the engine in parts.
  blocks(t, n) { const c = []; for (let i = 0; i < n * 4; i++) push(c, [...get(0), ...i32(i), 0x71, 0x04, 0x40, ...get(i % 8 + 1), ...i32(i), 0x73, ...set(i % 8 + 1), 0x0b]);
    push(c, REC); for (let i = 0; i < 8; i++) push(c, [...get(i + 1), 0x6a]); return { locals: [[8, 0x7f]], c }; },
  // A large function in the way that is seldom taken: the engine may put it into the caller.
  inlined(t, n) { return { c: [...REC, ...get(0), ...i32(1023), 0x71, 0x45, 0x04, 0x7f, ...get(0), 0x10, 1, 0x05, ...get(0), 0x0b, 0x6a], leaf: [...sum(t, n), ...get(0), 0x10, 2, 0x6a, ...sum(t, n, (i) => T[t][1](n - 1 - i)), 0x6a] }; },
};
function make(shape, t, n) {
  const { more = [], locals = [], c, leaf = get(0) } = shapes[shape](t, n), type = (p) => [0x60, ...u(p.length), ...p, 1, 0x7f], body = (l, c) => { const b = [...vec(l.map(([k, v]) => [...u(k), v]))]; push(b, c); b.push(0x0b); return [...u(b.length), ...b]; };
  const g = [...get(0), ...more.flatMap(() => [...T[t][3].length ? { i64: [0x42, 1], f64: f64(1), s128: [...i32(1), ...splat] }[t] : i32(1)]), 0x10, 0];
  return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([type([0x7f, ...more]), type([0x7f])])), ...sec(3, [4, 0, 1, 1, 1]), ...sec(5, [1, 0, 1]), ...sec(7, vec([[1, 102, 0, 3]])),
    ...sec(10, vec([body(locals, c), body([], leaf), body([], get(0)), body([], g)]))]))).exports.f;
}
function all(names, sizes) {
  for (const shape of names) for (const t of shape === 'memory' || shape === 'loads' || shape === 'blocks' ? ['i32'] : ['i32', 'i64', 'f64', 's128']) for (const n of sizes) {
    const f = make(shape, t, n), said = new Set(), end = () => { try { f(1 << 28); return 'returned'; } catch (e) { return e.name; } };
    said.add(end()); for (let i = 0; i < 3000 / Math.sqrt(n) | 0; i++) f(8); // The tiers above, V8's and the engine's.
    for (let i = 0; i < 12; i++) said.add(end()); print(shape, t, n, [...said].join()); }
}
{ const f = make('loads', 'i32', 400), said = {}; for (let i = 1; i <= 150; i++) { let r = 'returned'; try { f(1 << 28); } catch (e) { r = e.name; } said[r] = (said[r] ?? 0) + 1; if (i % 50 === 0) print(i, JSON.stringify(said)); } }
