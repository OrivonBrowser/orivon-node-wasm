function fib(n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
function three(a, b, c) { return a + b - c | 0; }
globalThis.run = () => { let s = fib(27); for (let i = 0; i < 300000; i++) s = three(s, i, 7); return s; };
