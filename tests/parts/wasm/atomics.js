// What atomic instructions compute: each with every pair of edge values, old value and operand, and for cmpxchg each expected value, which counts with all its bits. Aligned addresses, on a memory of one's own and a shared one; constant and local operands; the result used and dropped.
Promise.all([import('./lib.mjs'), import('./mem.mjs')]).then(([L, { memOps }]) => {
  const { i32, get, cst, load, store, EDGE, make, putBits, bitsAt, hash, hex, u } = L; let asked = 0, wrong = 0;
  for (const shared of [false, true]) for (const o of memOps((n) => /atomic/.test(n))) {
    const t = o.result ?? o.values[0], N = o.values.length, E = EDGE[t], at = (k) => [get(k), load(t, 0x1000)], A = [i32(64), at(0), store(t)], after = [i32(32), i32(64), load(t), store(t)], ma = [o.align, ...u(0)], funcs = [], keys = [];
    const add = (key, b) => { keys.push(key); funcs.push({ t: 0, b, x: 'f' + funcs.length }); }, use = (b) => o.result ? [i32(0), b, store(t)] : b;
    add(['p'], [A, use([i32(64), N > 0 ? at(1) : [], N > 1 ? at(2) : [], o.code, ma]), after]);
    if (o.result) add(['drop'], [A, i32(64), N > 0 ? at(1) : [], N > 1 ? at(2) : [], o.code, ma, 0x1a, after]);
    for (let j = 0; N && j < E.length; j++) add(['c', j], [A, use([i32(64), cst(t, E[j]), N > 1 ? at(2) : [], o.code, ma]), after]);
    for (let j = 0; N > 1 && j < E.length; j += 3) add(['d', j], [A, use([i32(64), at(1), cst(t, E[j]), o.code, ma]), after]);
    let e; try { e = make({ types: [{ p: ['i32', 'i32', 'i32'], r: [] }], funcs, mems: [[shared ? 3 : 1, 1, 1]], exports: [['m', 2, 0]] }); } catch (x) { print(`${o.n} ${L.said(x)}`); continue; }
    E.forEach((b, i) => putBits(e.m, t, 0x1000 + 16 * i, b)); const one = (f, i, j, k) => { asked++; putBits(e.m, 'v128', 0, 0n); putBits(e.m, 'v128', 32, 0n); try { e['f' + f](16 * i, 16 * j, 16 * k); } catch (x) { return L.said(x); } return (keys[f][0] === 'drop' ? '' : hex(t, bitsAt(e.m, t, 0)) + '>') + hex(t, bitsAt(e.m, t, 32)); };
    const lines = [], n1 = N ? E.length : 1, n2 = N > 1 ? E.length : 1; for (let i = 0; i < E.length; i++) { const l = []; for (let j = 0; j < n1; j++) for (let k = 0; k < n2; k += 2) { const r = one(0, i, j, k); l.push(r); if (o.result && one(1, i, j, k) !== r.split('>')[1]) { wrong++; print(`WRONG dropped ${o.n} ${i} ${j} ${k}`); } keys.forEach((w, f) => { if ((w[0] === 'c' && w[1] === j) || (w[0] === 'd' && w[1] === k)) { const x = one(f, i, j, k); if (x !== r) { wrong++; print(`WRONG ${o.n} ${w} ${i} ${j} ${k}: ${x}, not ${r}`); } } }); } lines.push(l.join(' ')); }
    print(`${o.n}${shared ? ' shared' : ''} ${lines.map(hash).join(' ')}`); if (globalThis.arguments?.[0] === 'v') lines.forEach((l) => print('   ' + l)); }
  print(`${asked} asked, ${wrong} wrong`); });
