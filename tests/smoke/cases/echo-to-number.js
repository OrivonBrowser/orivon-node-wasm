// 3,000 round trips of one byte in one program. The function that counts them compares with `+N`, N a string: a compiler that loses a register
// where it calls ToNumber makes `c` something else (V8 patch 0881).
const net = require('net'); const N = '1000'
const s = net.createServer((c) => { c.on('data', (d) => c.write(d)) }).listen(0, '127.0.0.1', async () => {
  const c = net.connect(s.address().port, '127.0.0.1'); await new Promise((r) => c.once('connect', r))
  for (let k = 0; k < 3; k++) {
    let n = 0
    await new Promise((r) => { const f = () => { if (++n === +N) { c.off('data', f); r() } else c.write('x') }; c.on('data', f); c.write('x') })
    console.log('round', k, n)
  }
  c.destroy(); s.close()
})
