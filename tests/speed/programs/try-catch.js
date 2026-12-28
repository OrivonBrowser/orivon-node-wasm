class Mine extends Error {}
function maybe(i) { if (i % 50 === 0) throw new Mine('no ' + i); return i; }
function clean(i) { try { return maybe(i); } finally { i++; } }
globalThis.run = () => { let s = 0; for (let i = 0; i < 100000; i++) { try { s = s + clean(i) | 0; } catch (e) { if (!(e instanceof Mine)) throw e; s++; } } return s; };
