// d8 [flags] programs.js -- <file.json> <wasm-asm.js> [show]: runs each program of the file, [[seed, text], ...], in a realm of its own and prints `seed hash length` for each; with `show`, what each printed.
// A program that calls wasm() finds wasm-asm.js in its realm; one that starts a Worker, the text of both preludes.
// `STACK` in place of the hash: the program met the end of the stack, whose depth differs between the compilers; `END` is the last line of a whole run.
const PRELUDE = `
var log = [], stack = false, room = FULL ? 1e7 : 200000;
const show = (v, d) => {
  switch (typeof v) {
    case 'number': return Object.is(v, -0) ? '-0' : '' + v;
    case 'string': return JSON.stringify(v.length > 300 ? v.slice(0, 300) + '#' + v.length : v);
    case 'bigint': return v + 'n'; case 'symbol': return 'symbol'; case 'function': return 'function ' + v.length;
    case 'object': break; default: return '' + v; }
  if (v === null) return 'null';
  if (v instanceof Error) { if (v instanceof RangeError && v.message.startsWith('Maximum call')) stack = true; return v.name + ': ' + v.message; }
  if (d > 3) return '...';
  if (Array.isArray(v)) { let s = '['; const n = Math.min(v.length, 40); for (let i = 0; i < n; i++) s += (i in v ? show(v[i], d + 1) : '-') + ','; return s + ']' + v.length; }
  if (v instanceof DataView) return show(new Uint8Array(v.buffer), d);
  if (ArrayBuffer.isView(v)) { let s = v.constructor.name + '('; for (const e of v) s += show(e, d + 1) + ','; return s + ')'; }
  let s = '{'; for (const k of Object.keys(v).slice(0, 40)) { let e; try { e = show(v[k], d + 1); } catch (x) { e = '!' + show(x, d + 1); } s += k + ':' + e + ','; } return s + '}';
};
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer); let folded = 1, count = 0;
// After the first 400 values, most only go into a number: writing each out would be most of the run.
function out(v) {
  if (v instanceof RangeError && ('' + v.message).startsWith('Maximum call')) stack = true;
  if (++count > 400 && !FULL) {
    if (typeof v === 'number') { f64[0] = v === v ? v : 0.123; folded = Math.imul(Math.imul(folded ^ u32[0], 0x01000193) ^ u32[1], 0x01000193); return; }
    if (count & 7) { let n = typeof v === 'boolean' ? +v : 7; if (typeof v === 'string' || Array.isArray(v)) n = v.length; folded = Math.imul(folded ^ n ^ (typeof v).charCodeAt(0), 0x01000193); return; } }
  if (room <= 0) return; let s; try { s = show(v, 0); } catch (e) { s = '!' + show(e, 0); } room -= s.length; log.push(s); }
const deep = (v, d) => { if (typeof v !== 'object' || v === null) return false; if (d > 4) return true; for (const k of Object.keys(v)) { const p = Object.getOwnPropertyDescriptor(v, k); if (p && deep(p.value, d + 1)) return true; } return false; };
const cut = (s) => typeof s === 'string' && s.length > 300 ? s.slice(0, 40) : s;
const cap = (a) => { if (deep(a, 0)) return []; if (a.length > 60) a = a.slice(0, 20); for (let i = 0; i < a.length; i++) if (typeof a[i] === 'string' && a[i].length > 300) a[i] = cut(a[i]); return a; };
const lim = (o) => deep(o, 0) ? {} : o;
`;
const hash = (list) => { let a = 0x811c9dc5, b = 5381; for (const s of list) { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } a = Math.imul(a ^ 10, 0x01000193); } return (a >>> 0).toString(16) + (b >>> 0).toString(16); };
const ASM = read(arguments[1]);
const full = arguments[2] === 'show';
for (const [seed, text] of JSON.parse(read(arguments[0]))) {
  const realm = Realm.create(); let end = '';
  Realm.eval(realm, `const FULL = ${full};` + PRELUDE); if (text.includes('wasm(')) Realm.eval(realm, ASM); if (text.includes('new Worker(')) Realm.eval(realm, `const PRELUDE_TEXT = ${JSON.stringify(`const FULL = false;${PRELUDE}`)}, ASM_TEXT = ${JSON.stringify(ASM)};`);
  try { Realm.eval(realm, text); } catch (e) { end = 'ended by ' + e; }
  try { %PerformMicrotaskCheckpoint(); } catch (e) { end += ' then ' + e; }
  const log = JSON.parse(Realm.eval(realm, 'log.push(folded + " " + count); JSON.stringify(log)')); log.push(end);
  const stack = Realm.eval(realm, 'stack') || end.includes('Maximum call');
  if (full) for (const s of log) print(s);
  print(seed + ' ' + (stack ? 'STACK' : /^ended by SyntaxError/.test(end) && log.length === 2 ? 'NOTHING' : hash(log)) + ' ' + log.length);
  Realm.dispose(realm);
}
print('END');
