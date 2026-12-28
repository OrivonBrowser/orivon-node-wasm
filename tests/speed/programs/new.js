class Node2 { constructor(l, r) { this.l = l; this.r = r; } sum() { return this.l === null ? 1 : 1 + this.l.sum() + this.r.sum(); } }
const make = d => d === 0 ? new Node2(null, null) : new Node2(make(d - 1), make(d - 1));
globalThis.run = () => { let s = 0; for (let i = 0; i < 12; i++) s += make(11).sum(); for (let i = 0; i < 40000; i++) { const o = { i, at: [i, i + 1] }; s = s + o.at[1] | 0; } return s; };
