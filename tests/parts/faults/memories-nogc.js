// 300 memories of 64 MB, each dropped at once, the event loop turning between them: nogc.
// Flags: --expose-gc
// Tiers: default
let i = 0; const how = 'nogc', max = how === 'grow' ? 2000 : 1000;
const f = () => { try { const m = new WebAssembly.Memory({ initial: 1000, maximum: max }); if (how === 'grow') m.grow(1); } catch (e) { return print('ended at', i, String(e)); } if (how !== 'nogc') gc(); if (++i < 300) setTimeout(f, 0); else print(new ArrayBuffer(1e7).byteLength, '300 made'); }; f();
