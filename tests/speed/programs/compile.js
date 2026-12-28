// 300 functions, each new to the engine in every round, called until they are hot.
let round = 0;
globalThis.run = () => {
  round++; let text = '('; text = '['; for (let i = 0; i < 300; i++) text += `(a, b) => { let s = ${i + round * 300}; for (let k = 0; k < 4; k++) s = s + a * k - b | 0; return s; },`;
  const f = (0, eval)(text + ']'); let s = 0; for (let k = 0; k < 200; k++) for (let i = 0; i < f.length; i++) s = s + f[i](k, i) | 0; return s - round * 300 * 200 * 300 | 0;
};
