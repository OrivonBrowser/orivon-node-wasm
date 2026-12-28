// C++ that recurses in a Worker, entered from its event loop, with the stack Node gives it and with others: a value, a RangeError or a SyntaxError is right, the end of the
// process is not. It prints one line for each stack; `died` and a line with `exit` other than 0 are faults.
'use strict';
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const R = (s, n) => s.repeat(n);
const kinds = {
  paren: (n) => eval(R('(', n) + '1' + R(')', n)),
  array: (n) => eval(R('[', n) + R(']', n)).length,
  func: (n) => typeof eval(R('(function(){return ', n) + '1' + R('})', n)),
  regexp: (n) => new RegExp(R('(', n) + 'A' + R(')', n)).test('A'),
  json: (n) => JSON.parse(R('[', n) + R(']', n)).length,
};
const depths = [1000, 3000, 9000, 30000, 100000];
if (!isMainThread) {
  parentPort.on('messageerror', (e) => parentPort.postMessage(['messageerror']));
  parentPort.on('message', (m) => {
    if (m.nested) return parentPort.postMessage(['ok']);
    try { kinds[m.kind](m.n); parentPort.postMessage(['ok']); } catch (e) { parentPort.postMessage([e.name]); }
  });
} else {
  const nested = (n) => { let a = []; for (let i = 0; i < n; i++) a = [a]; return { nested: a }; };
  const one = (label, resourceLimits) => new Promise((resolve) => {
    const work = [], said = [];
    for (const kind in kinds) for (const n of depths) work.push({ kind, n });
    // Read by C++ alone, before any JavaScript runs.
    for (const n of depths) work.push(nested(n));
    const worker = new Worker(__filename, { resourceLimits });
    let at = 0;
    const next = () => {
      if (at === work.length) return worker.terminate();
      try { worker.postMessage(work[at++]); } catch (e) { said.push(e.name); next(); }
    };
    worker.on('message', ([word]) => { said.push(word); next(); });
    worker.on('error', (e) => { said.push('died ' + e); });
    worker.on('exit', (code) => { console.log(label, at === work.length ? 'all asked' : `ended at ${JSON.stringify(work[at - 1]).slice(0, 60)} exit ${code}`, said.join(' ')); resolve(); });
    next();
  });
  (async () => { await one('default', undefined); for (const mb of [1, 2, 8]) await one(`${mb} MB`, { stackSizeMb: mb }); })();
}
