// Flags: --expose-gc
// Limit: 240
// A module of thousands of functions, whose direct code several threads write, each a share: helpers, types, handlers and the parts of large functions are numbered when all are written.
// The same module is made in the main thread and in Workers at the same time, while the heap is collected; every function answers, or says how it traps.
const source = () => {
  const leb = (n) => { const o = []; do { const b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
  const sleb = (n) => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
  const sec = (id, c) => [id, ...leb(c.length), ...c], vec = (l) => [...leb(l.length), ...l.flat()];
  const [A, B, S] = [[0x20, 0], [0x20, 1], [0x20, 2]], i32 = (n) => [0x41, ...sleb(n)], setS = [0x21, 2];
  // Types: 0 (i32 i32) -> i32, 1 (i32) -> (i32 i32), 2 (i32 i32) -> (), 3 (i32 i32 i32) -> (i32 i32).
  const make = (count, seed) => {
    const one = (k) => {
      const c = (k * 7919 + seed) | 1, before = (d) => leb(Math.max(0, k - d));
      switch (k % 9) {
        case 0: return [...A, ...i32(1023), 0x71, ...setS, 0x03, 0x40, ...S, 0x28, 2, ...leb(k * 4 % 4096), ...B, 0x6a, 0x21, 1, ...S, ...B, 0x36, 2, ...leb(k * 8 % 65536), ...S, ...i32(4), 0x6b, 0x22, 2, ...i32(0), 0x4a, 0x0d, 0, 0x0b, ...B];
        case 1: return [...A, ...B, ...i32(c), 0x73, 0x10, ...before(1), ...A, 0x10, ...before(5), ...B, 0x6a];
        case 2: return [...B, ...A, ...i32(k & 15), 0x73, ...A, ...i32(1023), 0x71, 0x11, 0, 0];
        case 3: return [...A, ...B, k & 1 ? 0x6d : 0x70, ...A, 0xb7, 0x44, 0, 0, 0, 0, 0, 0, 0xe0, 0x41, 0xa2, 0xaa, 0x6a];
        case 4: return [0x02, 3, 0x1f, 0x40, 1, 0, k & 1, 0, ...A, ...i32(k & 3), 0x71, 0x04, 0x40, ...A, ...B, ...i32(c), 0x73, 0x08, k & 1, 0x0b, 0x0b, ...i32(k), ...A, 0x0b, 0x6a];
        case 5: return [...A, ...i32(c), 0x6a, 0x02, 1, 0x22, 2, ...S, ...B, 0x73, 0x0b, 0x6c];
        case 6: return [...i32(0), 0x40, 0, ...A, 0xac, 0x42, ...sleb(c), 0x7e, 0x23, 0, 0x7c, 0x24, 0, 0x23, 0, 0xa7, ...B, 0x6a, 0x6a];
        case 7: { // Blocks and conditions, in some functions more than one function of the engine may have.
          const n = k % 1500 === 7 ? 6000 : k % 90 === 7 ? 300 : 12, b = [...A, ...setS];
          for (let i = 0; i < n; i++) b.push(...S, ...i32(i & 31), 0x76, ...i32(1), 0x71, 0x04, 0x40, ...S, ...i32((c + i) | 1), 0x6c, ...B, 0x6a, ...setS, 0x05, ...S, ...i32(i + 3), 0x73, ...setS, 0x0b);
          return [...b, ...S];
        }
        default: { // The last way out of a table of 16 is the only one that computes.
          const n = 16, b = [...A, ...setS]; for (let i = 0; i <= n; i++) b.push(0x02, 0x40);
          b.push(...A, ...i32(n - 1), 0x71, 0x0e, ...leb(n)); for (let i = 0; i <= n; i++) b.push(i); b.push(0x0b);
          for (let i = 0; i < n; i++) b.push(...S, ...i32(c + i), 0x6a, ...B, 0x73, ...setS, 0x0b);
          return [...b, ...S];
        }
      }
    };
    const bodies = []; for (let k = 0; k < count; k++) { const b = [1, 1, 0x7f, ...one(k), 0x0b]; bodies.push([...leb(b.length), ...b]); }
    const parts = [[0, 97, 115, 109, 1, 0, 0, 0], sec(1, vec([[0x60, 2, 0x7f, 0x7f, 1, 0x7f], [0x60, 1, 0x7f, 2, 0x7f, 0x7f], [0x60, 2, 0x7f, 0x7f, 0], [0x60, 0, 2, 0x7f, 0x7f]])), sec(3, vec(bodies.map(() => [0]))), sec(4, vec([[0x70, 0, ...leb(1024)], [0x70, 0, ...leb(1800)]])),
      sec(5, vec([[1, 1, 3]])), sec(13, vec([[0, 2], [0, 2]])), sec(6, vec([[0x7e, 1, 0x42, 5, 0x0b]])), sec(7, vec([[1, 116, 1, 1], [1, 103, 3, 0]])),
      sec(9, vec([[0, 0x41, 0, 0x0b, ...vec(Array.from({ length: 1000 }, (_, i) => leb(i * 9 + [0, 3, 6, 8][i & 3])))], [2, 1, 0x41, 0, 0x0b, 0, ...vec(Array.from({ length: 1800 }, (_, i) => leb(i * 5)))]]))];
    const code = vec(bodies); return { head: Uint8Array.from(parts.flat()), code: Uint8Array.from([10, ...leb(code.length)]), body: Uint8Array.from(code) };
  };
  const bytesOf = (count, seed) => { const { head, code, body } = make(count, seed), all = new Uint8Array(head.length + code.length + body.length); all.set(head); all.set(code, head.length); all.set(body, head.length + code.length); return all; };
  // Every function is asked through a table of its own module's, by index, and again after the memory was written by the others.
  const ask = (bytes, count) => {
    const wrap = new WebAssembly.Instance(new WebAssembly.Module(bytes)), { t, g } = wrap.exports; let hash = 0, traps = {};
    const take = (v) => { hash = Math.imul(hash ^ v, 0x01000193) + 7 | 0; };
    for (let round = 0; round < 3; round++) for (let i = 0; i < 1800; i++) {
      try { take(t.get(i)(i * 77 + round, round - 1)); } catch (e) { traps[e.message ?? 'thrown'] = (traps[e.message ?? 'thrown'] ?? 0) + 1; take(-1); }
    }
    return `${bytes.length} bytes ${hash >>> 0} ${g.value} ${JSON.stringify(traps)}`;
  };
  return { bytesOf, ask };
};
const { bytesOf, ask } = source(), COUNT = 9000;
const worker = (seed) => new Worker(`const { bytesOf, ask } = (${source})(); onmessage = ({ data }) => { const b = bytesOf(${COUNT}, data); postMessage('ready'); let r; for (let i = 0; i < 2; i++) r = ask(b, ${COUNT}); postMessage(r); };`, { type: 'string' });
const workers = [1, 2, 3].map((seed) => { const w = worker(); w.postMessage(seed); return w; }); for (const w of workers) w.getMessage();
for (let seed = 1; seed <= 4; seed++) { const b = bytesOf(COUNT, seed); gc({ type: 'minor' }); print(seed, ask(b, COUNT)); gc(); }
for (const w of workers) { print('worker', w.getMessage()); w.terminate(); }
