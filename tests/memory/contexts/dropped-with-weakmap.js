// node dropped-with-weakmap.js [rounds]: contexts that are dropped hold keys of a WeakMap that lives, beside a long chain of entries. Collections with callers keep the contexts, so they have to keep the
// values of those keys too. What was seen when they did not: the end of the program in the collection after the next (jest with a context a file).
const vm = require('vm'); const rounds = Number(process.argv[2] || 200);
const chain = new WeakMap(), values = new WeakMap(), first = {};
{ const all = [first]; for (let i = 1; i < 3000; i++) all.push({ i }); for (let i = all.length - 2; i >= 0; i--) chain.set(all[i], all[i + 1]); }
let round = 0, keep;
(function step () {
  const c = vm.createContext({}), keys = vm.runInContext('globalThis.keys = Array.from({ length: 200 }, (_, i) => ({ i })); keys', c);
  for (const k of keys) values.set(k, { list: Array.from({ length: 20 }, (_, j) => ({ j })) });
  for (let i = 0; i < 30; i++) keep = Array.from({ length: 60000 }, (_, k) => ({ k, round }));
  if (++round < rounds) setImmediate(step); else { let n = 0; for (let k = first; k; k = chain.get(k)) n++; console.log('chain', n, 'rounds', round); }
})();
