// Flags: --allow-natives-syntax --regexp-tier-up-ticks=0
// Regexps so large that the engine gets their code in parts, with what goes back from one part into another: backtracking, captures, loops, look-behind.
const words = []
for (let i = 0; i < 3000; i++) words.push(((i * 2654435761) >>> 0).toString(36).padStart(4, 'q') + i.toString(36))
const all = words.join('|')
const text = words.filter((w, i) => i % 7 === 0).join(' ') + ' none ' + words[2999]
const forms = {
  words: [new RegExp('\\b(?:' + all + ')\\b', 'g'), text],
  ignore: [new RegExp('(?:' + all + ')', 'gi'), text.toUpperCase()],
  captures: [new RegExp('^(?:(' + all + ')(?: |$)|none )+$'), text],
  back: [new RegExp('(' + all + ')-\\1x', 'g'), words.slice(0, 900).map((w, i) => w + '-' + (i % 3 ? w : 'no') + 'x').join(',')],
  behind: [new RegExp('(?<=(?:' + words.slice(0, 1500).join('|') + '))!(?!' + words.slice(1500).join('|') + ')', 'g'), words.map((w, i) => w + '!' + (i % 4 ? words[1700] : ' ')).join('')],
  lazy: [new RegExp('^(?:' + words.map(w => w[0] + '.*?' + w.slice(1)).join('|') + ')$'), words[2999]],
  counted: [new RegExp('^(?:(?:' + words.slice(0, 40).join('|') + '),?){2,30}$'), words.slice(0, 30).join()],
  wide: [new RegExp('(?:' + words.map((w, i) => String.fromCharCode(0x4e00 + i) + w).join('|') + ')+', 'gu'), words.map((w, i) => String.fromCharCode(0x4e00 + i) + (i % 5 ? w : '')).join('')],
  optional: [new RegExp('^' + '(?:x?)'.repeat(400) + 'end'), 'x'.repeat(5) + 'end'],
  none: [new RegExp('(?:a?){200}(?:' + all + ')+?z'), 'aaaa' + words.slice(0, 50).join('') + 'y']
}
for (const [name, [regexp, subject]] of Object.entries(forms)) {
  let sum = 0, last
  for (let k = 0; k < 3; k++) for (const m of subject.matchAll(new RegExp(regexp, regexp.flags.replace('g', '') + 'g'))) { sum = (sum * 31 + m.index + m[0].length) | 0; last = m }
  print(name, sum, last ? last.map(x => String(x).slice(-20)).join() : 'none', subject.replace(regexp, '-').length)
}
