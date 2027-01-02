// Tiers: default
// Limit: 240
// Modules of 4 MB, each another and dropped at once, the event loop turning after each: more of them than 4 GB hold.
let i = 0; const size = 4 << 20, b = new Uint8Array(13 + size); b.set([0, 97, 115, 109, 1, 0, 0, 0, 0]); { let n = size; for (let j = 0; j < 4; j++) { b[9 + j] = n & 127 | (j < 3 ? 128 : 0); n >>= 7; } b[13] = 1; b[14] = 65; }
const f = () => { try { b[100] = i; b[101] = i >> 8; new WebAssembly.Module(b); } catch (e) { return print('ended at', i, String(e).slice(0, 200)); } if (++i < 1500) setTimeout(f, 0); else print('made', i); }; f();
