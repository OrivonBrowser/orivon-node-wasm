// The character checks of one letter and of several: every case pair and range edge against every letter near it. CheckNotCharacterAfterMinusAnd is the pairs a power of two apart.
const near = (c) => { const out = []; for (const d of [-64, -33, -32, -31, -16, -2, -1, 0, 1, 2, 16, 31, 32, 33, 64, 0x100, -0x100, 0x8000]) out.push((c + d + 0x10000) & 0xffff); return out; };
const pairs = [];
for (let c = 0; c < 0x10000; c++) { const s = String.fromCharCode(c), u = s.toUpperCase(); if (u.length !== 1 || u === s) continue; const a = Math.min(c, u.charCodeAt(0)), b = Math.max(c, u.charCodeAt(0)), d = b - a; if ((d & (d - 1)) === 0 && ((a ^ b) & ((a ^ b) - 1)) !== 0) pairs.push(c); }
print(pairs.length);
const hex = (c) => '\\u' + c.toString(16).padStart(4, '0');
for (const c of pairs.filter((_, i) => i % 3 === 0).concat([0x61, 0xe9, 0x3c0, 0x3c3, 0x6b, 0x73, 0xb5, 0xff, 0x1c6])) {
  let row = c.toString(16) + ' ';
  for (const [src, f] of [[hex(c), 'i'], [hex(c), 'iu'], [`${hex(c)}${hex(c)}`, 'i'], [`[^${hex(c)}]`, 'i'], [`${hex(c)}{4}`, 'i']]) {
    const r = new RegExp(src, f); for (const x of near(c)) { const s = String.fromCharCode(x), m = r.exec(s + s + s + s); row += m ? m.index : '-'; } row += ' ';
  }
  print(row);
}
const EDGES = [0, 1, 0x2f, 0x30, 0x39, 0x3a, 0x40, 0x41, 0x5a, 0x5b, 0x5f, 0x60, 0x61, 0x7a, 0x7b, 0x7f, 0x80, 0xfe, 0xff, 0x100, 0x101, 0x7ff, 0x7fff, 0x8000, 0xd7ff, 0xd800, 0xdc00, 0xfffe, 0xffff, 0x0a, 0x0d, 0x20, 0xa0, 0x1680, 0x2000, 0x200a, 0x200b, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff, 9, 11, 12, 13];
const subjects = EDGES.map((c) => String.fromCharCode(c));
for (const a of [0, 0x30, 0x41, 0x7f, 0x80, 0xff, 0x100, 0x7fff, 0x8000, 0xfffe]) for (const span of [0, 1, 9, 127, 128, 0x7fff]) {
  const b = Math.min(0xffff, a + span);
  for (const [src, f] of [[`[${hex(a)}-${hex(b)}]`, ''], [`[^${hex(a)}-${hex(b)}]`, ''], [`x[${hex(a)}-${hex(b)}]{2}y`, '']]) { const r = new RegExp(src, f); print(a, span, src[0], subjects.map((s) => r.test(src[0] === 'x' ? 'x' + s + s + 'y' : s) ? 1 : 0).join('')); }
}
for (const set of ['\\d', '\\D', '\\s', '\\S', '\\w', '\\W', '.', '\\b', '\\B', '^', '$']) for (const f of ['', 'm', 's', 'u', 'iu']) {
  const r = new RegExp(set.length === 2 && set !== '\\b' && set !== '\\B' ? `x${set}+y` : set === '.' ? 'x.+y' : set === '^' ? 'x\\n^y' : set === '$' ? 'x$\\ny' : `x${set}y`, f);
  print(set, f, subjects.map((s) => (r.test('x' + s + 'y') ? 1 : 0) + '' + (r.test('x\u4e2d x' + s + s + 'y') ? 1 : 0) + (r.test('x\n' + s + 'y') ? 1 : 0)).join(''));
}
// Many ranges: the tables and the range arrays.
const big = []; for (let i = 0; i < 300; i++) big.push(hex(0x100 + i * 5) + (i % 3 ? '' : '-' + hex(0x102 + i * 5)));
for (const src of [`[${big.join('')}]`, `[^${big.join('')}]`, `q[${big.join('')}]{3}`]) { const r = new RegExp(src, 'g'); let s = ''; for (let c = 0xf0; c < 0x720; c++) s += String.fromCharCode(c); const found = (src[0] === 'q' ? s.replace(/(.{3})/g, 'q$1') : s).match(r) || []; let h = 0; for (const m of found) for (let i = 0; i < m.length; i++) h = (Math.imul(h, 31) + m.charCodeAt(i)) | 0; print(found.length, h); }
