// Tiers: regexpjit,regexptier,default
// Limit: 200
// A regular expression of 1,500 groups, of which each time round empties all: its code is larger than any that is run here (kMaxGeneratedRegExpSize), and writing it to the end took 3 GB. Beside 2.4 GB that the program holds it still answers.
const hold = Array.from({ length: 60 }, () => new ArrayBuffer(40 << 20)), n = 1500, s = `${n - 1};0;${n >> 1};`;
const r = new RegExp(`(?:${Array.from({ length: n }, (_, i) => `(${i};)`).join('|')})*$`);
for (const text of [s, ('中' + s).slice(1), s, ('中' + s).slice(1)]) { const m = r.exec(text); print(m.index, m[0], m.length, m.findIndex((x, i) => i && x), hold.length); }
