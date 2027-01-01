// Flags: --expose-gc
// Tiers: default
// Modules of 40 MB that a program keeps. What one takes asks for a collection while its object is made: the object moves, and what it stands for has to stay.
const size = 40 << 20, bytes = new Uint8Array(15 + size), keep = [];
bytes.set([0, 97, 115, 109, 1, 0, 0, 0, 0, 0x82, 0x80, 0x80, 0x14, 1, 120]);
for (let i = 1; i <= 14; i++) { bytes[14 + size] = i; keep.push(new WebAssembly.Module(bytes)); }
for (let i = 0; i < 3; i++) gc();
print(keep.map((m) => { const s = WebAssembly.Module.customSections(m, 'x'); return s.length && new Uint8Array(s[0])[size - 1]; }).join());
print(keep.map((m) => Object.keys(new WebAssembly.Instance(m).exports).length).join());
