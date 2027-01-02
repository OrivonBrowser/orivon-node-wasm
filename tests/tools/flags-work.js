// The work of flags.sh: every tier makes code, deoptimises and makes it again, with WebAssembly and a regular expression.
const leb = (n) => { const o = []; do { let b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
const sec = (id, body) => [id, ...leb(body.length), ...body];
const code = [0, 0x20, 0]; for (let i = 0; i < 1500; i++) code.push(0x41, i & 63, 0x6a); code.push(0x0b);
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7f]), ...sec(3, [1, 0]), ...sec(7, [1, 1, 102, 0, 0]), ...sec(10, [1, ...leb(code.length), ...code])]);
const f = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.f;
function add(a, b) { return a + b; }
function work(n) { let s = 0, t = ''; for (let i = 0; i < n; i++) { s = add(s, f(i)) % 1000003; if (/^(\d+)7(?=\d*$)/.test('' + i)) t = add(t, 'x').slice(-5); try { if (i % 977 === 0) throw new Error('e' + i); } catch (e) { t = e.message; } } return s + ' ' + t; }
let out; for (let r = 0; r < 4; r++) out = work(20000);
print(add(1.5, 'x'), add(2n, 3n), out);
