// Random regular expressions with subjects made from the same letters, so that they match often; each the same for the same seed. The subjects are short and repeats are not nested
// more than twice, so that going back through all the ways ends.
export function program(seed) {
  let s = seed >>> 0, h = 0x2545f491;
  const next = () => { h = (h + 0x9e3779b9) >>> 0; let t = Math.imul(h ^ s ^ (h >>> 16), 0x85ebca6b); t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35); s = (s + (t | 1)) >>> 0; return (t ^ (t >>> 16)) >>> 0; };
  const R = (n) => next() % n, P = (p) => R(1000) < p * 1000, one = (...a) => a[R(a.length)];
  const lines = [];
  for (let n = 0; n < 12; n++) {
    const uni = P(0.35), sets = uni && P(0.3), wide = P(0.3), icase = P(0.3); let groups = 0, named = 0; const open = [];
    const LETTERS = wide ? ['a', 'b', 'B', '\\u00e9', '\\u00c9', '\\u017f', 's', 'K', '\\u212a', '\\u4e2d', '\\u0130', '\\ud83d\\ude00', '\\ud83d\\ude01', '\\u03c3', '\\u03c2'] : ['a', 'b', 'c', 'a', 'b', 'A', 'B', '0', '1', ' ', '_', '\\n', '-'], TEXT = LETTERS.flatMap((l) => l.startsWith('\\ud83d') ? [l, '\\ud83d', '\\ude00'] : [l]);
    const cls = () => { const inner = Array.from({ length: 1 + R(4) }, () => { const x = one(...LETTERS); return P(0.3) ? one('a-c', '0-9', 'A-Z', '\\\\d', '\\\\w', '\\\\s', '\\\\W', '\\\\D', wide ? '\\u00e0-\\u01ff' : 'b-z') : x === '-' ? (uni ? '\\\\-' : '\\\\-') : x; }).join(''); return `[${P(0.3) ? '^' : ''}${inner}${sets && P(0.4) ? one('&&[a-z]', '--[a-b]').replace(/^/, '').slice(0, 0) + '[a-c]' : ''}]`; };
    const atom = (d, rep) => { const r = R(100); if (r < 45 || d <= 0) { const x = one(...LETTERS); return x; } if (r < 60) return cls(); if (r < 68) return one('.', '\\\\w', '\\\\d', '\\\\s', '\\\\W', '\\\\S', ...(uni ? ['\\\\p{Lu}', '\\\\P{L}', '\\\\p{ASCII}', '\\\\u{1f600}'] : []));
      if (r < 84) { const g = ++groups; if (P(0.2)) { const k = `n${++named}`; return `(?<${k}>${alt(d - 1, rep)})`; } return `(${alt(d - 1, rep)})`; } if (r < 91) return `(?:${alt(d - 1, rep)})`; if (r < 94 && groups) return `\\\\${1 + R(groups)}(?:)`; if (r < 97) return `(?${one('=', '!', '<=', '<!')}${alt(d - 1, 2)})`; return `(?${one('i', '-i', 's', 'm-i')}:${alt(d - 1, rep)})`; };
    const quant = (a, rep) => { if (rep >= 2 || /^\(\?(=|!|<=|<!)/.test(a) || P(0.55)) return a; return (/^\\ud83d/.test(a) && !uni ? `(?:${a})` : a) + (rep ? one('?', '+', '{0,2}', '{2}', '*') : one('*', '+', '?', '{2}', '{1,3}', '{0,2}', '{2,}', '{3,5}')) + (P(0.3) ? '?' : ''); };
    const seq = (d, rep) => Array.from({ length: 1 + R(4) }, () => { if (P(0.06)) return one('^', '$', '\\\\b', '\\\\B'); const q = rep < 2 && P(0.45); const a = atom(d, q ? rep + 1 : rep); return q ? quant(a, rep) : a; }).join('');
    const alt = (d, rep) => Array.from({ length: one(1, 1, 1, 2, 2, 3, 5) }, () => P(0.05) ? '' : seq(d, rep)).join('|');
    const source = alt(3, 0), flags = `${P(0.6) ? 'g' : ''}${icase ? 'i' : ''}${P(0.2) ? 'm' : ''}${P(0.2) ? 's' : ''}${uni ? (sets ? 'v' : 'u') : ''}${P(0.12) ? 'y' : ''}${P(0.15) ? 'd' : ''}`;
    // A piece of the pattern without its signs is a likely match.
    const plain = source.replace(/\\\\[a-zA-Z]\{[^}]*\}|\\\\\w|[()[\]?:*+|^$.{}<>=!]/g, ''), near = /^(\\u[0-9a-f]{4}|[^\\"])*$/.test(plain) && plain.length < 90 ? plain : '';
    const subject = () => { let t = ''; const n = one(0, 1, 5, 9, 14, 18); for (let i = 0; i < n; i++) t += P(0.08) ? near : one(...TEXT); return t; };
    const subjects = Array.from({ length: 5 }, () => `"${subject()}"`);
    lines.push(`try { const r = new RegExp("${source}", "${flags}");\nfor (const s of [${subjects.join(',\n')}]) for (let k = 0; k < 3; k++) { const m = r.exec(s); out(m); if (m) { out(m.index); out(m.groups ? { ...m.groups } : 0); out(m.indices || 0); } out(r.lastIndex); r.lastIndex = k & 1;\nif (k === 2) { out(s.replace(r, "[$&$1]")); r.lastIndex = 0; out(s.split(r)); out(s.search(r)); out(s.match(r)); out(s.replace(r, (...a) => a.length + '' + a[0])); r.lastIndex = 0; } } } catch (e) { out(e); }`);
  }
  return lines.join('\n') + '\n';
}
