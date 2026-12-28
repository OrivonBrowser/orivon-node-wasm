// speed.js <folder> <program> <rounds>: runs programs/<program>.js so many times in one process and prints one line of JSON, in milliseconds: the first run, the first thirty together, and each of the last. Runs in node and in d8.
'use strict';
const inNode = typeof process === 'object' && typeof require === 'function';
const [folder, name, rounds] = inNode ? process.argv.slice(2) : globalThis.arguments.slice(-3);
const say = inNode ? console.log : print, now = () => performance.now();
if (inNode) require('vm').runInThisContext(require('fs').readFileSync(`${folder}/${name}.js`, 'utf8'), { filename: name + '.js' }); else load(`${folder}/${name}.js`);
(async () => {
  const times = []; let answer;
  // Three seconds: the compilers are at work that long, V8's own and the engine's below it.
  const t0 = now(); let warm = 0, first = 0, early = 0;
  do { answer = run(); if (answer instanceof Promise) answer = await answer; if (++warm === 1) first = now() - t0; if (warm === 30) early = now() - t0; } while (warm < 30 || (now() - t0 < 3000 && warm < 1000));
  for (let i = 0; i < rounds; i++) {
    const t = now(); let a = run(); if (a instanceof Promise) a = await a; times.push(+(now() - t).toFixed(3));
    if (a !== answer) throw new Error(`${name}: ${a} after ${answer}`);
  }
  say(JSON.stringify({ name, answer: String(answer), first: +first.toFixed(1), early: +early.toFixed(1), times }));
})().catch(e => { say(String(e && e.stack || e)); if (inNode) process.exitCode = 1; else quit(1); });
