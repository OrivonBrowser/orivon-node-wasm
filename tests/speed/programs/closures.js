const adder = n => x => x + n | 0;
const compose = (...f) => x => { for (let i = 0; i < f.length; i++) x = f[i](x); return x; };
function counter() { let n = 0; return { up: () => ++n, down: () => --n, value: () => n }; }
globalThis.run = () => {
  const f = compose(adder(1), adder(2), x => x ^ 5, adder(-3)); let s = 0;
  for (let i = 0; i < 100000; i++) s = s + f(i) | 0;
  for (let i = 0; i < 50000; i++) { const c = counter(); c.up(); c.up(); c.down(); s = s + c.value() | 0; }
  return s;
};
