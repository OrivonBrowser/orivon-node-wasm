// One thread makes a shared memory larger, stores in what is new and says so in a word that another thread reads in a loop: that one finds it.
const u = n => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const s32 = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const cat = (...l) => { let n = 0; for (const a of l) n += a.length; const o = new Uint8Array(n); n = 0; for (const a of l) { o.set(a, n); n += a.length; } return o; };
const rep = (n, a) => { const o = new Uint8Array(n * a.length); for (let i = 0; i < n; i++) o.set(a, i * a.length); return o; };
const T = { i: 0x7f, l: 0x7e, f: 0x7d, d: 0x7c, v: 0x7b, r: 0x6f, F: 0x70 };
const sec = (id, b) => cat([id], u(b.length), b), str = s => [s.length, ...[...s].map(c => c.charCodeAt())];
const ty = ([p, r]) => cat([0x60], u(p.length), [...p].map(c => T[c]), u(r.length), [...r].map(c => T[c]));
// types [[params, results]], imports [bytes], funcs [[type, body]], extra between functions and exports (table 4, memory 5, tag 13, global 6), after: element section
const mod = (types, funcs, exp, extra = [], imports = [], after = []) => cat([0, 97, 115, 109, 1, 0, 0, 0], sec(1, cat(u(types.length), ...types.map(ty))),
  imports.length ? sec(2, cat(u(imports.length), ...imports)) : [], sec(3, cat(u(funcs.length), ...funcs.map(f => u(f[0])))), extra,
  sec(7, cat(u(exp.length), ...exp.map(([n, i, k = 0]) => cat(str(n), [k], u(i))))), after, sec(10, cat(u(funcs.length), ...funcs.map(f => cat(u(f[1].length), f[1])))));
const inst = (b, i) => new WebAssembly.Instance(new WebAssembly.Module(b), i).exports;
const says = (n, g) => { let r; try { r = g(); } catch (e) { r = e.constructor.name + ': ' + e.message.slice(0, 80); } print(n, r); };
// A loop reads its memory while another thread makes it larger: what is new is there once the loop sees the word that says so, and memory.size says it at last.
const MEM = cat(str('m'), str('m'), [2, 3, 1, 100]);
const t = [['i', 'i'], ['ii', 'i'], ['', 'i']];
// 0: wait(at): until the word at 0 is `at`, then the word at at * 65536 - 4. 1: until memory.size is n, counting. 2: grow by one, store what is there in the new page's last word, then the number of pages at 0
const loadAt0 = [0x41, 0, 0xfe, 0x10, 2, 0];
const wait = [0, 0x03, 0x40, ...loadAt0, 0x20, 0, 0x48, 0x0d, 0, 0x0b, 0x20, 0, 0x41, 0x80, 0x80, 4, 0x6c, 0x41, 4, 0x6b, 0x28, 2, 0, 0x0b];
const size = [0, 0x03, 0x40, 0x3f, 0, 0x20, 0, 0x48, 0x0d, 0, 0x0b, 0x3f, 0, 0x0b];
const grow = [1, 1, 0x7f, 0x41, 1, 0x40, 0, 0x41, 1, 0x6a, 0x22, 0, 0x41, 0x80, 0x80, 4, 0x6c, 0x41, 4, 0x6b, 0x20, 0, 0x41, 7, 0x6c, 0xfe, 0x17, 2, 0, 0x41, 0, 0x20, 0, 0xfe, 0x17, 2, 0, 0x20, 0, 0x0b];
const bytes = mod(t, [[0, wait], [0, size], [2, grow]], [['wait', 0], ['size', 1], ['grow', 2]], [], [MEM]);
const memory = new WebAssembly.Memory({ initial: 1, maximum: 100, shared: true });
const module = new WebAssembly.Module(bytes);
const w = new Worker(`onmessage = (e) => { const { memory, module, what, n } = e.data ?? e; const x = new WebAssembly.Instance(module, { m: { m: memory } }).exports; const o = []; try { for (let i = 2; i <= n; i++) { const r = x[what](i); if (r !== (what === 'wait' ? i * 7 : r)) o.push(i, r); if (what === 'size' && r < i) o.push(i, r); } } catch (e) { o.push(String(e)); } postMessage(JSON.stringify(o)); }`, { type: 'string' });
const x = new WebAssembly.Instance(module, { m: { m: memory } }).exports, start = Date.now();
const pause = () => { const t = Date.now(); while (Date.now() - t < 5); };
w.postMessage({ memory, module, what: 'wait', n: 50 }); while (Date.now() - start < 300); for (let i = 2; i <= 50; i++) { x.grow(); pause(); }
print('wait', w.getMessage());
w.postMessage({ memory, module, what: 'size', n: 90 }); for (let i = 51; i <= 90; i++) { x.grow(); pause(); }
print('size', w.getMessage()); w.terminate();
