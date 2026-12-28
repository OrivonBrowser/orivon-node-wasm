// Flags: --allow-natives-syntax --expose-gc --single-threaded --random-gc-interval=60
// The ninth call of f uses up its budget, which allocates its feedback vector, and has an interrupt to answer: two calls into the runtime one after the other. A collection in the first moves f's context; the second was given the place where it had been.
// Only a build with V8's test features collects by --random-gc-interval; elsewhere this is a plain run.
let sum = 0;
for (let i = 0; i < 4000; i++) {
  const f = (0, eval)(`(function (i) { let held = { i }, more = [i, i + 0.5]; return function (n) { held.i += n; return held.i + more[1]; }; })`)(i);
  for (let k = 0; k < 12; k++) { if (k === 8) %ScheduleGCInStackCheck(); sum += f(k); }
}
print(sum);
