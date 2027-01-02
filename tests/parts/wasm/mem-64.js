// Limit: 240
// The same in a memory of 64-bit addresses.
import('./mem.mjs').then(({ askMemory, memOps }) => { askMemory(memOps((n) => !/atomic/.test(n)), { kind: 'i64' }); askMemory(memOps((n) => /^(i32|f64|v128)\.(load|store)(8_u|64_splat|8_lane)?$/.test(n)), { kind: 'i64', second: true }); });
