// Limit: 240
// Atomic loads, stores and what reads and writes at once: in a memory of one's own and in one that threads share, of 32-bit and of 64-bit addresses.
import('./mem.mjs').then(({ askMemory, memOps }) => { const l = memOps((n) => /atomic/.test(n)); askMemory(l.filter((_, i) => i % 2 === 0), { shared: true }); askMemory(l.filter((_, i) => i % 2)); askMemory(l.filter((_, i) => i % 3 === 0), { kind: 'i64' }); askMemory(l.filter((_, i) => i % 3 === 1), { kind: 'i64', shared: true }); });
