const o = { a: 1, b: 2, c: [1, 2, 3] };
globalThis.run = () => {
  let s = 0;
  for (let i = 0; i < 40000; i++) { s = s + Math.floor(i / 3) + Math.max(i, 7) + Math.sqrt(i) | 0; if (Array.isArray(o.c)) s++; if (Object.prototype.hasOwnProperty.call(o, 'b')) s++; s = s + String.fromCharCode(65 + i % 26).charCodeAt(0) + Number(String(i & 1023)) + parseInt('12', 10) | 0; }
  for (let i = 0; i < 5000; i++) { s = s + Object.keys(o).length + Object.entries(o).length + Object.assign({}, o).b | 0; }
  return s;
};
