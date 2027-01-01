// Every skipping bytecode and its vector twin: a match, a near miss and nothing at every offset of subjects of 0 to 72 letters, one and two bytes, cut from longer ones at every alignment.
const PAT = [
  [/b/, 'b', 'X'], [/bq/, 'bq', 'b'], [/[bB]q/, 'Bq', 'b'], [/b/i, 'B', 'x'], [/b|d/, 'd', 'c'], [/(?:b|c)q/, 'cq', 'b'], [/[bd]/, 'd', 'c'], [/[ace]x/, 'ex', 'e'],
  [/[a-f]{2}[^a-f]/, 'abz', 'a'], [/q[^q][^q]/, 'qab', 'q'], [/[^a]*b/u, 'b', 'a'], [/"[^"\\]*"/, '"xy"', '"\\'], [/[^"\\]*["\\]/, '\\', 'a'],
  [/^[ACEGIKMOQXS]*b/, 'b', 'X'], [/[ACEGIKMOQXS]*b/y, 'b', 'X'], [/^[ACEGIKMOQXS]*\u2615/, '\u2615', 'X'], [/[\u2615\u2728]/, '\u2728', '\u2616'],
  [/<bdfh|<bceg|<abcd/i, '<BCEG', '<bce'], [/YXZ[0-9]|YXab|zzzq/, 'YXZ4', 'YXZ'], [/(?:abcd|efgh|ijkl)/, 'ijkl', 'ijk'], [/mnop\d|qrst\d/i, 'QRST7', 'qrst'],
  [/[^\x00-\x7f]x/, '\u00e9x', '\u00e9'], [/[\x80-\uffff]yz/, '\u4e2dyz', 'y'], [/[^\x80-\uffff]yz/, 'ayz', '\u00e9y'], [/\u03c0x/i, '\u03a0X', '\u03c0'], [/\u0430b/i, '\u0410B', '\u0430'],
  [/\s*[^\s=]+=/, ' a=', ' '], [/\bfoo\b/, 'foo', 'fo'], [/(?=[^a-c])..[x-z]/, 'ddz', 'aaz'], [/[^\d\u1000]\d\d/, 'a12', '1a1'],
];
const SIZES = [0, 1, 2, 3, 4, 5, 7, 8, 9, 15, 16, 17, 18, 31, 32, 33, 34, 47, 63, 64, 65, 72];
for (let p = 0; p < PAT.length; p++) {
  const [re, hit, fill] = PAT[p], g = new RegExp(re.source, re.flags + 'g'), lines = [];
  for (const wide of [0, 1]) for (const size of SIZES) {
    let row = '';
    for (let at = -1; at + hit.length <= size; at++) {
      let s = fill.repeat(size).slice(0, size);
      if (at >= 0) s = s.slice(0, at) + hit + s.slice(at + hit.length);
      if (wide) s = ('\u4e2d' + s).slice(1);
      const m = re.exec(s); row += m ? `${m.index}+${m[0].length},` : '-,';
      if (at % 5 === 0) { const t = ('#'.repeat(at & 15) + s + hit).slice(at & 15, (at & 15) + s.length); const n = re.exec(t); row += n ? n.index : '-'; g.lastIndex = at < 0 ? size >> 1 : at; const k = g.exec(s); row += k ? `@${k.index}/${g.lastIndex}` : '@-'; }
    }
    lines.push(`${wide}:${size} ${row}`);
  }
  print(p, re.source, re.flags); print(lines.join('\n'));
}
