// node24 reduce.mjs <program.js> <out.js> <command A> <command B>: cuts a program for as long as programs.js still prints another hash with A than with B.
// A command is what runs d8 with its flags, up to the file; many cuts are tried in one start of each, so a round costs seconds.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const [, , from, to, A, B] = process.argv; const here = import.meta.dirname;
const acorn = createRequire(import.meta.url)(path.join(process.env.SRC, 'deps/acorn/acorn/dist/acorn.js'));
const tmp = `${to}.${process.pid}.json`, START = Date.now(), MINUTES = Number(process.env.MINUTES || 10);
const results = (command, count) => new Promise((done) => { // seed -> hash; a program that ends the process has the hash CRASH, and those after it none
  const p = spawn('/bin/bash', ['-c', `exec timeout -k 5 ${process.env.LIMIT || 120} ${command} ${here}/programs.js -- ${tmp} ${here}/wasm-asm.js`], { stdio: ['ignore', 'pipe', 'ignore'] }); let text = ''; p.stdout.on('data', (d) => text += d);
  p.on('close', () => { const map = new Map(); let whole = false; for (const l of text.split('\n')) { const m = /^(\d+) (\S+) \d+$/.exec(l); if (m) map.set(+m[1], m[2]); else if (l === 'END') whole = true; } if (!whole && map.size < count) map.set(map.size, 'CRASH'); done(map); }); });
// %Name(...) is no JavaScript, so it is another name while the text is cut.
const natives = (t) => t.replace(/\$native_(\w+)/g, '%$1');
const parses = (t) => { try { new Function(t); return true; } catch { return false; } };
// Which of the texts still differ.
async function differ(texts) {
  const good = []; let left = texts.map((t, i) => [i, t]).filter(([, t]) => parses(t));
  while (left.length) { fs.writeFileSync(tmp, JSON.stringify(left.map(([, t], i) => [i, natives(t)]))); const [a, b] = await Promise.all([results(A, left.length), results(B, left.length)]); const both = Math.min(a.size, b.size); if (!both) break;
    for (let i = 0; i < both; i++) { const x = a.get(i), y = b.get(i); if (x !== y && x !== 'STACK' && y !== 'STACK') good.push(left[i][0]); } left = left.slice(both); }
  return new Set(good); }
function cuts(text) { // [start, end, text in its place]
  const list = [], add = (n, t = '') => { if (n.end - n.start > t.length) list.push([n.start, n.end, t]); }, cutOf = (n) => text.slice(n.start, n.end);
  const ast = acorn.parse(text, { ecmaVersion: 'latest', allowReturnOutsideFunction: true });
  const walk = (n, parent, key) => { if (!n || typeof n.type !== 'string') return; const statement = /Statement$|Declaration$/.test(n.type);
    if (statement && key !== 'init' && key !== 'left') { add(n, Array.isArray(parent?.[key]) ? '' : ';'); for (const k of ['body', 'consequent', 'alternate', 'block', 'finalizer']) if (n[k]?.type === 'BlockStatement' && !/Function/.test(n.type)) { add(n, cutOf(n[k])); add(n, cutOf(n[k]).slice(1, -1)); } if (n.type === 'IfStatement' && n.alternate) add({ start: n.consequent.end, end: n.alternate.end }); if (n.type === 'TryStatement' && n.handler && n.finalizer) { add({ start: n.handler.end, end: n.finalizer.end }); add(n.handler); }
      if (n.type === 'ExpressionStatement') for (const k of ['right', 'argument']) if (n.expression[k]) add(n, cutOf(n.expression[k]) + ';'); }
    else if (/Expression$|Literal$|Identifier$|Class/.test(n.type) && !(key === 'left' && /Assign|For/.test(parent.type)) && !['id', 'label', 'property', 'params', 'param', 'key'].includes(key)) { if (cutOf(n) !== '0' && cutOf(n) !== '1') { add(n, '0'); add(n, '1'); if (n.type !== 'Literal') add(n, '{}' === cutOf(n) ? '0' : '({})'); }
      for (const k of ['left', 'right', 'test', 'consequent', 'alternate', 'argument', 'object', 'callee']) if (n[k]) add(n, cutOf(n[k])); for (const k of ['arguments', 'elements', 'expressions']) for (const e of n[k] || []) if (e && e.type !== 'SpreadElement') add(n, cutOf(e)); }
    for (const k of ['arguments', 'elements', 'params', 'properties', 'declarations']) if (Array.isArray(n[k])) n[k].forEach((e, i) => { const l = n[k]; if (!e) return; if (l.length === 1) { add(e); return; } i ? add({ start: (l[i - 1] || { end: e.start }).end, end: e.end }) : add({ start: e.start, end: (l[1] || { start: e.end }).start }); });
    if (n.type === 'ClassBody') for (const e of n.body) add(e);
    for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach((e) => walk(e, n, k)); else if (v && typeof v === 'object') walk(v, n, k); } };
  walk(ast); const body = ast.body; for (let size = body.length >> 1; size > 1; size >>= 1) for (let i = 0; i + size <= body.length; i += size) list.push([body[i].start, body[i + size - 1].end, '']);
  return list.sort((a, b) => (b[1] - b[0] - b[2].length) - (a[1] - a[0] - a[2].length)); }
const apply = (text, list) => { for (const [s, e, t] of [...list].sort((a, b) => b[0] - a[0])) text = text.slice(0, s) + t + text.slice(e); return text.replace(/\n\s*(?=\n)/g, ''); };
let text = fs.readFileSync(from, 'utf8').replace(/%([A-Z]\w+)(?=\()/g, '$native_$1');
if (!(await differ([text])).size) { console.log(`${from}: no difference`); fs.rmSync(tmp, { force: true }); process.exit(2); }
for (let round = 0, at = 0; Date.now() - START < MINUTES * 60000; round++) { let all; try { all = cuts(text); } catch (e) { console.log('' + e); break; } if (at >= all.length) break;
  const part = all.slice(at, at + 250), good = await differ(part.map((c) => apply(text, [c]))); if (!good.size) { at += 250; continue; } at = 0;
  const free = []; for (const i of [...good].sort((a, b) => a - b)) if (!free.some(([s, e]) => part[i][0] < e && part[i][1] > s)) free.push(part[i]);
  const tries = [free.length]; for (let n = free.length >> 1; n > 0; n >>= 1) tries.push(n); const texts = tries.map((n) => apply(text, free.slice(0, n))), still = await differ(texts), best = texts.findIndex((_, i) => still.has(i));
  if (best < 0) { at += 250; continue; } text = texts[best]; fs.writeFileSync(to, natives(text)); }
fs.writeFileSync(to, natives(text)); fs.rmSync(tmp, { force: true }); console.log(`${to}: ${text.length} characters in ${Math.round((Date.now() - START) / 1000)} s`);
