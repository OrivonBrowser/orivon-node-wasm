// A large function that goes to the engine in parts, whose blocks and arms with a result end in code that is never reached, and code there that takes operands nothing left.
const u = (n) => n < 128 ? [n] : [n & 127 | 128, ...u(n >>> 7)], sec = (id, l) => { const b = [...u(l.length), ...l.flat()]; return [id, ...u(b.length), ...b]; };
const DEAD = { nothing: [], drop: [0x1a], sum: [0x6a, 0x1a], set: [0x21, 2], branch: [0x0d, 0], select: [0x1b, 0x1a] };
// Something that is there to be cut: conditions one after another.
const many = (n) => Array.from({ length: n }, (_, i) => [0x20, 0, 0x41, i & 63, 0x71, 0x04, 0x40, 0x20, 1, 0x41, i & 63, 0x6a, 0x21, 1, 0x0b]).flat();
const all = [];
for (const [name, dead] of Object.entries(DEAD)) for (const n of [...Array(48).keys(), 1600, 3500]) {
  const l = []; const block = [0x02, 0x7f, ...many(n), 0x20, 1, 0x0c, 0, ...dead, 0x0b], both = [0x20, 0, 0x04, 0x7f, ...many(n), 0x20, 1, 0x0c, 0, ...dead, 0x05, ...many(n), 0x41, 5, 0x0c, 0, ...dead, 0x0b];
  const body = [0, ...block, 0x21, 1, ...both, 0x20, 1, 0x6a, 0x0b].slice(1), code = [1, 1, 0x7f, ...body];
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, [[0x60, 2, 0x7f, 0x7f, 1, 0x7f]]), ...sec(3, [[0]]), ...sec(7, [[1, 102, 0, 0]]), ...sec(10, [[...u(code.length), ...code]])]);
  try { const { f } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports; for (const a of [0, 1, 5, 63, -1]) l.push(f(a, 100)); } catch (e) { l.push(e.name + ': ' + e.message.slice(0, 90)); }
  all.push(...l); if (n > 46) { print(name, n, l.join(), all.length, all.reduce((a, b) => a * 31 + b | 0, 0)); all.length = 0; }
}
