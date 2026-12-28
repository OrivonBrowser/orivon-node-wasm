// Flags: --allow-natives-syntax
// Every DataView access in each tier, aligned and not, both byte orders, the order constant and variable.
const buf = new ArrayBuffer(64), dv = new DataView(buf);
const kinds = [['Int8', 1], ['Uint8', 1], ['Int16', 2], ['Uint16', 2], ['Int32', 4], ['Uint32', 4], ['Float32', 4], ['Float64', 8], ['BigInt64', 8], ['BigUint64', 8]];
const values = [0, 1, -1, 127, 128, 255, 32767, 32768, 65535, 0x80000000, 0xffffffff, 1.5, -2.25, 3.4e38, 1e300, NaN, Infinity, -0, 0.1];
const tiers = [f => %OptimizeMaglevOnNextCall(f), f => %OptimizeFunctionOnNextCall(f)];
let out = [];
for (const [k] of kinds) for (const how of ['true', 'false', 'le', '']) {
  const big = k.startsWith('Big'), end = how ? ', ' + how : '';
  for (let t = -1; t < tiers.length; t++) {
    const get = new Function('dv', 'i', 'le', `return dv.get${k}(i${end})`), set = new Function('dv', 'i', 'v', 'le', `dv.set${k}(i, v${end})`);
    %PrepareFunctionForOptimization(get); %PrepareFunctionForOptimization(set);
    for (const le of [true, false]) { set(dv, 1, big ? 5n : 5, le); get(dv, 1, le); }
    if (t >= 0) { tiers[t](get); tiers[t](set); }
    let line = [];
    for (const le of [true, false]) for (const v of values) for (const at of [0, 3, 8]) {
      new Uint8Array(buf).fill(0);
      set(dv, at, big ? BigInt(Math.trunc(Number.isFinite(v) ? v % 1e15 : 7)) : v, le);
      line.push(String(get(dv, at, le)));
      if (v === v) line.push(new Uint8Array(buf, at, 8).join('')); // The bits of a NaN are nobody's promise.
    }
    out.push(k + ' ' + how + ' ' + line.join(','));
  }
}
let h = 0; const all = out.join('\n'); for (let i = 0; i < all.length; i++) h = (h * 31 + all.charCodeAt(i)) | 0;
for (let i = 0; i < out.length; i += 3) if (out[i] !== out[i + 1] || out[i] !== out[i + 2]) print('TIERS DIFFER ' + out[i].slice(0, 20));
print(out.length + ' ' + h);
