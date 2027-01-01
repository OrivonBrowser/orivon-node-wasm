// The same in the second memory of a module, and in one with no maximum.
import('./mem.mjs').then(({ askMemory, memOps }) => { askMemory(memOps((n) => !/atomic/.test(n)), { second: true }); askMemory(memOps((n) => /^(i32|f64|v128)\.(load|store)(8_u|64_splat|8_lane)?$/.test(n)), { max: 0 }); });
