// Tiers: default
// Limit: 240
// The end of the stack 1,800 times in one run of the event loop: each time some 30 stacks of the engine are used, and Chromium 152 has room for some 31,000 that end (patch 1485).
Error.stackTraceLimit = 0;
const end = n => end(n + 1) + 1;
let caught = 0;
for (let k = 0; k < 1800; k++) { try { end(0); } catch (e) { if (e instanceof RangeError) caught++; } }
print(caught);
