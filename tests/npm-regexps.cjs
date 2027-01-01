// node24 --expose-internals npm-regexps.cjs <unpacked packages> <out folder>: for each package, a d8 program that runs every regular expression written in its sources over its own texts and prints
// one line a regexp: its number, how many matches and a hash of every match, index and group. The same file on the native d8 and on ours must print the same.
const fs = require('fs'), path = require('path');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const [from, to] = process.argv.slice(2);
const walk = (d, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; };
for (const pkg of fs.readdirSync(from).sort()) {
  const found = new Map(), texts = [], files = walk(path.join(from, pkg));
  const add = (src, flags) => { try { new RegExp(src, flags); } catch { return; } found.set(`/${src}/${flags}`, [src, flags]); };
  for (const f of files.filter((f) => /\.(c|m)?js$/.test(f) && !/\.min\.js$/.test(f) && fs.statSync(f).size < 400000)) {
    let ast; const code = fs.readFileSync(f, 'utf8');
    for (const sourceType of ['module', 'script']) { try { ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType, allowHashBang: true, allowReturnOutsideFunction: true }); break; } catch {} }
    const visit = (n) => { if (!n || typeof n.type !== 'string') return;
      if (n.regex) add(n.regex.pattern, n.regex.flags);
      else if ((n.type === 'NewExpression' || n.type === 'CallExpression') && n.callee.name === 'RegExp' && typeof n.arguments[0]?.value === 'string') add(n.arguments[0].value, typeof n.arguments[1]?.value === 'string' ? n.arguments[1].value : '');
      for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === 'object') visit(v); } };
    visit(ast);
  }
  const readable = files.filter((f) => /\.(c|m)?js$|\.(md|json|css|less|html|ts|txt)$/.test(f));
  for (let i = 0; i < readable.length && texts.length < 700; i += Math.max(1, readable.length >> 6)) {
    const t = fs.readFileSync(readable[i], 'utf8').slice(0, 60000); const lines = t.split('\n').filter((l) => l.length < 300);
    for (let k = 0; k < lines.length && texts.length < 700; k += Math.max(1, lines.length >> 4)) texts.push(lines[k]);
    if (texts.length % 5 === 0 || i < 3) texts.push(t.slice(0, 1500));
  }
  const all = [...found.values()];
  for (let part = 0; part * 150 < all.length; part++) fs.writeFileSync(path.join(to, `${pkg}-${part}.js`), `const R = ${JSON.stringify(all.slice(part * 150, part * 150 + 150))}, T = ${JSON.stringify(texts)};
const two = T.map((t, i) => i % 4 === 3 ? ('\\u4e2d' + t).slice(1) : t);
for (let n = 0; n < R.length; n++) {
  let h = 0, count = 0; const add = (s) => { s = String(s); h = (Math.imul(h, 31) + s.length) | 0; for (let i = 0; i < s.length && i < 64; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; };
  const [src, flags] = R[n]; const r = new RegExp(src, flags.includes('g') || flags.includes('y') ? flags : flags + 'g'); const step = Math.max(1, two.length / 90 | 0);
  for (let i = n % step; i < two.length; i += step) { const t = two[i]; r.lastIndex = 0; let m, k = 0; while (k++ < 40 && (m = r.exec(t))) { count++; add(m.index); for (const g of m) add(g); if (m.groups) add(JSON.stringify(m.groups)); if (m[0] === '') r.lastIndex++; } }
  print(n, count, h);
}
`);
  console.log(pkg, all.length, texts.length);
}
