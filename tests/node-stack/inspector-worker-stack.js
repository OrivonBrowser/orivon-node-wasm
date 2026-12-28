// C++ that recurses in a Worker with no JavaScript below it: an expression that the inspector evaluates there comes from the event loop to V8's parser and to the regular
// expression compiler. A value or an error is right, the end of the process is not. A line for each stack: `lost` means that the Worker never answered.
'use strict';
const { Session } = require('node:inspector');
const { Worker } = require('node:worker_threads');
const R = (s, n) => s.repeat(n);
const kinds = {
  paren: (n) => R('(', n) + '1' + R(')', n),
  array: (n) => R('[', n) + R(']', n),
  func: (n) => R('(function(){return ', n) + '1' + R('})', n),
  arrow: (n) => R('a=>', n) + '1',
  add: (n) => '1' + R('+1', n),
  template: (n) => R('`${', n) + '1' + R('}`', n),
  regexp: (n) => '/' + R('(', n) + 'A' + R(')', n) + '/.test("A")',
};
const depths = [100, 300, 1000, 3000, 9000, 30000];
const one = (label, resourceLimits) => new Promise((resolve) => {
  const session = new Session(), said = [], work = [];
  for (const kind in kinds) for (const n of depths) work.push([kind, n]);
  session.connect();
  let sessionId, at = 0, timer;
  const worker = new Worker('setInterval(() => {}, 1000)', { eval: true, resourceLimits });
  const end = (how) => { clearTimeout(timer); console.log(label, how, said.join(' ')); session.disconnect(); worker.terminate().then(resolve); };
  const next = () => {
    clearTimeout(timer);
    if (at === work.length) return end('all asked');
    const [kind, n] = work[at++];
    timer = setTimeout(() => end(`lost at ${kind} ${n}`), 60000);
    session.post('NodeWorker.sendMessageToWorker', { sessionId, message: JSON.stringify({ id: at, method: 'Runtime.evaluate', params: { expression: kinds[kind](n) } }) });
  };
  session.on('NodeWorker.receivedMessageFromWorker', ({ params }) => {
    const m = JSON.parse(params.message);
    if (m.id !== at) return;
    const e = m.result?.exceptionDetails;
    said.push(m.error ? 'error' : e ? (e.exception?.className ?? 'thrown') : 'ok');
    next();
  });
  session.on('NodeWorker.attachedToWorker', ({ params }) => { sessionId = params.sessionId; worker.once('online', () => setTimeout(next, 200)); });
  session.post('NodeWorker.enable', { waitForDebuggerOnStart: false });
});
(async () => { await one('default', undefined); for (const mb of [1, 2, 8]) await one(`${mb} MB`, { stackSizeMb: mb }); process.exit(0); })();
