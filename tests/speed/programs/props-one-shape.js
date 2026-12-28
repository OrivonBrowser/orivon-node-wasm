class P { constructor(x, y) { this.x = x; this.y = y; this.next = null; this.id = 1; } }
globalThis.run = () => {
  let head = null; for (let i = 0; i < 1000; i++) { const p = new P(i, i * 2); p.next = head; head = p; }
  let s = 0;
  for (let k = 0; k < 1000; k++) for (let p = head; p !== null; p = p.next) { s = s + p.x + p.y | 0; p.id = s; }
  return s;
};
