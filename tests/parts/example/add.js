// Flags: --allow-natives-syntax
// How a test of a part looks: one instruction or node, all its edges, in every tier; it prints what the operation gave.
const V = [0, -0, 1, -1, 2 ** 30, -(2 ** 30), 2 ** 31 - 1, -(2 ** 31), 0.5, NaN, Infinity];
const show = (v) => Object.is(v, -0) ? '-0' : String(v);
function add(a, b) { return a + b; }
%PrepareFunctionForOptimization(add); for (let i = 0; i < 300; i++) add(i, i + 1);
for (const a of V) print(V.map((b) => show(add(a, b))).join(' '));
