// shapes.mjs [first] [count]: prints a program of that many recursions, each of another shape. Each has to end in a RangeError that is caught, and the program has to go on: it prints one line for each,
// "<shape> <depth>", then "all done". The same seed gives the same program, so its answer in a native V8 can be compared.
const [first = 0, count = 200] = process.argv.slice(2).map(Number)
let seed = 1
const random = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n }
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(', ')

// How the function comes to call itself: `call(args)` is a source text that does it.
const ways = {
  plain: (f, a) => `${f}(${a})`,
  add: (f, a) => `1 + ${f}(${a})`,
  call: (f, a) => `${f}.call(o, ${a || 0})`,
  apply: (f, a) => `Reflect.apply(${f}, o, [${a}])`,
  spread: (f, a) => `${f}(...[${a}])`,
  bound: (f, a) => `${f}.bind(o, 1)(${a})`,
  construct: (f, a) => `new ${f}(${a})`,
  reflectConstruct: (f, a) => `Reflect.construct(${f}, [${a}])`,
  map: (f, a) => `[1].map(() => ${f}(${a}))`,
  mapSelf: (f) => `[1].map(${f})`,
  forEach: (f, a) => `[1, 2].forEach(() => { ${f}(${a}) })`,
  reduce: (f) => `[1, 2].reduce(${f})`,
  from: (f) => `Array.from([1], ${f})`,
  sort: (f) => `[2, 1].sort(${f})`,
  typedSort: (f) => `new Int8Array([2, 1]).sort(${f})`,
  replace: (f) => `'a'.replace('a', ${f})`,
  replaceRegExp: (f) => `'ab'.replace(/[ab]/g, ${f})`,
  toString: (f, a) => `'' + { toString () { return ${f}(${a}) } }`,
  valueOf: (f, a) => `1 * { valueOf () { return ${f}(${a}) } }`,
  getter: (f, a) => `({ get x () { return ${f}(${a}) } }).x`,
  setter: (f, a) => `({ set x (v) { ${f}(${a}) } }).x = 1`,
  proxyGet: (f, a) => `new Proxy({}, { get () { return ${f}(${a}) } }).x`,
  proxyHas: (f, a) => `'x' in new Proxy({}, { has () { return ${f}(${a}) } })`,
  proxyApply: (f, a) => `new Proxy(() => 0, { apply () { return ${f}(${a}) } })()`,
  proxyKeys: (f, a) => `Object.keys(new Proxy({}, { ownKeys () { ${f}(${a}); return [] } }))`,
  json: (f, a) => `JSON.stringify({ toJSON () { return ${f}(${a}) } })`,
  parse: (f) => `JSON.parse('[1]', ${f})`,
  iterator: (f, a) => `[...{ [Symbol.iterator] () { return ${f}(${a}) } }]`,
  destructure: (f, a) => `{ const { x = ${f}(${a}) } = {} }`,
  generator: (f, a) => `[...(function * () { yield ${f}(${a}) })()]`,
  async: (f, a) => `(async () => { try { ${f}(${a}) } catch (e) { failed = e } })(); if (failed) throw failed`,
  promise: (f, a) => `new Promise((yes) => { try { yes(${f}(${a})) } catch (e) { failed = e } }); if (failed) throw failed`,
  eval: (f, a) => `eval('${f}(${a})')`,
  tagged: (f, a) => `${f}\`\${1}\``,
  instance: (f, a) => `1 instanceof { [Symbol.hasInstance] () { return ${f}(${a}) } }`,
  primitive: (f, a) => `'' + { [Symbol.toPrimitive] () { return ${f}(${a}) } }`,
  symbolReplace: (f, a) => `'a'.replace({ [Symbol.replace] () { return ${f}(${a}) } }, '')`,
  define: (f, a) => `Object.defineProperty({}, { toString () { ${f}(${a}); return 'x' } }, {})`,
  defaulted: (f, a) => `((x = ${f}(${a})) => x)()`,
  wasm: (f, a) => `wasmCall(() => { ${f}(${a}) })`
}
// What else is in the frame.
const bodies = {
  bare: (n, c) => `${c};`,
  locals: (n, c) => `let ${list(n + 3, (i) => `v${i} = depth + ${i}`)}; ${c}; sink = ${Array.from({ length: n + 3 }, (_, i) => `v${i}`).join(' + ')};`,
  floats: (n, c) => `let ${list(n + 3, (i) => `v${i} = depth * 1.5 + ${i}`)}; ${c}; sink = ${Array.from({ length: n + 3 }, (_, i) => `v${i}`).join(' * ')};`,
  finally: (n, c) => `try { ${c}; } finally { sink++; }`,
  caught: (n, c) => `try { ${c}; } catch (e) { sink++; throw e; }`,
  loop: (n, c) => `for (let i = 0; i < 2; i++) { if (i === 1) { ${c}; } else sink += i; }`,
  closure: (n, c) => `const k = depth; const g = () => k; ${c}; sink = g();`,
  arguments: (n, c) => `sink = arguments.length; ${c}; sink += arguments.length;`,
  switch: (n, c) => `switch (depth & 3) { case 0: sink++; case 1: sink--; default: ${c}; }`,
  objects: (n, c) => `const p = { a: depth, b: [depth] }; ${c}; sink = p.a + p.b[0];`
}
const names = Object.keys(ways); const frames = Object.keys(bodies)
console.log(`'use strict'; var depth = 0, sink = 0, failed, o = {}; const say = typeof print === 'function' ? print : console.log;
const wasmCall = (() => { const m = new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,2,7,1,1,97,1,98,0,0,3,2,1,0,7,5,1,1,99,0,1,10,6,1,4,0,16,0,11]));
  return (f) => new WebAssembly.Instance(m, { a: { b: f } }).exports.c() })();
function shape (name, f) { const deepest = [];
  for (let round = 0; round < 3; round++) { depth = 0; failed = undefined; let e = 'nothing'; try { f() } catch (x) { e = x } deepest.push(depth); if (!(e instanceof RangeError)) { say(name + ' ENDED WITH ' + e); return } }
  say(name + ' ' + deepest.join(' ')); }`)
for (let i = 0; i < count; i++) {
  const way = names[i % names.length]; const frame = frames[(i + Math.floor(i / names.length)) % frames.length]
  const n = i < names.length ? i % 4 : random(41); const extra = random(8)
  if (i < first) continue
  const parameters = list(n, (k) => `a${k}`); const passed = list(n, (k) => k === 0 ? 'depth' : `a${k - 1}`)
  const text = `failed = undefined; depth++; ${bodies[frame](extra, ways[way](`f${i}`, passed))}`
  console.log(`function f${i} (${parameters}) { ${text} }\nshape('${i}-${way}-${frame}-${n}', () => f${i}(${list(n, (k) => String(k))}));`)
}
console.log("say('all done');")
