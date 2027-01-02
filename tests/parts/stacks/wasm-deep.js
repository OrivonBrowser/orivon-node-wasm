// Flags: --expose-gc --allow-natives-syntax --stack-size=900
// Tiers: liftoff wasmturbo wasmtier direct nodirect nodirectturbo
// Limit: 240
// WebAssembly that recurses as deep as it does natively, past what one stack of the engine holds: every type of parameters and results on the way down and up, calls by index and by table, tail calls, JavaScript in between, exceptions caught near the top and at the bottom, traps and collections at the bottom, references alive in every frame, large frames.
import('../wasm/lib.mjs').then(({ mod, make, T, get, set, tee, i32, i64, cst, u, op, call, load, store, SIZE, hex, bitsAt, said }) => {
  const ADD = { i32: [0x6a], i64: [0x7c], f32: [0x92], f64: [0xa0], v128: [0xfd, 0xae, 1] }, ONE = { i32: 3n, i64: (1n << 33n) + 1n, f32: 0x3f800000n, f64: 0x3ff0000000000000n, v128: 0x00000004000000030000000200000001n };
  const one = (t) => cst(t, ONE[t]), mem = [[0, 1]], base = [i32(-1), 0x6a], If = 4, Else = 5, End = 0x0b, V = 0x40;
  const again = (f, times = 2) => { let r; for (let i = 0; i < times; i++) r = f(); return r; };
  // 1. Signatures. f(n, p...) -> r...: each level adds to what it passes and to what it returns; g leaves the results in memory.
  const sigs = [
    [[], ['i32']], [['i32'], ['i32']], [['i64'], ['i64']], [['f32'], ['f32']], [['f64'], ['f64']], [['v128'], ['v128']], [['i32', 'i64', 'f32', 'f64', 'v128'], ['v128', 'f64', 'f32', 'i64', 'i32']],
    [['i64', 'i64', 'i64', 'i64'], ['i64', 'i64', 'i64']], [['f64', 'f32', 'f64', 'f32'], ['f32', 'f64', 'f32']], [['i32', 'i32', 'i32', 'i32', 'i32', 'i32', 'i32', 'i32'], ['i32', 'i32', 'i32', 'i32']], [['v128', 'v128', 'i32'], ['v128', 'i32', 'v128']], [['i32', 'f32'], []], [['i64', 'f64'], ['i32', 'f64', 'i64', 'f32', 'v128', 'i32']] ];
  for (const how of ['direct', 'table', 'large']) for (const [P, R] of sigs) {
    const N = P.length, depth = how === 'large' ? 700 : 3000, L = how === 'large' ? 60 : 0, first = (t) => P.indexOf(t);
    const goOn = how === 'table' ? [i32(1), 0x11, 0, 0] : call(0);
    const keep = Array.from({ length: L }, (_, i) => [get(0), i32(i), 0x6a, set(1 + N + R.length + i)]);
    const total = Array.from({ length: L }, (_, i) => [get(1 + N + R.length + i), 0x6a]);
    const body = [keep, get(0), 0x45, If, V, R.map((t) => first(t) < 0 ? one(t) : get(1 + first(t))), 0x0f, End,
      get(0), base, P.map((t, i) => [get(1 + i), one(t), ADD[t]]), goOn, [...R.keys()].reverse().map((i) => set(1 + N + i)),
      L ? [i32(4096), get(0), i32(4), 0x6c, 0x6a, i32(0), total, store('i32')] : [], R.map((t, i) => [get(1 + N + i), one(t), ADD[t]])];
    let at = 0; const places = R.map((t) => { const here = at; at += 16; return here; });
    const g = [get(0), P.map((t) => one(t)), call(0), [...R.keys()].reverse().map((i) => set(1 + i)), R.map((t, i) => [i32(places[i]), get(1 + i), store(t)])];
    const e = make({ types: [{ p: ['i32', ...P], r: R }, { p: ['i32'], r: [] }], funcs: [{ t: 0, l: [...R, ...Array(L).fill('i32')], b: body }, { t: 1, l: R, b: g, x: 'g' }], tables: [[0x70, 0, 4]], elems: [[0, ...i32(1), End, 1, 0]], mems: mem, exports: [['m', 2, 0]] });
    let r; try { r = again(() => { e.g(depth); return R.map((t, i) => hex(t, bitsAt(e.m, t, places[i]))).join(' '); }, 3); } catch (x) { r = said(x); }
    print(how, P.join() || '-', '->', R.join() || '-', depth, r, L ? new Int32Array(e.m.buffer, 4096, 701).reduce((a, b) => Math.imul(a, 31) + b | 0, 0) : '');
  }
  // 2. JavaScript in between: every 500th level calls out, which calls in again.
  { let calls = 0; const e = make({ types: [{ p: ['i32'], r: ['i32'] }], imports: [['', 'js', 0, [0]]], funcs: [{ t: 0, x: 'f', b: [get(0), 0x45, If, T.i32, i32(7), Else, get(0), i32(500), 0x70, If, T.i32, get(0), base, call(1), Else, get(0), call(0), End, i32(1), 0x6a, End] }] }, { '': { js: (n) => { calls++; return e.f(n - 1); } } });
    print('through JavaScript', again(() => e.f(6000)), calls); }
  // 3. Two instances call each other.
  { const types = [{ p: ['i32'], r: ['i32'] }], one = { types, tables: undefined, imports: [['', 'o', 0, [0]]], funcs: [{ t: 0, x: 'f', b: [get(0), 0x45, If, T.i32, i32(1), Else, get(0), base, call(0), i32(2), 0x6a, End] }] };
    let b; const a = make(one, { '': { o: (n) => b.f(n) } }); b = make(one, { '': { o: a.f } }); print('two instances', again(() => b.f(1500))); }
  // 4. Tail calls below, on and above other calls: the stack does not grow by them.
  { const e = make({ types: [{ p: ['i32', 'i64', 'f64'], r: ['f64'] }], funcs: [
      { t: 0, x: 'f', b: [get(0), 0x45, If, V, get(2), 0x0f, End, get(0), i32(7), 0x71, If, V, get(0), base, get(1), i64(1), 0x7c, get(2), 0x12, 0, End, get(0), base, get(1), get(2), get(1), 0xb9, 0xa0, call(0), cst('f64', ONE.f64), 0xa0] },
      { t: 0, x: 'h', b: [get(0), i32(1), 0x46, If, V, i32(20000), get(1), get(2), call(0), 0x0f, End, get(0), base, get(1), get(2), 0x12, 1] }] });
    print('tail calls', again(() => e.f(20000, 1n, 0.5)), again(() => e.h(300000, 2n, 1.5))); }
  // 5. Exceptions: thrown at the bottom, caught there, 100 levels higher and at the top, with frames before and after.
  { const e = make({ types: [{ p: ['i32', 'i32'], r: ['i32'] }, { p: ['i32', 'i64'], r: [] }, { p: [], r: ['i32', 'i64'] }], tags: [1], funcs: [{ t: 0, x: 'f', l: ['i64'], b: [
      get(0), 0x45, If, V, get(1), i64(1n << 40n), 0x08, 0, End,
      get(1), If, V, get(0), get(1), 0x46, If, T.i32, 2, 2, 0x1f, T.i32, 1, 0, 0, 0, get(0), base, get(1), call(0), End, 0x0f, End, set(2), get(2), 0xa7, 0x6a, i32(1000), 0x6a, Else, get(0), base, get(1), call(0), End, i32(1), 0x6a, 0x0f, End, get(0), base, i32(0), call(0)] }] });
    for (const at of [1, 100, 2500, 5000, 0]) { let r; try { r = again(() => e.f(5000, at), 3); } catch (x) { r = x instanceof WebAssembly.Exception ? 'came out' : said(x); } print('thrown at the bottom, caught at', at, r); } }
  // 6. Traps at the bottom and the end of the stack, again and again, and the call after them.
  { const e = make({ types: [{ p: ['i32'], r: ['i32'] }], mems: mem, funcs: [{ t: 0, x: 'f', b: [get(0), 0x45, If, V, i32(-1), load('i32'), 0x1a, End, get(0), base, call(0), i32(1), 0x6a] }, { t: 0, x: 'ok', b: [get(0), 0x45, If, V, i32(5), 0x0f, End, get(0), base, call(1), i32(1), 0x6a] }] });
    let traps = 0, ends = 0; for (let i = 0; i < 12; i++) { try { e.f(5000); } catch (x) { traps += said(x) === 'RuntimeError: memory access out of bounds'; } try { e.f(1e9); } catch (x) { ends += said(x) === 'RangeError: Maximum call stack size exceeded'; } }
    print('traps', traps, 'ends', ends, e.ok(5000));
    try { e.f(3000); } catch (x) { print('frames of a trap', x.stack.split('\n').length, /wasm-function\[0\]/.test(x.stack)); } }
  // 7. References alive in every frame, and collections at the bottom.
  { const objects = []; let left = 0; const e = make({ types: [{ p: ['i32', 'extern'], r: ['extern'] }, { p: ['i32'], r: ['extern'] }, { p: ['extern', 'extern'], r: [] }], imports: [['', 'made', 0, [1]], ['', 'end', 0, [2]]], funcs: [{ t: 0, x: 'f', l: ['extern', 'extern'], b: [get(0), 0x45, If, V, get(1), i32(0), call(0), call(1), get(1), 0x0f, End, get(0), call(0), set(2), get(0), base, get(2), call(2), set(3), get(1), get(2), call(1), get(3)] }] },
      { '': { made: (n) => { if (n === 0) { gc(); gc({ type: 'minor' }); } return { n }; }, end: (a, b) => { left = Math.imul(left, 31) + a.n * 7 + b.n | 0; } } });
    print('references', e.f(2000, { n: -1 }).n, left); }
  // 8. Large frames: 1,000 locals of 16 bytes that are alive below.
  { const L = 400, e = make({ types: [{ p: ['i32'], r: ['i32'] }], funcs: [{ t: 0, x: 'f', l: Array(L).fill('v128'), b: [Array.from({ length: L }, (_, i) => [get(0), i32(i), 0x6a, 0xfd, 17, set(1 + i)]), get(0), 0x45, If, V, i32(0), 0x0f, End, get(0), base, call(0), Array.from({ length: L }, (_, i) => [get(1 + i), 0xfd, 27, i % 4, 0x6a])] }] });
    print('large frames', again(() => e.f(60))); }
}).catch((e) => print('FAILED', String(e), e.stack));
