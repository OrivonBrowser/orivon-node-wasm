// Copies Maps and Sets that hold each other deeper than any stack, often enough for the engine to optimise the serializer: a RangeError is right, the end of the process is not.
const clone = typeof structuredClone === 'function' ? structuredClone : x => d8.serializer.deserialize(d8.serializer.serialize(x));
const kinds = { value: a => new Map([[1, a]]), key: a => new Map([[a, 1]]), set: a => new Set([a]) };
for (const kind in kinds) {
  let copies = 0;
  for (let i = 0; i < 40; i++) for (const n of [100, 2000, 8000, 40000]) {
    let a = 1; for (let k = 0; k < n; k++) a = kinds[kind](a);
    try { if (clone(a).size === 1 && n === 100) copies++; } catch (e) { if (!(e instanceof RangeError)) print(kind, e); }
  }
  print(kind, copies);
}
