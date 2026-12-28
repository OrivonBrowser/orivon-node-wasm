// A module whose code one thread has made runs in others that come later: with a memory of their own, and with a shared one that grows under them.
d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');
function make(shared) {
  const b = new WasmModuleBuilder();
  if (shared) b.addImportedMemory('m', 'mem', 1, 50, 'shared'); else b.addMemory(1, 50);
  const f = b.addImport('m', 'f', kSig_i_i);
  const add = b.addFunction('add', kSig_i_i).addBody([kExprLocalGet, 0, kExprCallFunction, f, kExprI32Const, 1, kExprI32Add]);
  b.addFunction('run', kSig_i_i).addLocals(kWasmI32, 2).addBody([
    kExprLoop, kWasmVoid,
      kExprLocalGet, 1, kExprCallFunction, add.index, kExprLocalGet, 2, kExprI32Add, kExprLocalSet, 2,
      kExprI32Const, 0, kExprI32Const, 1, kAtomicPrefix, kExprI32AtomicAdd, 2, 8, kExprDrop,
      kExprLocalGet, 1, kExprI32Const, 1, kExprI32Add, kExprLocalTee, 1, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0,
    kExprEnd, kExprLocalGet, 2]).exportFunc();
  b.addFunction('at', kSig_i_i).addBody([kExprLocalGet, 0, kExprI32LoadMem, 2, 0]).exportFunc();
  b.addFunction('grow', kSig_i_i).addBody([kExprLocalGet, 0, kExprMemoryGrow, 0]).exportFunc();
  return new WebAssembly.Module(b.toBuffer());
}
const own = make(false), shared = make(true);
const mem = new WebAssembly.Memory({initial: 1, maximum: 50, shared: true});
const f = x => x * 2;
const a = new WebAssembly.Instance(own, {m: {f}}).exports, c = new WebAssembly.Instance(shared, {m: {f, mem}}).exports;
print('main', a.run(3000), a.at(8), c.run(3000), c.at(8));
const workers = [1, 2, 3].map(() => new Worker(function() {
  onmessage = ({data: {own, shared, mem}}) => {
    const f = x => x * 2;
    const a = new WebAssembly.Instance(own, {m: {f}}).exports, c = new WebAssembly.Instance(shared, {m: {f, mem}}).exports;
    const answer = [a.run(3000), a.at(8), c.run(20000), a.grow(2), a.at(65536 * 2)];
    c.grow(1);
    try { a.at(65536 * 3); } catch (e) { answer.push(e.message); }
    postMessage(answer.join(' '));
  };
}, {type: 'function'}));
for (const w of workers) w.postMessage({own, shared, mem});
for (const w of workers) { print('worker', w.getMessage()); w.terminate(); }
print('after', c.at(8), c.at(65536 * 4 - 4), c.grow(0));
