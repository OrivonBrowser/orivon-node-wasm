// A regexp whose code the engine cannot optimize: 2,000 words. Run long enough for the engine to try.
const words = [];
for (let i = 0; i < 2000; i++) words.push(String.fromCodePoint(0x3400 + i, 0x4e00 + i, 0x5e00 + i % 97));
const r = new RegExp('^(?:' + words.join('|') + ')$', 'v');
let n = 0;
const end = Date.now() + 4000;
let all = true;
do { all = r.test(words[n++ % 2000]) && !r.test('latin') && !r.test(words[5] + 'x') && all; } while (Date.now() < end || n < 2000);
print(all, 'latin'.replace(r, 'no'), words[1999].replace(r, 'yes'));
const g = new RegExp(words.join('|'), 'g');
print((words[3] + 'a' + words[1500] + 'bc' + words[1500]).replace(g, '-'), (words[1] + words[2]).match(g).length);
