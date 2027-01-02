// Flags: --expose-gc --allow-natives-syntax
// References that a function was given, where a collection comes at the look for the end of the stack: before the function has a frame, in one that is large, on another stack of the engine, in a loop. And references through the deepest recursion.
const u = (n) => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const vec = (l) => [...u(l.length), ...l.flat()], sec = (id, b) => [id, ...u(b.length), ...b], str = (s) => vec([...s].map((c) => c.charCodeAt()));
const I32 = 0x7f, I64 = 0x7e, F64 = 0x7c, A = [0x63, 0], EXT = 0x6f, FN = 6;
const NEW = [0xfb, 0, 0], NUM = [0xfb, 2, 0, 0], NEXT = [0xfb, 2, 0, 1];
const types = [[0x5f, ...vec([[I32, 1], [...A, 1]])], [0x60, 0, 0], [0x60, ...vec([[...A], [I64], [EXT], [I32], [...A]]), ...vec([[I32], [...A], [EXT]])], [0x60, ...vec([[...A], [I32]]), ...vec([A])], [0x60, ...vec([[I32], [I32]]), ...vec([[I32]])], [0x60, ...vec([[I32], [EXT]]), ...vec([[I32], [EXT]])]];
// (a, long, js, n, b) -> (a.num + long + n + b.num, b, js), with so many locals of f64 that nothing but the look at its start makes the frame's size matter.
const three = (locals) => [...(locals ? [1, ...u(locals), F64] : [0]), 0x20, 0, ...NUM, 0x20, 1, 0xa7, 0x6a, 0x20, 3, 0x6a, 0x20, 4, ...NUM, 0x6a, ...(locals ? [0x20, 3, 0xb7, 0x21, ...u(4 + locals), 0x10, 1, 0x20, ...u(4 + locals), 0xaa, 0x6a, 0x20, 0, ...NUM, 0x6a] : [0x10, 1]), 0x20, 4, 0x20, 2, 0x0b];
const push = (n) => [0x41, n, 0xd0, 0, ...NEW];
// Calls it with new objects, a collection asked for just before.
const call = (f, how) => [0, ...push(1), 0x20, 0, 0xac, 0x20, 1, 0x20, 0, ...push(2), 0x10, 0, ...(how === 0 ? [0x10, f] : how === 1 ? [0x41, f - 2, 0x11, 2, 0] : [0xd2, f, 0x14, 2]), 0x21, 1, ...NUM, 0x6a, 0x20, 1, 0x0b];
// A list of n, made from its end on the way back, by a function that calls itself with what it got.
const list = [0, 0x20, 1, 0x45, 4, 0x40, 0x20, 0, 0x0f, 0x0b, 0x20, 1, 0x41, 0xff, 7, 0x71, 0x45, 4, 0x40, 0x10, 0, 0x0b, 0x20, 1, 0x20, 0, ...NEW, 0x20, 1, 0x41, 1, 0x6b, 0x10, 5, 0x0b];
// The sum of a list of n, walked so many times, with a collection asked for in each turn.
const walk = [2, 1, ...A, 2, I32, 0xd0, 0, 0x20, 0, 0x10, 5, 0x21, 2, 3, 0x40, 0x20, 2, 0xd1, 0x45, 4, 0x40, 0x20, 3, 0x20, 2, ...NUM, 0x6a, 0x21, 3, 0x20, 2, ...NEXT, 0x21, 2, 0x20, 3, 0x41, 15, 0x71, 0x45, 4, 0x40, 0x10, 0, 0x0b, 0x0c, 1, 0x0b, 0x0b, 0x20, 3, 0x0b];
const funcs = [[2, three(0)], [2, three(3000)], [2, three(40000)], [3, list], [4, walk], ...[2, 3, 4].flatMap((f) => [0, 1, 2].map((how) => [5, call(f, how)]))];
const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(2, vec([[...str('m'), ...str('soon'), 0, 1], [...str('m'), ...str('now'), 0, 1]])), ...sec(3, vec(funcs.map(([t]) => [t]))), ...sec(4, [1, 0x70, 0, 5]), ...sec(7, vec(funcs.map((f, i) => [...str('f' + i), 0, i + 2]))),
  ...sec(9, [1, 0, 0x41, 0, 0x0b, ...vec([2, 3, 4, 5, 6].map((f) => [f]))]), ...sec(10, vec(funcs.map(([, b]) => [...u(b.length), ...b])))]);
let junk; const x = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { soon() { junk = new Array(100).fill(0).map((_, i) => [i]); %ScheduleGCInStackCheck(); }, now() { gc({ type: 'minor' }); junk = [[1], [2]]; } } }).exports;
const names = ['', '3000 locals', '40000 locals'], js = { a: 1 };
for (let round = 0; round < 3; round++) for (let i = 5; i < 14; i++) { const [n, r] = x['f' + i](1000 + i + round, js); print(names[Math.floor((i - 5) / 3)], ['call', 'call_indirect', 'call_ref'][(i - 5) % 3], n, r === js); }
print('walk', x.f4(1000, 1), x.f4(5000, 1));
// To the end of the stack with a reference, and then as before.
for (let i = 0; i < 4; i++) { try { x.f3(null, 1 << 28); print('no end'); } catch (e) { print(e.name); } print(x.f4(2000 + i, 1)); }
// The same from a place that is deep already.
const deep = (n) => n ? deep(n - 1) + 0 : x.f4(3000, 1) + x.f7(5, js)[0] + x.f10(5, js)[0]; print(deep(10), deep(1000), deep(3000));
