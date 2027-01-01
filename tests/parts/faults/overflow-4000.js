// 4,000 caught ends of the stack in one program.
// Tiers: default,ignition,jitless
// Limit: 300
const end = (n) => end(n + 1) + 1; let caught = 0;
for (let k = 1; k <= 4000; k++) { try { end(0); } catch (e) { if (e instanceof RangeError) caught++; } if (k % 500 === 0) print(k, caught); }
