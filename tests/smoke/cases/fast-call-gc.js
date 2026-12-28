// A garbage collection under a function of TurboFan's that has calls to C++ of its own (fast API calls), before the first of
// them: util.inspect of large objects with a small young generation.
if (process.argv[2] !== 'child') {
  const { status, signal, stdout } = require('child_process').spawnSync(process.execPath, ['--max-semi-space-size=1', __filename, 'child'], { encoding: 'utf8' })
  console.log(status, signal, stdout)
} else {
  const { inspect } = require('util')
  const big = (k) => { const o = {}; for (let i = 0; i < 60; i++) o[`k${k}_${i}`] = i % 7 ? i : { x: i, y: [i] }; return o }
  let length = 0
  for (let i = 0; i < 1500; i++) length += inspect({ v: big(i), w: big(i * 7) }, false, 5, true).length
  console.log(length)
}
