// Flags: --expose-gc --wasm-test-streaming
// Tiers: default liftoff wasmturbo
// Limit: 240
// Modules and shared memories whose last holder is another thread, a compilation under way, a stream that never ends, or a Worker that is ended in the middle.
import('./lib.mjs').then(async ({ mod, u, get, set, i32, call, load, store, attempt }) => {
  const collect = () => { gc({ type: 'major' }); gc({ type: 'minor' }); }, turn = () => new Promise((r) => setTimeout(r, 0)), later = async (f, s = 40) => { for (const end = Date.now() + s * 1000; !f() && Date.now() < end;) { collect(); await turn(); } return f(); };
  const make = (seed, size = 1) => mod({ types: [{ p: ['i32'], r: ['i32'] }, { p: [], r: [] }], imports: [['m', 'cb', 0, u(1)], ['m', 'mem', 2, [3, 1, 40]]], funcs: [{ t: 0, l: ['i32', 'i32'], b: [3, 0x40, call(0), get(1), i32(1), 0x6a, 0x22, 1, i32(8), 0x6c, load('i32'), get(2), 0x6a, set(2), get(1), get(0), 0x49, 0x0d, 0, 0x0b, get(2), i32(seed), 0x6a], x: 'f' },
    { t: 0, b: [i32(16), get(0), [0x42, 0x7f], [0xfe, 0x01, 2, 0]], x: 'wait' }, { t: 0, b: [get(0), 0x40, 0], x: 'grow' }, ...Array.from({ length: size }, (_, k) => ({ t: 0, l: ['i32'], b: Array.from({ length: 30 }, (_, j) => [get(0), i32(seed * 100 + k + j), 0x6a, set(1)]).concat([get(1)]) }))] });
  const body = `onmessage = ({ data }) => { const collect = () => { gc({ type: 'major' }); gc({ type: 'minor' }); };
    let { m, mem, kind, n } = data; data = null; collect(); let k = 0, i = new WebAssembly.Instance(m, { m: { mem, cb: () => { if (k++ % 40 === 3) { m = mem = i = null; collect(); } } } }), f = i.exports.f, wait = i.exports.wait, grow = i.exports.grow;
    if (kind === 'wait') { m = mem = i = null; collect(); postMessage('ready'); postMessage('woke ' + wait(0)); return; }
    if (kind === 'forever') { postMessage('ready'); for (;;) f(100000); }
    if (kind === 'grow') { m = mem = i = null; for (let j = 0; j < 8; j++) { grow(1); collect(); } postMessage('grew'); return; }
    if (kind === 'compile') { const b = n; m = new WebAssembly.Module(b); postMessage(m); m = null; collect(); postMessage('made'); return; }
    postMessage(f(50)); };`;
  const start = (data) => { const w = new Worker(body, { type: 'string' }); w.postMessage(data); return w; };
  { let m = new WebAssembly.Module(make(3)), mem = new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }); new Int32Array(mem.buffer).fill(2); const w = [1, 2, 3].map(() => start({ m, mem })); m = mem = null; collect(); print('three', w.map((x) => x.getMessage()).join()); for (const x of w) x.terminate(); collect(); }
  { let mem = new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }), a = new Int32Array(mem.buffer), w = start({ m: new WebAssembly.Module(make(4)), mem, kind: 'wait' }); mem = null; collect(); print(w.getMessage()); let woken = 0; while (!woken) woken = Atomics.notify(a, 4); a = null; collect(); print(w.getMessage()); w.terminate(); w = null; collect(); }
  { let mem = new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }), w = start({ m: new WebAssembly.Module(make(5)), mem, kind: 'grow' }), b = mem.buffer; mem = null; collect(); print(w.getMessage(), b.byteLength); b = null; collect(); w.terminate(); }
  for (let n = 0; n < 8; n++) { let mem = new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }), w = start({ m: new WebAssembly.Module(make(20 + n, 40)), mem, kind: 'forever' }); mem = null; print('forever', w.getMessage()); if (n % 2) w.terminate(); else w.terminateAndWait(); w = null; collect(); }
  { let w = [], l = []; for (let n = 0; n < 4; n++) w.push(start({ m: new WebAssembly.Module(make(6)), mem: new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }), kind: 'compile', n: make(50 + n, 200) })); for (const x of w) l.push(x.getMessage()); for (const x of w) { print(x.getMessage()); x.terminate(); } w = null; collect();
    print('modules', l.map((m) => new WebAssembly.Instance(m, { m: { cb() { }, mem: new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }) } }).exports.f(3)).join()); }
  // Compilations nobody waits for; one whose bytes go, one of the same bytes twice.
  { let n = 0; for (let k = 0; k < 30; k++) { WebAssembly.compile(make(100 + k % 7, 60)).then(() => n++); if (k % 5 === 0) collect(); } collect(); print('compiled', await later(() => n === 30)); }
  { let done = []; const ok = new WeakRef({}); for (let k = 0; k < 20; k++) { const bytes = make(200 + k, 30), cut = bytes.slice(0, bytes.length - 40);
      (k % 4 === 0 ? WebAssembly.compileStreaming(new Promise(() => {})) : k % 4 === 1 ? WebAssembly.compileStreaming(bytes) : k % 4 === 2 ? WebAssembly.compileStreaming(cut) : WebAssembly.compileStreaming(Promise.reject(new Error('gone')))).then((m) => done.push(WebAssembly.Module.exports(m).length), (e) => done.push(e.name)); if (k % 3 === 0) collect(); }
    print('streams', await later(() => done.length === 15), done.sort().join()); }
  { let l = []; for (let k = 0; k < 12; k++) WebAssembly.instantiateStreaming(make(300 + k, 50), { get m() { collect(); return { cb() { collect(); }, mem: new WebAssembly.Memory({ initial: 1, maximum: 40, shared: true }) }; } }).then(({ module, instance }) => { module = null; collect(); l.push(instance.exports.f(2)); }); print('instances', await later(() => l.length === 12), l.sort().join()); }
  print('end'); quit();
}).catch((e) => { print('FAILED', e?.stack ?? e); });
