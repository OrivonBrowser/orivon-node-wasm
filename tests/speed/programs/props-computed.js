const names = Array.from({ length: 64 }, (_, i) => 'field' + i);
globalThis.run = () => {
  let s = 0;
  for (let k = 0; k < 300; k++) { const o = {}; for (let i = 0; i < 64; i++) o[names[i]] = i; for (let r = 0; r < 4; r++) for (let i = 0; i < 64; i++) s = s + o[names[i]] | 0; if ('field7' in o) delete o.field7; for (const n in o) s = s + o[n] | 0; }
  return s;
};
