// node: a time limit and terminate() in the middle of a match, then every kind of match again. What a time limit cannot change is printed; node on this computer prints the same.
const vm = require('vm'), { Worker } = require('worker_threads');
const after = () => [/(a+)+b/.exec('aaab')[0], 'x1y22z333'.replace(/(?<=([a-z]))\d+/g, '<$&$1>'), /^(?:(a)|b)*c/.exec('ab'.repeat(5000) + 'c')[0].length, /(\w+)\s\1/u.exec('hey hey')[0], 'abc'.repeat(100).match(/c/g).length, /[^x]*x/.exec('y'.repeat(100) + 'x')[0].length].join();
// Each never ends in useful time: back and forth on few states, a backtrack stack that grows past its static part, the same inside a global replace, a lookbehind, a back reference, two bytes.
const SLOW = {
  forth: "/(a+)+b/.exec('a'.repeat(64))", deep: "/(?:(a)|(a))*(?:(a)+)+b/.exec('a'.repeat(100000))", replace: "('a'.repeat(30) + '!' ).repeat(100).replace(/(a|a)*b/g, () => 'x')",
  behind: "/(?<=b(a+)+)c/.exec('a'.repeat(40) + 'c')", backref: "/(a*)(a*)(a*)(a*)(a*)(a*)(a*)\\1\\2\\3\\4\\5\\6\\7b/.exec('a'.repeat(200))", two: "/(\u4e2d+)+b/u.exec('\u4e2d'.repeat(64))",
  many: "for (;;) { /(x+x+)+y/.test('xxxxxxxxxxxxxxxxxxxx'); 'abc'.repeat(1000).match(/b/g); }", split: "for (;;) 'a,b;c'.repeat(3000).split(/([,;])/)",
  inner: "'ab'.repeat(50).replace(/a/g, () => String(/(b+)+c/.exec('b'.repeat(64))))", sticky: "const r = /(?:a|aa)+b/y; r.exec('a'.repeat(64))",
};
(async () => {
  for (const [name, code] of Object.entries(SLOW)) {
    for (let k = 0; k < 4; k++) {
      let said; try { vm.runInNewContext(code, {}, { timeout: [1, 5, 40, 200][k] }); said = 'ended'; } catch (e) { said = e.code; }
      console.log(name, k, said, after());
    }
  }
  for (const [name, code] of Object.entries(SLOW)) {
    for (const wait of [0, 30]) {
      const w = new Worker(`const { parentPort } = require('worker_threads'); parentPort.postMessage(1); ${code};\nparentPort.postMessage(2)`, { eval: true });
      const got = []; w.on('message', (m) => got.push(m));
      await new Promise((done) => w.once('message', done)); await new Promise((done) => setTimeout(done, wait));
      const code_ = await w.terminate(); console.log('worker', name, wait, code_, got.join(), after());
    }
  }
  console.log('end', after());
})();
