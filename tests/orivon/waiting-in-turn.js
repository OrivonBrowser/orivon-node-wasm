// d8 waiting-in-turn.js -- N: N calls of WebAssembly that wait for a promise, one after another.
const N = +arguments[0], b = Uint8Array.from([0,97,115,109,1,0,0,0, 1,4,1,0x60,0,0, 2,7,1,1,109,1,102,0,0, 3,2,1,0, 7,5,1,1,103,0,1, 10,6,1,4,0,0x10,0,0x0b]);
const { g } = new WebAssembly.Instance(new WebAssembly.Module(b), { m: { f: new WebAssembly.Suspending(async () => {}) } }).exports, f = WebAssembly.promising(g);
(async () => { for (let i = 1; i <= N; i++) { await f(); if (i % 5000 === 0) { print(i); await new Promise((r) => setTimeout(r, 0)); } } print('done'); })();
