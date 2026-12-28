const later = x => Promise.resolve(x);
async function step(x) { const a = await later(x); const b = await a + 1; return b; }
globalThis.run = async () => {
  let s = 0; for (let i = 0; i < 5000; i++) s = s + await step(i) | 0;
  s += (await Promise.all(Array.from({ length: 2000 }, (_, i) => step(i)))).length;
  await new Promise(done => { let n = 0; const f = () => ++n < 5000 ? Promise.resolve().then(f) : done(); f(); });
  return s;
};
