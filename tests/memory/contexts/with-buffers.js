// node [--max-old-space-size=<MB>] with-buffers.js <MB of a buffer, or 0> <contexts a turn> <turns> [MB alive in the heap]: contexts that hold a buffer each and are dropped, beside a heap that lives.
// Right is `done`. `5 40 40 600` ended with "Array buffer allocation failed" at turn 17 before 1705, `--max-old-space-size=14 ... 0 30 300` out of memory.
const vm = require('vm'); const [MB, per, turns, live] = process.argv.slice(2).map(Number); let i = 0, top = 0, heap = 0;
const keep = []; for (let k = 0; k < (live || 0) * 8; k++) keep.push(new Array(16384).fill(k));
(function step () { try { for (let j = 0; j < per; j++) { const c = vm.createContext({}); if (MB) { c.b = new ArrayBuffer(MB * 1048576); new Uint8Array(c.b).fill(1); } } } catch (e) { console.log('ended at turn', i, String(e)); process.exit(1); }
  top = Math.max(top, process.memoryUsage().arrayBuffers); heap = Math.max(heap, process.memoryUsage().heapUsed); if (++i < turns) setImmediate(step); else console.log('done', i, 'top', top >> 20, 'heap', heap >> 20, 'MB', keep.length); })();
