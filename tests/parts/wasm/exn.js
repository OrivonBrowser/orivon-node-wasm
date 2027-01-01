// Functions full of exceptions, 260 modules of them (exn.mjs): thrown here, by a callee, by JavaScript and by a trap, caught by every kind of clause, thrown again, delegated, kept in locals, blocks and loops while collections move them, with values of every type; then the same with every import a promise that waits. A line for eight modules.
// Flags: --expose-gc
import('./exn.mjs').then(async ({ module, run }) => {
  const { hash } = await import('./lib.mjs'); const own = globalThis.arguments?.[0];
  const each = async (name, count, step, f) => { for (let from = 0; from < count; from += step) { const l = []; for (let seed = from; seed < from + step; seed++) await f(seed, (t) => { l.push(t); if (own === String(seed)) print(t); }); print(`${name} ${from}: ${l.length} ${hash(l.join('\n'))}`); } };
  await each('modules', 208, 8, (seed, out) => run(module(seed), out, { collect: (v) => gc({ type: v & 2 ? 'minor' : 'major' }) }));
  await each('waiting', 48, 8, (seed, out) => run(module(1000 + seed), out, { waits: true, collect: () => gc() }));
}).catch((e) => print('FAILED ' + e.stack));
