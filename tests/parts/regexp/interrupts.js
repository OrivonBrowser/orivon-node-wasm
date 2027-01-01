// Flags: --allow-natives-syntax --expose-gc
// Limit: 200
// Another thread asks this one to stop for a moment, again and again, in the middle of long matches: what grows a shared memory does. A match called from made code begins anew, one called from the runtime goes on. The heap is packed at times.
const w = new Worker(`onmessage = ({ data: [memory, flag] }) => { const f = new Int32Array(flag); Atomics.store(f, 0, 1); Atomics.notify(f, 0); let n = 0; while (Atomics.load(f, 1) === 0) { try { memory.grow(1); n++; } catch { memory.grow(0); } Atomics.wait(f, 1, 0, 1); } postMessage(n > 3); };`, { type: 'string' });
const memory = new WebAssembly.Memory({ initial: 1, maximum: 20000, shared: true }), flag = new SharedArrayBuffer(8), f = new Int32Array(flag); w.postMessage([memory, flag]); while (Atomics.load(f, 0) === 0) Atomics.wait(f, 0, 0, 10);
const two = (s) => ('\u4e2d' + s).slice(1), brief = (m) => m ? m.index + ':' + m.map((x) => x === undefined ? '-' : x.length > 20 ? x.length : x).join() : 'none', a = 'a'.repeat(22), ab = 'ab'.repeat(300);
for (let round = 0; round < 6; round++) for (const [name, make] of [['one', (s) => s], ['two', two], ['cut', (s) => ('(' + s + ')').slice(1, -1)], ['joined', (s) => s.slice(0, 20) + s.slice(20)]]) { const all = [];
  all.push(brief(new RegExp('(?:a|a)*b' + '|'.repeat(round & 1)).exec(make(a.slice(4))))); all.push(brief(/(?:(a)|(b))*c/.exec(make(ab)))); all.push(brief(/^(?:a+)+$/.exec(make(a.slice(3) + '!')))); all.push(make(ab + 'c').replace(/(a)(?=((?:a|b)*)c)/g, (m, g, h, at) => at % 100 ? '' : h.length + ',')); all.push(make(ab).match(/(?:a|b){40}(?=(?:a|b)*?$)/g).length); all.push(make(ab).split(/a(?=(?:a|b)*$)/).length); all.push(brief(/(?<=^(?:a|b)*)$/.exec(make(ab)))); all.push(brief(/(?:(?!(?:a|b)*c)(a|b))*$/.exec(make(ab.slice(0, 200)))));
  if (round % 3 === 2) gc(); print(name, all.join(' ')); }
Atomics.store(f, 1, 1); print(w.getMessage()); w.terminate();
