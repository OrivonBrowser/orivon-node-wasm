// Loops whose every turn catches all, ended by a timeout, by terminate(), by process.exit; a promise that waits inside a `try`.
const vm = require('vm'), { Worker } = require('worker_threads');
(async () => { const { mod, i32, get, call } = await import('../../parts/wasm/lib.mjs');
const types = [{ p: ['i32'], r: [] }, { p: [], r: ['i32'] }, { p: [], r: [] }], V = 0x40;
const forms = { older: [0x03, V, 0x06, V, i32(1), call(0), 0x19, 0x0b, 0x0c, 0, 0x0b], newer: [0x03, V, 0x02, V, 0x1f, V, 1, 2, 0, i32(1), call(0), 0x0b, 0x0b, 0x0c, 0, 0x0b], pure: [0x03, V, 0x02, V, 0x1f, V, 1, 2, 0, i32(1), 8, 0, 0x0b, 0x0b, 0x0c, 0, 0x0b] };
for (const [n, b] of Object.entries(forms)) { const bytes = mod({ types, imports: [['m', 'j', 0, [0]]], tags: [0], funcs: [{ t: 2, x: 'f', b }] }); 
  const { f } = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { j: (v) => { if (v) throw v; } } }).exports;
  for (let i = 0; i < 3; i++) try { vm.runInNewContext('f()', { f }, { timeout: 60 }); console.log(n, 'ended?'); } catch (e) { console.log(n, e.code); }
  const w = new Worker(`const { parentPort, workerData } = require('worker_threads'); const { f } = new WebAssembly.Instance(new WebAssembly.Module(workerData), { m: { j: (v) => { if (v) throw v; } } }).exports; parentPort.postMessage('begins'); f();`, { eval: true, workerData: bytes });
  await new Promise((r) => w.once('message', r)); await new Promise((r) => setTimeout(r, 50)); console.log(n, 'exit code', await w.terminate()); }
  const { module, run } = await import('../../parts/wasm/exn.mjs'); let h = 0, c = 0; for (let s = 5000; s < 5040; s++) await run(module(s), (t) => { c++; for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); }, { waits: true }); console.log('waiting', c);
  // A profile and a trace of what an exception went through.
  const { Session } = require('inspector'); const s = new Session(); s.connect(); s.post('Debugger.enable'); s.post('Debugger.setPauseOnExceptions', { state: 'all' }); let paused = 0; s.on('Debugger.paused', () => { paused++; }); let l = 0; run(module(77), () => l++); console.log('debugger', l, paused > 0); s.post('Debugger.disable'); l = 0; run(module(78), () => l++); console.log('after', l);
})();
