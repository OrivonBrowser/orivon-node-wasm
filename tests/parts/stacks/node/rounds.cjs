// node --allow-natives-syntax --wasm-wasmfx --expose-gc rounds.cjs [rounds] [seconds a kind] [scale] [kind,...]: each composition of compose.body again and again (every kind of call, the bottoms in turn), with the memory of the
// process after a quarter, a half and all of the rounds. One line a kind; what a bottom answers has to stay as it was the first time.
const fs = require('node:fs'), path = require('node:path'), v8 = require('node:v8');
globalThis.print = (...a) => { if (String(a[0]).startsWith('LOST')) { console.log(...a); bad++; } }; globalThis.d8 = { serializer: { serialize: x => v8.serialize(x), deserialize: x => v8.deserialize(x) } }; let bad = 0;
const [rounds, seconds, scale] = [5000, 20, 0.5].map((d, i) => +(process.argv[2 + i] ?? d)), only = process.argv[5]?.split(',');
let text = fs.readFileSync(path.join(__dirname, '../compose.body'), 'utf8'); text = text.slice(text.indexOf('const main ='), text.indexOf("const place = ")).replace('return { run, end, wasm, WebAssembly };', 'return { one, end, kinds, bottoms, names, kept };');
const m = (0, eval)(`(() => { ${text}; return main(); })()`), mb = () => process.memoryUsage().rss >> 20, turn = () => new Promise(y => setImmediate(y));
(async () => { for (const kind of only ?? Object.keys(m.kinds)) { const first = new Map(), names = Object.keys(m.bottoms), from = Date.now(), seen = [mb()]; let i = 0, marks = [rounds >> 2, rounds >> 1, rounds];
  for (; i < rounds && Date.now() - from < seconds * 1000; i++) { const name = names[i % names.length], how = m.names[(i / names.length | 0) % 5], key = name + '/' + how, said = m.one(kind, how, name, scale); if (!first.has(key)) first.set(key, said); else if (first.get(key) !== said) { bad++; console.log('CHANGED', kind, key, first.get(key), said, 'round', i); }
    if (i % 50 === 49) { m.kept.length = 0; await m.end(); await turn(); } if (i + 1 === marks[0]) { marks.shift(); gc(); seen.push(mb()); } }
  await m.end(); gc(); await turn(); seen.push(mb()); console.log(`${kind}: ${i} rounds, ${Date.now() - from} ms, memory ${seen.join(' ')} MB`); }
  console.log(bad ? `${bad} wrong` : 'right'); process.exit(bad ? 1 : 0); })();
