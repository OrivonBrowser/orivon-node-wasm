// d8 --allow-natives-syntax --expose-gc --wasm-wasmfx [--jit-fuzzing ...] stackmix-threads.js -- <from> <count> [threads]: the programs of make-stackmix.mjs in several isolates at once, each thread with its own of the seeds, then the next
// thread's. Each says a hash; the threads have to say the same, and the native d8 the same as ours.
const [FROM, COUNT, THREADS] = [0, 30, 4].map((d, i) => +(arguments[i] ?? d));
const run = `const run = text => { let h = 0; const out = s => { s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; }; try { new Function('out', text)(out); } catch (e) { out('ended ' + e); } %PerformMicrotaskCheckpoint(); return h; };`;
(async () => { const { program } = await import('./make-stackmix.mjs'); const seeds = Array.from({ length: COUNT }, (_, i) => FROM + i).filter(s => s % 3 !== 2);
  const workers = Array.from({ length: THREADS }, () => new Worker(`${run} onmessage = ({ data: [seed, text] }) => { postMessage([seed, run(text)]); };`, { type: 'string' }));
  const said = new Map(); let bad = 0; const tell = (seed, h, who) => { if (!said.has(seed)) said.set(seed, h); else if (said.get(seed) !== h) { bad++; print('DIFFERS', seed, said.get(seed), h, who); } };
  for (let i = 0; i < seeds.length; i++) { for (let k = 0; k < THREADS; k++) { const seed = seeds[(i + k * 7) % seeds.length]; workers[k].postMessage([seed, program(seed)]); } for (let k = 0; k < THREADS; k++) { const [seed, h] = workers[k].getMessage(); tell(seed, h, 'thread ' + k); } }
  workers.forEach(w => w.terminate()); let all = 0; for (const seed of seeds) all = Math.imul(all, 31) + said.get(seed) | 0; print(bad ? bad + ' differ' : 'the threads agree', all); })().catch(e => { print('FAILED', e, e.stack); });
