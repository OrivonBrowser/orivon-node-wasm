// What the engine of a page gives, for engine-probe.sh to ask in Orivon's tab and in the page of ../tab-engine/electron-main.cjs: the same answers, or what other engines' runs say does not hold for a visitor.
const leb = (n) => { const out = []; do { out.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return out; }
const sec = (id, ...b) => [id, ...leb(b.length), ...b], mod = (...s) => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...s.flat()]);
// load(i32): i32 of a memory of one page; deep(): calls itself until the end of the stack, counting in memory.
const small = mod(sec(1, 2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 0, 0), sec(3, 2, 0, 1), sec(5, 1, 0, 1), sec(7, 3, 1, 108, 0, 0, 1, 100, 0, 1, 1, 109, 2, 0), sec(10, 2, 7, 0, 0x20, 0, 0x28, 2, 0, 0x0b, 17, 0, 0x41, 0, 0x41, 0, 0x28, 2, 0, 0x41, 1, 0x6a, 0x36, 2, 0, 0x10, 1, 0x0b));
const probe = `(${(() => {
  const r = {}, say = (f) => { try { return f() } catch (e) { return e.name + ': ' + e.message } }
  let depth = 0; const js = () => { depth++; js() }
  for (let i = 0; i < 30; i++) { depth = 0; try { js() } catch (e) { r.jsEnds = e.message } } r.jsDepth = depth // once its compilers have done with it
  const { l, d, m } = new WebAssembly.Instance(new WebAssembly.Module(SMALL)).exports
  r.pastTheEnd = say(() => l(65533)); r.farPastTheEnd = say(() => l(-4)); say(d); r.wasmDepth = new Int32Array(m.buffer)[0]
  r.shared = say(() => { const s = new WebAssembly.Memory({ initial: 1, maximum: 65536, shared: true }); return s.buffer instanceof SharedArrayBuffer })
  if (typeof document === 'undefined') { const held = []; r.memoriesOf4GiBReserved = say(() => { for (let i = 0; i < 400; i++) { try { held.push(new WebAssembly.Memory({ initial: 1, maximum: 65536, shared: true })) } catch (e) { return i + ' then ' + e.message } } return 'over 400' }) }
  r.names = Object.getOwnPropertyNames(WebAssembly).sort().join(); r.fromAsync = typeof Array.fromAsync; r.waitAsync = typeof Atomics.waitAsync
  r.cores = navigator.hardwareConcurrency; r.isolated = globalThis.crossOriginIsolated; r.agent = navigator.userAgent.replace(/ Electron\S*|(\/152)\S*/g, '$1')
  r.stackTraceLimit = Error.stackTraceLimit
  return r
}).toString().replace('SMALL', `new Uint8Array([${small}])`)})()`;
const inWorker = () => new Promise((done) => { const w = new Worker(URL.createObjectURL(new Blob([`postMessage(${probe})`], { type: 'text/javascript' }))); w.onmessage = ({ data }) => { w.terminate(); done(data); }; w.onerror = (e) => done('error ' + e.message); setTimeout(done, 20000, 'nothing in 20 s'); });
const nested = () => new Promise((done) => { const src = URL.createObjectURL(new Blob([`postMessage(${probe})`], { type: 'text/javascript' })); const w = new Worker(URL.createObjectURL(new Blob([`const w = new Worker('${src}'); w.onmessage = ({ data }) => postMessage(data); w.onerror = (e) => postMessage('error ' + e.message)`], { type: 'text/javascript' }))); w.onmessage = ({ data }) => { w.terminate(); done(data); }; w.onerror = (e) => done('error ' + e.message); setTimeout(done, 20000, 'nothing in 20 s'); });
// The most one page holds: shared memories written to, in pieces of 256 MiB, until one cannot be made or grown. Only where it is asked for (MOST = true).
const most = () => { const held = []; let mib = 0; try { for (;;) { const m = new WebAssembly.Memory({ initial: 4096, maximum: 65536, shared: true }); held.push(m); const b = new Uint8Array(m.buffer); for (let i = 0; i < b.length; i += 65536) b[i] = 1; mib += 256; if (mib >= LIMIT) break; } } catch (e) { return `${mib} MiB, then ${e.message}`; } return `${mib} MiB and more`; };
return JSON.stringify({ page: (0, eval)(probe), worker: await inWorker(), nested: await nested(), ...(MOST ? { most: most() } : {}) });
