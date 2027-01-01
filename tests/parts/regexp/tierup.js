// Flags: --expose-externalize-string
// Every subject is asked in seven shapes: one and two bytes wide, cut out of a longer string whose letters just outside would match too, joined, external. A line holds a pattern, a number made of all its answers, and the first few.
const show = (m) => m ? `${m.index}:${m.map((x) => x === undefined ? '-' : x).join()}${m.indices ? '!' + m.indices.map((x) => x ? x.join('-') : '').join() : ''}` : '0';
const cut = (s, l, r) => (l + s + r).slice(l.length, l.length + s.length), outer = (s) => { const t = (s + '?').slice(0, -1) + ''; const u = t.slice(0, t.length >> 1) + t.slice(t.length >> 1); try { externalizeString(u); } catch {} return u; };
const shapes = (s, around) => [s, cut(s, around, around), cut(s, '\u4e2d' + around, around + '\u4e2d'), cut(s, '\u4e2d', around), s.slice(0, s.length >> 1) + s.slice(s.length >> 1), outer(s), cut(outer(around + s + around), '', '').slice(around.length, around.length + s.length)];
const line = (name, answers) => { let h = 5381; for (const a of answers) { for (let i = 0; i < a.length; i++) h = (Math.imul(h, 33) ^ a.charCodeAt(i)) | 0; h = Math.imul(h, 33) ^ 10; } print(`${name} ${answers.length} ${(h >>> 0).toString(16)} ${JSON.stringify(answers.filter((a) => a !== '0').slice(0, 4).join(' ').slice(0, 100))}`); };
// Each subject, from each place, with the regexp as it is and sticky.
const ask = (source, flags, subjects, around = subjects[0].slice(0, 20), places = (s) => [0, 1, 2, s.length >> 1, s.length - 1, s.length]) => { const answers = [];
  for (const f of [flags.replace(/g/, '') + 'g', flags + 'y']) { const r = new RegExp(source, f); for (const s of subjects) for (const t of shapes(s, around)) for (const at of places(s)) { r.lastIndex = Math.max(at, 0); answers.push(show(r.exec(t))); answers.push('' + r.lastIndex); } }
  const g = new RegExp(source, flags.includes('g') ? flags : flags + 'g'); for (const s of subjects) for (const t of shapes(s, around)) answers.push((t.match(g) ?? ['none']).join('|'), t.replace(g, '<$&>')); line(`/${source}/${flags}`, answers); };
// A regexp that is interpreted first and compiled later, at any run: in the middle of a replace whose callback runs it, with the other width of letters first, with groups, after a throw, with a new source by compile().
const digest = (s) => { s = JSON.stringify(s); let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) | 0; return `${s.length}/${(h >>> 0).toString(16)}`; }, two = (s) => ('\u4e2d' + s).slice(1);
const sources = ['(a)(b)?', '(?<x>\\w)(?<y>\\d)|(?<x>z)', '[^,]+', '(?<=,)(\\w+)', '(\\w)\\1', 'a|b|c|', '(?:a|b)*?c', '\\bab\\b'], text = 'ab,a1,zz,abc,cab ab a,,b';
for (const source of sources) for (const flags of ['', 'g', 'y', 'gi', 'gu', 'giv']) { const r = new RegExp(source, flags), all = [];
  for (let i = 0; i < 130; i++) { const s = (i % 3 === 1 ? two : i % 7 === 2 ? (x) => x + '\u4e2d' : (x) => x)(text + i); let n = 0;
    switch (i % 6) { case 0: all.push(r.exec(s), r.lastIndex); break; case 1: r.lastIndex = i % 5; all.push(r.test(s), r.lastIndex, RegExp.$1); break; case 2: all.push(s.replace(r, (...a) => { if (n++ < 3) { const k = r.lastIndex; r.lastIndex = 0; const m = r.exec(i % 4 ? two(s) : s); r.lastIndex = k; return m ? m[0] : '!'; } return a[0].length; })); break;
      case 3: all.push(s.split(r)); break; case 4: all.push(s.search(r), s.match(r)); break; default: all.push(s.replace(r, '[$1$2]')); } }
  line(`/${source}/${flags}`, all.map((x) => digest(x) + ' ')); }
const r = /a(b)/g; for (let i = 0; i < 60; i++) r.exec('xab'); r.compile('(x)(a)', 'g'); r.lastIndex = 0; print(show(r.exec('xab')), r.flags); r.compile('b$'); print(show(r.exec('xab'))); for (let i = 0; i < 60; i++) r.test(two('ab')); print(show(r.exec(two('xab'))));
// Many regexps, each compiled in its turn.
let sum = 0; for (let i = 0; i < 300; i++) { const q = new RegExp(`(${i})|x{${i % 9}}y`); for (let k = 0; k < (i % 60) + 1; k++) sum += (q.exec('a' + i + 'xxxxxxxxy')?.index ?? -1) + (q.exec(two('a' + (i + 1) + 'xxxxxxxxy'))?.index ?? -1); } print(sum);
