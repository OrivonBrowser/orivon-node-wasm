// 4,000 calls of WebAssembly that wait at once, three times.
// Tiers: default
const b = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, 7, 1, 1, 109, 1, 102, 0, 0, 3, 2, 1, 0, 7, 5, 1, 1, 103, 0, 1, 10, 6, 1, 4, 0, 0x10, 0, 0x0b]);
(async () => { for (let k = 0; k < 3; k++) { let go; const p = new Promise((r) => { go = r; }); const { g } = new WebAssembly.Instance(new WebAssembly.Module(b), { m: { f: new WebAssembly.Suspending(() => p) } }).exports, f = WebAssembly.promising(g), all = [];
  try { for (let n = 0; n < 4000; n++) all.push(f()); } catch (e) { print(e.name); } print('waiting', all.length); go(); print('done', (await Promise.all(all)).length); await new Promise((r) => setTimeout(r, 0)); } })();
