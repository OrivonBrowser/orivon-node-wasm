// d8 waiting.js -- N: N calls of WebAssembly that wait for a promise at once.
const N = +arguments[0];
const b = Uint8Array.from([0,97,115,109,1,0,0,0, 1,4,1,0x60,0,0, 2,7,1,1,109,1,102,0,0, 3,2,1,0, 7,5,1,1,103,0,1, 10,6,1,4,0,0x10,0,0x0b]);
let go; const p = new Promise((r) => { go = r });
const { g } = new WebAssembly.Instance(new WebAssembly.Module(b), { m: { f: new WebAssembly.Suspending(() => p) } }).exports;
const f = WebAssembly.promising(g); const all = [];
let n = 0; try { for (; n < N; n++) all.push(f()) } catch (e) { print(n, e.name, e.message) }
print('waiting', n); go(); Promise.all(all).then((r) => print('done', r.length));
