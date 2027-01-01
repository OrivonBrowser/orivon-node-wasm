// Random control flow over a trace of the places that were visited, each the same for the same seed: labelled loops in one another, `switch` dense, sparse, of strings and with hundreds of cases,
// `try`, `catch` and `finally` that `break`, `continue`, `return` or throw out of loops, generators and async functions that stop anywhere, machines of states that jump by number (their blocks
// become graphs that no blocks of WebAssembly say), and values of every kind alive across all of it. What a place decides comes from a small generator of numbers in a local, so each call takes other ways.
// One in 40 has functions of some thousand branches.
export function program(seed) {
  let s = seed >>> 0, h = 0x7f4a7c15;
  const next = () => { h = (h + 0x9e3779b9) >>> 0; let t = Math.imul(h ^ s ^ (h >>> 16), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); s = (s + (t | 1)) >>> 0; return (t ^ (t >>> 16)) >>> 0; };
  const R = (n) => next() % n, P = (p) => R(1000) < p * 1000, one = (...a) => a[R(a.length)];
  const pick = (list) => { let sum = 0; for (const [w] of list) sum += w; let r = R(sum); for (const [w, f] of list) if ((r -= w) < 0) return f(); };
  let ids = 0, places = 1, left = 0, kind = '', loops = [], breaks = [], inTry = 0, inFinally = 0, depth = 0; const functions = [];
  const rnd = (n) => `((s = (Math.imul(s, 1103515245) + 12345) | 0, (s >>> 16) % ${n}))`;
  const visit = () => `t = (Math.imul(t, 31) + ${places++}) | 0;`;
  const cond = () => pick([[5, () => `${rnd(one(2, 3, 4, 7))} === ${R(2)}`], [2, () => `v0 ${one('<', '>', '<=', '>=', '===', '!==')} ${one('v1', '3', '0', '100', '-1')}`], [1, () => `v1 ${one('<', '>=', '==')} v2`], [1, () => `(t & ${one(1, 2, 4, 6)})`],
    [1, () => `(v0 >>> 0) ${one('<', '>')} 2147483648`], [1, () => `!v3`], [1, () => `typeof v4 === '${one('string', 'number', 'object')}'`], [1, () => `(${rnd(2)} && ${rnd(3)} || v0 > 5)`], [1, () => `(${rnd(3)} ? v1 > 2 : v0 < 9)`]]);
  const change = () => one('v0 = (v0 + 1) | 0;', "v0 = typeof v0 === 'string' ? 1 : v0 + v0;", 'v0 = (v0 * 3) & 1023;', "v1 = typeof v1 === 'string' && v1.length > 9 ? 2 : v1 + 1;", 'v1 = v1 * 1.5;', 'v1 = v0;', 'v2 = v2 - 0.25;', 'v2 = v0 >>> 1;', 'v3 = {a: v0, b: v3 && v3.a};', 'v3 = null;', 'v3 = v3 ? v3.b : [v1];', "v4 = '' + (v0 & 15);", 'v4 = v1;', 'v4 = [v0, v4 && 1];',
    'v0 = v0 & 255; v1 = v1 % 1000;', 'v2 = v1 / (v0 & 3);', '[v0, v1] = [v1 | 0, v0];', 'v1 = -v1;', 'v0 = ~v0;', 'v2 = Math.max(v1, v2);');
  const tick = () => `if (++n > lim) ${inFinally ? "throw 'end'" : one('return t', "throw 'end'", 'return [t, v0]')};`;
  const block = (n) => { let r = ''; depth++; for (let i = 0; i < n && left > 0; i++) r += statement() + '\n'; depth--; return r + visit(); };
  const inner = () => block(1 + R(4));
  const jump = () => pick([[3, () => loops.length ? `continue ${one(...loops)};` : visit()], [4, () => breaks.length ? `break ${one(...breaks)};` : visit()], [1, () => `return ${one('t', 'v0', '[t, v1]', 'v3', 't + v2')};`], [inTry ? 3 : 0.5, () => `throw ${one('t', 'v0', "'x' + v0", '{e: v1}')};`]]);
  const loop = (make) => { const l = 'l' + ids++; loops.push(l); breaks.push(l); const r = make(l); loops.pop(); breaks.pop(); return r; };
  const cases = (n) => pick([[4, () => Array.from({ length: n }, (_, i) => i)], [2, () => Array.from({ length: n }, (_, i) => i - 3)], [2, () => Array.from({ length: n }, (_, i) => i * 7 + (i > 3 ? 1000 : 0))], [1, () => Array.from({ length: n }, (_, i) => i % 3 === 2 ? 2147483647 - i : i % 3 ? i : -2147483648 + i)],
    [1, () => Array.from({ length: n }, (_, i) => `'${i % 2 ? 'k' : 'long key '}${i}'`)], [1, () => Array.from({ length: n }, (_, i) => i % 4 === 1 ? i + 0.5 : i)], [1, () => Array.from({ length: n }, (_, i) => i * 3 + 62)]]);
  const wide = () => { const n = one(65, 70, 130, 300), l = 'l' + ids++; return `${l}: switch (${rnd(n + 3)}${one('', ' - 2')}) { ${Array.from({ length: n }, (_, i) => `case ${i}: ${visit()} ${P(0.8) ? `break ${l};` : ''}`).join('\n')} default: ${visit()} }`; };
  const choose = () => { const n = 2 + R(9), l = 'l' + ids++, c = cases(n), d = R(n + 1); breaks.push(l); let r = `${l}: switch (${typeof c[0] === 'string' ? `[${c.join()}, 'none', 3][${rnd(n + 2)}]` : one(`[${c.join()}, -1, 0.5][${rnd(n + 2)}]`, rnd(n + 1), 'v0', 'v1')}) {\n`;
    for (let i = 0; i < n; i++) { if (i === d) r += `default: ${left > 0 ? inner() : ''} ${P(0.5) ? 'break;' : ''}\n`; r += `case ${c[i]}: ${P(0.2) ? '' : left > 0 ? inner() : visit()} ${P(0.6) ? `break${P(0.5) ? ' ' + l : ''};` : ''}\n`; } breaks.pop(); return r + '}'; };
  const machine = () => loop((l) => { const n = 3 + R(12), p = 'p' + ids++; const go = () => P(0.75) ? `${p} = ${R(n)}; continue ${l};` : `${p} = ${rnd(n)}; ${P(0.5) ? `continue ${l};` : ''}`;
    return `let ${p} = ${R(n)}; ${l}: while (true) { ${tick()} switch (${p}) { ${Array.from({ length: n }, (_, i) => `case ${i}: ${visit()} ${P(0.3) && left > 0 ? inner() : change()} ${P(0.7) ? `if (${cond()}) { ${go()} }` : ''} ${P(0.25) ? `break ${l};` : P(0.8) ? go() : ''}`).join('\n')} } ${P(0.5) ? `break ${l};` : `${p} = ${R(n)};`} }`; });
  const attempt = () => { const c = P(0.75), f = !c || P(0.6); inTry++; let r = `try { ${inner()} ${P(0.4) ? jump() : ''} }`; inTry--; if (c) r += ` catch (e) { if (e === 'end') throw e; ${P(0.6) ? "v4 = typeof e === 'object' ? 1 : e;" : ''} ${inner()} ${P(0.2) ? jump() : ''} }`;
    // A `finally` that jumps may drop the exception that ends a program out of its bound, so what it goes on with is bounded again.
    if (f) { inFinally++; r += ` finally { ${inner()} ${P(0.25) ? `if (n <= lim) { ${jump()} }` : ''} }`; inFinally--; } return r; };
  const statement = () => { left--; if (depth > 9) return visit(); return pick([
    [6, visit], [6, change], [5, () => `if (${cond()}) { ${inner()} }${P(0.5) ? ` else { ${inner()} }` : ''}`], [2, () => `if (${cond()}) ${jump()}`],
    [2, () => loop((l) => { const i = 'i' + ids++; return `${l}: for (let ${i} = ${one(0, 0, 3, -2)}; ${i} < ${one(1, 2, 5, 9)}; ${i}${one('++', '++', ' += 2')}) { ${tick()} ${inner()} ${P(0.2) ? `v3 = () => ${i};  v2 = v3();` : ''} }`; })],
    [2, () => loop((l) => `${l}: while (${cond()}) { ${tick()} ${inner()} }`)], [1.5, () => loop((l) => `${l}: do { ${tick()} ${inner()} } while (${cond()});`)],
    [0.7, () => loop((l) => { const i = 'i' + ids++; return `${l}: for (const ${i} of [1, v0, 'a', 2.5]) { ${tick()} v4 = ${i}; ${inner()} }`; })], [0.4, () => loop((l) => { const i = 'i' + ids++; return `${l}: for (const ${i} in {a: 1, b: 2, 3: 4}) { ${tick()} v4 = ${i}; ${inner()} }`; })],
    [2.5, choose], [0.4, wide], [2.5, attempt], [1.2, machine], [1, () => { const l = 'b' + ids++; breaks.push(l); const r = `${l}: { ${inner()} ${P(0.5) ? `if (${cond()}) break ${l};` : ''} ${inner()} }`; breaks.pop(); return r; }],
    [functions.length ? 1.2 : 0, () => { const [f, k] = one(...functions); return `if (n < lim) { n += 20; v4 = ${k === '' ? `${f}(s, 12, v0, v1)` : `drive(${f}(s, 12, v0, v1), t)`}; ${visit()} }`; }],
    [kind === '*' ? 5 : 0, () => one(`v4 = yield t;`, 'yield v0;', `if (${cond()}) v4 = yield [t, v1];`, 'yield* [v0, 1];')], [kind === 'async ' ? 4 : 0, () => one('v4 = await t;', 'await null;', `v4 = await (${rnd(3)} ? v0 : Promise.reject(v1));`)]]); };
  const make = (size) => { const f = 'f' + ids++; kind = pick([[6, () => ''], [2, () => '*'], [0.7, () => 'async ']]); left = size; loops = []; breaks = []; depth = 0; const k = kind;
    const body = Array.from({ length: 200 }, () => left > 0 ? statement() : '').join('\n');
    const text = `${k === 'async ' ? 'async ' : ''}function${k === '*' ? '*' : ''} ${f}(s, lim, a, b) { let t = 1, n = 0, v0 = a, v1 = b, v2 = 0.5, v3 = null, v4 = 'z';\n${body}\nreturn [t, n, v0, v1, v2, typeof v3, v4]; }\n`; if (k !== 'async ') functions.push([f, k]); return [f, k, text]; };
  const big = seed % 40 === 7;
  let text = `const drive = (g, r) => { const l = []; try { for (let i = 0; i < 9; i++) { const x = i === 5 && (r & 1) ? g.return(i) : i === 6 && (r & 2) ? g.throw(i) : g.next(i); l.push(x.value, x.done); if (x.done) break; } } catch (e) { l.push('thrown', e); } return l; };\n`;
  const made = Array.from({ length: big ? 1 : 1 + R(3) }, () => make(big ? 400 + R(1800) : 4 + R(P(0.2) ? 160 : 45)));
  for (const [f, k, code] of made) { text += code; const call = (args) => k === '' ? `out(${f}(${args}))` : k === '*' ? `out(drive(${f}(${args}), i))` : `{ const j = i; ${f}(${args}).then((v) => out([j, v]), (e) => out([j, 'no', e])); }`;
    text += `for (let i = 0; i < ${big ? 60 : 150}; i++) { try { ${call('i * 7919, 40, i, i & 3')} } catch (e) { out(['threw', e]); } }\n`;
    text += `for (let i = 0; i < 12; i++) { try { ${call(`i * 104729, ${big ? 400 : 3000}, ${one("i / 2, 'q'", '2147483640 + i, -0', "'' + i, undefined", 'i, 1e300', '-i, 5n > 4')}`)} } catch (e) { out(['threw', e]); } }\n`; }
  return text; }
