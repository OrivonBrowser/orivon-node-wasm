const all = Array.from({ length: 1000 }, (_, i) => { const o = {}; for (let k = 0; k < i % 40; k++) o['k' + k] = k; o.v = i; o.w = 1; return o; });
globalThis.run = () => { let s = 0; for (let k = 0; k < 200; k++) for (let i = 0; i < 1000; i++) { const o = all[i]; s = s + o.v + o.w | 0; o.v = i; } return s; };
