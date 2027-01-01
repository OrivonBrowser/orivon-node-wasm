// Flags: --allow-natives-syntax --expose-gc --harmony-struct --shared-string-table
// What made code hands to another thread without a lock: to the marker, to a compiler at work, to a Worker. On a processor that orders memory weakly the other thread may see the address of an object before what lies in it.
//   d8 [flags] publish.js -- [how much, 10]
const MUCH = +(arguments[0] ?? 10); let failed = 0;
const check = (what, bad) => { if (bad) failed++; print(`${bad ? 'BAD ' : 'ok  '} ${what}${bad ? ': ' + bad : ''}`); };
const worker = (source, data) => { const w = new Worker(source, { type: 'string' }); w.postMessage(data); return w; };

{ // Shared structs, arrays and strings that go to other Workers by a plain store, and by an atomic one.
  const Box = new SharedStructType(['at', 'done']), source = `onmessage = ({ data: { box, array, mode, me, rounds } }) => { let bad = 0; const T = new SharedStructType(['a', 'b', 'c', 'd', 'e']);
    if (me === 0) { for (let i = 1; i <= rounds; i++) { const o = new T(); o.a = i; o.b = i + 0.5; o.c = 's' + i; o.e = array; o.d = i; const l = new SharedArray(4); l[0] = i; l[3] = o; if (mode === 'plain') { box.at = o; array[i & 7] = l; } else { Atomics.store(box, 'at', o); Atomics.store(array, i & 7, l); } } Atomics.store(box, 'done', true); }
    else { let n = 0, last = 0; do { for (let k = 0; k < 200; k++) { const o = mode === 'plain' ? box.at : Atomics.load(box, 'at'); if (o) { n++; const { a, b, c, d, e } = o; if (mode === 'atomic' && !(a === d && b === a + 0.5 && c === 's' + a && e === array)) bad++; if (!(a === undefined || a > 0) || !(c === undefined || c.length > 1)) bad++; if (mode === 'atomic') { if (a < last) bad++; last = a; } }
      const l = mode === 'plain' ? array[k & 7] : Atomics.load(array, k & 7); if (l && l.length !== 4) bad++; if (l && mode === 'atomic' && l[3].a !== l[0]) bad++; } } while (!Atomics.load(box, 'done')); }
    postMessage(bad); };`;
  for (const mode of ['plain', 'atomic']) { const box = new Box(), array = new SharedArray(8), ws = [0, 1, 2].map((me) => worker(source, { box, array, mode, me, rounds: 3000 * MUCH })); let bad = 0; for (const w of ws) bad += w.getMessage(); for (const w of ws) w.terminate(); check(`shared objects, ${mode} stores`, bad); } }

{ // The same names made, flattened and made internal in several threads at once.
  const source = `onmessage = ({ data: { box, me, rounds } }) => { let h = 0; const o = {}; for (let i = 0; i < rounds; i++) { let s = 'name' + (i % 500); s += '-' + (i >> 9); o[s] = i; box['k' + me] = s; const t = box['k' + (me + 1) % 3]; if (t && !/^name\\d+-\\d+$/.test(t)) h++; if (t && o[t] !== undefined && typeof o[t] !== 'number') h++; if (i % 2000 === 0) for (const k in o) delete o[k]; } postMessage(h); };`;
  const Box = new SharedStructType(['k0', 'k1', 'k2']), box = new Box(), ws = [0, 1, 2].map((me) => worker(source, { box, me, rounds: 5000 * MUCH })); let bad = 0; for (const w of ws) bad += w.getMessage(); for (const w of ws) w.terminate(); check('strings of a shared table', bad); }

{ // Trees made by hot code while the collector marks beside it: what is hung into an old object is new.
  class Node { constructor(k, l, r) { this.k = k; this.l = l; this.r = r; this.d = k + 0.5; } }
  const make = (d, k) => d === 0 ? new Node(k, null, null) : new Node(k, make(d - 1, 2 * k), make(d - 1, 2 * k + 1)), sum = (n) => n === null ? 0 : (n.d === n.k + 0.5 ? 0 : 1e9) + 1 + sum(n.l) + sum(n.r), roots = Array.from({ length: 64 }, () => make(9, 1)); gc(); let bad = 0;
  for (let i = 0; i < 200 * MUCH; i++) { const at = (i * 7) % 64, n = make(9, 1), o = roots[at]; o.l = n.l; o.r = n; n.l = { k: 1, d: 1.5, l: null, r: [i, i + 1, new Node(3, null, null)][2] }; if (sum(o) !== 1 + 511 + 1 + 2 + 511) bad++; if (i % 8 === 7) roots[at] = make(9, 1); }
  let all = 0; for (const r of roots) all += sum(r) >= 1023 ? 0 : 1; check('objects under the marker', bad + all); }

{ // Shapes, elements and closures that change while a compiler reads them.
  let bad = 0; for (let i = 0; i < 30 * MUCH; i++) { const f = new Function('o', 'a', 'g', `let t = ${i}; for (let i = 0; i < 300; i++) t += o.x + a[i & 3] + g(i); return t`), o = { x: 1 }, a = [1, 2, 3, 4], g = (v) => v; %PrepareFunctionForOptimization(f); f(o, a, g); f(o, a, g); %OptimizeFunctionOnNextCall(f, 'concurrent');
    let want = f(o, a, g); if (want !== i + 300 + 750 + 44850) bad++; o['p' + i] = i; a.push(1.5); a[0] = 1.5; o.x = 2.5; const b = { x: i % 2 ? 's' : 3, y: { z: i } }; Object.defineProperty(o, 'q', { get() { return 1; }, configurable: true }); a[9] = 5; a[1] = i % 3 ? 2 : 2.5;
    want = i; for (let k = 0; k < 300; k++) want += o.x + a[k & 3] + k; if (f(o, a, g) !== want) bad++; if (typeof f(b, a, (v) => v * 2) !== (i % 2 ? 'string' : 'number')) bad++; }
  check('shapes under the compiler', bad); }

{ // One module in several threads, whose functions are compiled as they are first called, and again when they are hot.
  const leb = (n) => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; }, sec = (id, b) => [id, ...leb(b.length), ...b], vec = (l) => [...leb(l.length), ...l.flat()], N = 400;
  const body = (i) => { const c = i + 1 < N && i % 40 !== 39 ? [0x20, 0, 0x10, ...leb(i + 1)] : [0x20, 0], b = [0, ...c, 0x41, i & 63, 0x6a, 0x41, 3, 0x6c, 0x20, 0, 0x73, 11]; return [...leb(b.length), ...b]; };
  const bytes = (salt) => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 127, 1, 127]), ...sec(3, vec(Array.from({ length: N }, () => [0]))), ...sec(4, [1, 0x70, 0, ...leb(N)]), ...sec(7, vec(Array.from({ length: N }, (_, i) => { const n = [...('f' + i)].map((c) => c.charCodeAt(0)); return [n.length, ...n, 0, ...leb(i)]; }))), ...sec(10, vec(Array.from({ length: N }, (_, i) => body(i)))), ...sec(0, [1, 120, salt])]);
  const source = `onmessage = ({ data: { module, go, me } }) => { const M = new Int32Array(go), x = new WebAssembly.Instance(module).exports; Atomics.add(M, 1, 1); while (Atomics.load(M, 0) === 0); let h = 0; for (let r = 0; r < 60; r++) for (let i = 0; i < ${N}; i++) h = Math.imul(h ^ x['f' + (i * (me + 1) * 7 + r) % ${N}](r), 31); let t = 0; for (let i = 0; i < ${N}; i++) t = t * 31 + x['f' + i](5) | 0; postMessage(t); };`; let bad = 0;
  const want = (() => { let t = 0; const f = (i, v) => ((i + 1 < N && i % 40 !== 39 ? f(i + 1, v) : v) + (i & 63)) * 3 ^ v | 0; for (let i = 0; i < N; i++) t = t * 31 + f(i, 5) | 0; return t; })();
  for (let k = 0; k < 2 * MUCH; k++) { const go = new SharedArrayBuffer(8), M = new Int32Array(go), module = new WebAssembly.Module(bytes(k)), ws = [0, 1, 2].map((me) => worker(source, { module, go, me })); while (Atomics.load(M, 1) < 3); Atomics.store(M, 0, 1); for (const w of ws) if (w.getMessage() !== want) bad++; for (const w of ws) w.terminate(); }
  check('code of WebAssembly in several threads', bad); }

{ // A memory that one thread makes larger and all read, as soon as they are told, by an atomic store.
  const source = `onmessage = ({ data: { memory, module, me } }) => { const x = new WebAssembly.Instance(module, { e: { m: memory } }).exports; let bad = 0; for (let n = 2; n <= 60; n++) { if (me === 0) { x.grow(1); x.put(n * 65536 - 4, n); x.say(0, n); } else { while (x.ask(0) < n); try { if (x.get(n * 65536 - 4) !== n) bad++; } catch (e) { bad++; } x.add(4, 1); } if (me === 0) while (x.ask(4) < 2 * (n - 1)); } postMessage(bad); };`;
  const b = (...c) => [c.length + 2, 0, ...c, 11], code = [b(0x20, 0, 0x40, 0), b(0x20, 0, 0x20, 1, 0x36, 2, 0), b(0x20, 0, 0x20, 1, 0xfe, 0x17, 2, 0), b(0x20, 0, 0xfe, 0x10, 2, 0), b(0x20, 0, 0x28, 2, 0), b(0x3f, 0), b(0x20, 0, 0x20, 1, 0xfe, 0x1e, 2, 0)], names = ['grow', 'put', 'say', 'ask', 'get', 'size', 'add'], t = [0, 1, 1, 0, 0, 2, 3], s = (id, l) => [id, l.flat().length + 1, l.length, ...l.flat()];
  const module = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...s(1, [[0x60, 1, 127, 1, 127], [0x60, 2, 127, 127, 0], [0x60, 0, 1, 127], [0x60, 2, 127, 127, 1, 127]]), ...s(2, [[1, 101, 1, 109, 2, 3, 1, 60]]), ...s(3, t.map((i) => [i])), ...s(7, names.map((n, i) => [n.length, ...[...n].map((c) => c.charCodeAt(0)), 0, i])), ...s(10, code)])); let bad = 0;
  for (let k = 0; k < MUCH; k++) { const memory = new WebAssembly.Memory({ initial: 1, maximum: 60, shared: true }), ws = [0, 1, 2].map((me) => worker(source, { memory, module, me })); for (const w of ws) bad += w.getMessage(); for (const w of ws) w.terminate(); } check('a memory that grows', bad); }
print(failed ? `${failed} FAILED` : 'all ok'); if (failed) quit(1);
