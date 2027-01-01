// Five memories made resizable took the whole 4 GB.
const keep = []; for (let i = 0; i < 5; i++) { const m = new WebAssembly.Memory({ initial: 1, maximum: 65536 }); keep.push(m); print(m.toResizableBuffer().resizable, m.grow(1), m.buffer.byteLength); }
const l = []; for (let i = 0; i < 60; i++) l.push(new Uint8Array(1 << 20).fill(1)); print('60 MB'); for (let i = 0; i < 60; i++) l.push(Array.from({ length: 1 << 17 }, (_, k) => k + 0.5)); print('done', l.length);
