// Flags: --expose-gc
// Memories made resizable where little room is left in the program: each still grows by what it asked for, if that much is there.
const hold = []; const chunk = 40 << 20;
let full = false; while (!full && hold.length < 110) { try { hold.push(new ArrayBuffer(chunk)); } catch (e) { full = true; } }
hold.length -= 4; gc(); gc();
const out = [];
for (let i = 0; i < 2; i++) { const m = new WebAssembly.Memory({ initial: 1, maximum: 65536 }); m.toResizableBuffer(); let a; try { a = m.grow(100); m.buffer.resize(200 * 65536); new Uint8Array(m.buffer)[200 * 65536 - 1] = 5; } catch (e) { a = e.message; } out.push(a, m.buffer.byteLength); hold.push(m); }
print(out.join());

