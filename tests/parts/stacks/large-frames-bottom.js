// Flags: --stack-size=65500
// Limit: 120
// With a stack size over what the thread has, frames of many sizes reach the lowest address a stack may have: near 0 on the main thread, and in a Worker. V8 reads slots there with an address up to 4 KB below them (1550).
const val = { small: (i) => `(n + ${i}) | 0`, double: (i) => `n + ${i}.5`, string: (i) => `S[(n + ${i}) & 7]`, object: (i) => `O[(n + ${i}) & 7]` };
const use = { small: (x) => `r = (r + ${x}) | 0;`, double: (x) => `r += ${x};`, string: (x) => `r += ${x}.length;`, object: (x) => `r += ${x}.v;` };
const list = (n, f, by = '') => Array.from({ length: n }, (_, i) => f(i)).join(by), decl = (t, n) => list(n, (i) => `let x${i} = ${val[t](i)};`), uses = (t, n) => list(n, (i) => use[t]('x' + i));
const shapes = {
  locals: (t, n) => `function g(n) { ${decl(t, n)} if (!n) return 0; let r = g(n - 1); ${uses(t, n)} return r | 0; }`,
  parameters: (t, n) => `function g(n, ${list(n, (i) => 'x' + i, ',')}) { if (!n) return 0; let r = g(n - 1, ${list(n, (i) => val[t](i), ',')}); ${uses(t, n)} return r | 0; } g = ((g) => (n) => g(n, ${list(n, (i) => val[t](i), ',')}))(g);`,
  constructed: (t, n) => `function G(n) { ${decl(t, n)} this.v = 1; if (!n) return; let r = new G(n - 1).v; ${uses(t, n)} this.v = r | 0; } function g(n) { return new G(n).v; }`,
  caught: (t, n) => `function g(n) { ${decl(t, n)} if (!n) return 0; let r = 0; try { r = g(n - 1); } finally { r += 1; ${uses(t, n)} } return r | 0; }`,
  inlined: (t, n) => `function h(n, d) { ${decl(t, n)} let r = d ? h2(n, d - 1) : n ? g(n - 1) : 0; ${uses(t, n)} return r | 0; } function h2(n, d) { ${decl(t, n)} let r = h(n, d); ${uses(t, n)} return r | 0; } function g(n) { return h(n, 1); }`,
  callback: (t, n) => `function g(n) { ${decl(t, n)} if (!n) return 0; let r = [n].map((m) => g(m - 1))[0]; ${uses(t, n)} return r | 0; }`,
  spread: (t, n) => `function g(n, ...a) { ${decl(t, n)} if (!n) return a.length; let r = g(n - 1, ...a); ${uses(t, n)} return r | 0; } g = ((g) => (n) => g(n, 1, 2, 3))(g);`,
};
const S = list(8, (i) => 'ab'.repeat(i + 1), ' ').split(' '), O = S.map((s, i) => ({ v: i, s }));
const work = (shapes, val, use, list, decl, uses, S, O) => { const out = [];
  for (const shape of ['locals', 'parameters', 'caught', 'inlined']) for (const n of [1, 7, 33, 150, 611]) {
    const g = new Function('S', 'O', shapes[shape]('small', n) + ' return g;')(S, O), said = new Set(), end = () => { try { g(1 << 28); return 'returned'; } catch (e) { return e.name; } };
    said.add(end()); for (let i = 0; i < 1000 / Math.sqrt(n) | 0; i++) g(8);
    for (let i = 0; i < 4; i++) said.add(end()); out.push(`${shape} ${n} ${[...said].join()}`); }
  return out.join('\n'); };
print(work(shapes, val, use, list, decl, uses, S, O));
const text = (o) => typeof o === 'function' ? String(o) : `{${Object.entries(o).map(([k, f]) => `${k}: ${f}`)}}`;
const w = new Worker(`const val = ${text(val)}, use = ${text(use)}, list = ${list}, decl = ${decl}, uses = ${uses}, shapes = ${text(shapes)}; postMessage((${work})(shapes, val, use, list, decl, uses));`, { type: 'string' });
print(w.getMessage()); w.terminate();
