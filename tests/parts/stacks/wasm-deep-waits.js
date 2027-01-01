// Flags: --expose-gc --allow-natives-syntax --wasm-wasmfx --stack-size=900
// Tiers: wasmturbo wasmtier direct nodirect
// Limit: 240
// Calls that wait for a promise, and continuations, thousands of frames deep, where the call has gone on, on other stacks of the engine: they end in another order, throw, are thrown across, are never settled and collected, overflow, and the stacks are used again.
import('../wasm/lib.mjs').then(async ({ make, T, get, set, i32, u, call, said }) => {
  const base = [i32(-1), 0x6a], If = 4, Else = 5, End = 0x0b, V = 0x40, hashOf = (l) => l.reduce((a, b) => Math.imul(a, 31) + b | 0, 0);
  // f(n, k): waits at the bottom with k, and at each 600th frame on the way back.
  { const waiting = []; let seen = 0;
    const wait = new WebAssembly.Suspending((n, k) => { seen++; if (k < 0) return new Promise(() => {}); return new Promise((resolve, reject) => waiting.push(() => k === 5 ? reject(new Error('refused ' + n)) : resolve(n + k))); });
    const e = make({ types: [{ p: ['i32', 'i32'], r: ['i32'] }], imports: [['', 'wait', 0, [0]]], funcs: [{ t: 0, x: 'f', b: [get(0), 0x45, If, T.i32, get(0), get(1), call(0), Else, get(0), base, get(1), call(1), i32(1), 0x6a, get(0), i32(600), 0x70, 0x45, If, T.i32, get(0), get(1), call(0), Else, i32(3), End, 0x6a, End] }] }, { '': { wait } });
    const f = WebAssembly.promising(e.f), turn = () => new Promise((r) => setTimeout(r, 0));
    for (const [many, deep] of [[1, 3000], [12, 2500], [30, 1500]]) { const out = []; for (let k = 0; k < many; k++) f(deep, k).then((v) => { out[k] = v; }, (x) => { out[k] = -x.message.length; });
      while (true) { await turn(); if (!waiting.length) break; const list = waiting.splice(0); for (let i = list.length; i--;) list[i * 7 % list.length === i ? i : i](); if (seen % 3 === 0) gc({ type: 'minor' }); }
      print('waiting', many, deep, out.length, hashOf(out), out[0], out[5]); }
    // Never settled: dropped with all they had gone on, on, again and again.
    for (let round = 0; round < 6; round++) { for (let k = 0; k < 8; k++) f(2500, -1); await turn(); gc(); await turn(); }
    print('dropped', seen); const last = f(2800, 1); while (true) { await turn(); if (!waiting.length) break; for (const r of waiting.splice(0)) r(); } print('after them', await last);
    let ends = 0; for (let i = 0; i < 8; i++) await f(1e8, 1).catch((x) => { ends += x instanceof RangeError; }); print('ends of the stack', ends); }
  // Continuations: gen(n, x) recurses, yields at the bottom and each 700th frame.
  { const C = ['refnull', 1], cont = [0x63, 1], types = [{ p: ['i32'], r: ['i32'] }, [0x5d, 0], { p: [], r: ['i32', C] }, { p: ['i32', 'i32'], r: ['i32'] }, { p: ['i32'], r: [] }, { p: [], r: [] }];
    const step = (...how) => [2, ...u(2), get(1), get(0), 0x25, 0, how, 0xe3, 1, 1, 0, 0, 0, get(0), 0xd0, 1, 0x26, 0, i32(1 << 24), 0x6a, 0x0f, End, set(2), set(1), get(0), get(2), 0x26, 0, get(1)];
    let js = 0; const e = make({ types, tags: [0, 4], imports: [['', 'js', 0, [0]]], tables: [[...cont, 0, 64]], elems: [[3, 0, ...u(2), 1, 2]], funcs: [
      { t: 0, x: 'gen', b: [get(0), 0x45, If, T.i32, i32(1), 0xe2, 0, Else, get(0), base, call(1), i32(1), 0x6a, get(0), i32(700), 0x70, 0x45, If, T.i32, get(0), 0xe2, 0, Else, i32(2), End, 0x6a, End] },
      { t: 0, x: 'thrower', b: [get(0), 0x45, If, V, i32(77), 0xe2, 0, 0x08, 1, End, get(0), base, call(2), i32(1), 0x6a] },
      { t: 0, x: 'mixed', b: [get(0), 0x45, If, V, i32(9), 0x0f, End, get(0), i32(400), 0x70, 0x45, If, T.i32, get(0), call(0), Else, get(0), base, call(3), End, i32(1), 0x6a] },
      { t: 3, x: 'start', b: [get(0), get(1), If, cont, 0xd2, 1, 0xe0, 1, Else, 0xd2, 2, 0xe0, 1, End, 0x26, 0, i32(0)] },
      { t: 3, x: 'step', l: [C], b: [step()] },
      { t: 3, x: 'deepstep', b: [get(0), i32(16), 0x70, get(0), 0x46, If, T.i32, get(0), get(1), call(5), Else, get(0), i32(16), 0x6b, get(1), call(6), i32(1), 0x6a, End] },
      { t: 0, x: 'run', b: [2, V, get(0), 0xd2, 3, 0xe0, 1, 0xe3, 1, 0, 0x0f, End, i32(0)] },
      { t: 0, x: 'throws', b: [get(0), 0xd2, 2, 0xe0, 1, 0xe3, 1, 0] } ] }, { '': { js: (n) => { js++; return e.mixed(n - 1); } } });
    for (let round = 0; round < 3; round++) { const out = []; for (let i = 0; i < 6; i++) e.start(i, 1);
      for (let i = 0; i < 6; i++) out.push(e.step(i, 1400 + i * 300)); let left = 6, at = 0; const done = [];
      while (left) { const i = at++ * 5 % 6; if (done[i]) continue; const r = e.deepstep(i + 16 * (at % 5) * 100, at); out.push(r); if (r >= 1 << 24) { done[i] = true; left--; } if (at % 7 === 0) gc({ type: 'minor' }); }
      print('continuations', out.length, hashOf(out)); }
    // Thrown at the bottom of one, caught above it: by JavaScript, and again and again.
    let caught = 0; for (let round = 0; round < 40; round++) { e.start(0, 0); if (e.step(0, 2000) !== 77) print('not 77'); try { e.step(0, 5); } catch (x) { caught += x instanceof WebAssembly.Exception; } } print('thrown across', caught);
    for (let i = 0; i < 40; i++) { try { e.throws(1e8); } catch (x) { caught += x instanceof RangeError; } } print('overflowed', caught);
    print('through JavaScript', e.run(3000), js, e.run(2999), js);
    // Dropped while they wait below.
    for (let round = 0; round < 6; round++) { for (let i = 0; i < 8; i++) { e.start(i, 1); e.step(i, 2100); } gc(); await 0; }
    e.start(1, 1); let r = e.step(1, 2100); const l = [r]; while (r < 1 << 24) l.push(r = e.step(1, 4)); print('after them', l.join()); }
}).catch((e) => print('FAILED', String(e), e.stack));
