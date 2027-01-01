// node ctx-oom.js [rounds]: two vm contexts a turn of the event loop, one in four kept a while in a ring of 40, beside 30,000 small objects a turn. No gc() anywhere.
const vm = require('node:vm'), v8 = require('node:v8')
const total = Number(process.argv[2] || 16000), ring = new Array(40)
let seed = 12345, n = 0, r = 0, keep
const random = (k) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % k
function turn () {
  for (let i = 0; i < 2; i++, n++) {
    const v = n, f = vm.runInNewContext('let t = ' + v + '; () => t'), check = () => f() === v
    if (random(4) === 0) { const at = random(ring.length); if (ring[at] && !ring[at]()) console.log('WRONG'); ring[at] = check }
  }
  keep = Array.from({ length: 30000 }, (_, k) => ({ k, r }))
  if (++r % 1000 === 0) console.log('round', r, 'contexts', v8.getHeapStatistics().number_of_native_contexts, 'used', Math.round(v8.getHeapStatistics().used_heap_size / 1048576), 'MB')
  if (r < total) setImmediate(turn); else console.log('done')
}
turn()
