// Memories that threads share, each of a package that says 1 GB or more is the most it may need, one of them of 1 GB at its start: room is left for everything else.
const shared = (initial, maximum) => new WebAssembly.Memory({ initial, maximum, shared: true })
const kept = [shared(256, 32768), shared(16384, 65536), shared(256, 32768), shared(256, 32768)]
console.log(kept.map((one) => one.buffer.byteLength >> 16).join())
kept[0].grow(4096)
console.log(kept[0].buffer.byteLength >> 16)
const more = []
for (let i = 0; i < 90; i++) more.push(Buffer.alloc(8 << 20))
console.log(more.length)
