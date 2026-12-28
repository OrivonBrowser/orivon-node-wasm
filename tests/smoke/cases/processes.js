// What a parent and its children are to each other: every kind of descriptor handed on, what `fork` passes, signals and
// codes, groups, long arguments, and children nobody waits for. Prints the same on every Linux.
'use strict'
const { spawn, spawnSync, exec, execFileSync, fork } = require('node:child_process')
const { once } = require('node:events')
const fs = require('node:fs')
const net = require('node:net')
const dgram = require('node:dgram')
const os = require('node:os')
const path = require('node:path')

if (process.argv[2] === 'child') {
  process.on('message', (message, handle) => {
    if (message === 'server') { handle.on('connection', (socket) => { socket.end('from the child\n') }); process.send('listening') }
    else if (message === 'socket') { handle.end('the child writes on it\n') }
    else if (message === 'udp') { handle.on('message', (text, from) => { handle.send(`child: ${text}`, from.port, from.address) }); process.send('bound') }
    else if (message === 'end') process.disconnect()
    else process.send({ back: message })
  })
  process.send('ready')
  return
}
const node = process.execPath
const text = async (stream) => { let all = ''; for await (const part of stream) all += part; return all }
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'processes-'))
const cases = {
  async 'files, pipes, nothing and a descriptor past the third' () {
    const out = path.join(folder, 'out')
    const fd = fs.openSync(out, 'w')
    const child = spawn('sh', ['-c', 'cat; echo to three >&3; echo to the error file >&2; echo more | cat - >&4'], { stdio: ['pipe', fd, fd, 'pipe', 'pipe'] })
    child.stdin.end('through a pipe\n')
    const [three, four, [code]] = await Promise.all([text(child.stdio[3]), text(child.stdio[4]), once(child, 'close')])
    return [fs.readFileSync(out, 'utf8'), three, four, code]
  },
  async 'a child that ends, is ended, and is not there' () {
    const ends = []
    for (const [file, args] of [['sh', ['-c', 'exit 7']], [node, ['-e', 'process.kill(process.pid, "SIGTERM"); setTimeout(() => {}, 1e5)']], ['sh', ['-c', 'kill -9 $$']], ['/nowhere/at/all', []], ['/tmp', []]]) {
      const child = spawn(file, args)
      ends.push(await once(child, 'exit').catch((error) => [error.code, error.syscall]))
    }
    return ends
  },
  async 'each signal, told by its name' () {
    const ends = []
    for (const signal of ['SIGHUP', 'SIGINT', 'SIGQUIT', 'SIGABRT', 'SIGKILL', 'SIGUSR2', 'SIGSEGV', 'SIGPIPE', 'SIGALRM', 'SIGTERM', 'SIGXCPU', 'SIGSYS']) {
      const child = spawn('sleep', ['100'])
      await once(child, 'spawn')
      child.kill(signal)
      const [code, by] = await once(child, 'exit')
      ends.push(`${code} ${by} ${child.killed}`)
    }
    const caught = spawn(node, ['-e', 'for (const s of ["SIGHUP","SIGUSR2","SIGWINCH","SIGCONT","SIGTERM"]) process.on(s, (name, number) => { console.log(name, number); if (s === "SIGTERM") process.exit(3) }); console.log("up"); setInterval(() => {}, 1e5)'])
    caught.stdout.setEncoding('utf8')
    let heard = ''
    const next = ['SIGHUP', 'SIGUSR2', 'SIGWINCH', 'SIGCONT', 'SIGTERM']
    caught.stdout.on('data', (part) => { heard += part; caught.kill(next.shift()) })
    ends.push(await once(caught, 'close'), heard)
    return ends
  },
  async 'a stopped child goes on' () {
    const child = spawn('sh', ['-c', 'kill -STOP $$; echo went on'])
    let out = ''
    child.stdout.on('data', (part) => { out += part })
    await new Promise((resolve) => setTimeout(resolve, 500))
    const before = out
    child.kill('SIGCONT')
    await once(child, 'close')
    return [before, out]
  },
  async 'fork: messages, a server, a socket and a datagram socket' () {
    const child = fork(__filename, ['child'])
    const said = async () => (await once(child, 'message'))[0]
    const got = [await said()]
    child.send({ a: [1, null, 'x'.repeat(5)] }); got.push(await said())
    const server = net.createServer(() => got.push('the parent had it')).listen(0, '127.0.0.1')
    await once(server, 'listening')
    const { port } = server.address()
    child.send('server', server); got.push(await said())
    server.close()
    got.push(await text(net.connect(port, '127.0.0.1')))
    const passing = net.createServer({ pauseOnConnect: true }, (socket) => { child.send('socket', socket) }).listen(0, '127.0.0.1')
    await once(passing, 'listening')
    got.push(await text(net.connect(passing.address().port, '127.0.0.1')))
    passing.close()
    const udp = dgram.createSocket('udp4'); udp.bind(0, '127.0.0.1'); await once(udp, 'listening')
    const to = udp.address().port
    child.send('udp', udp); got.push(await said())
    udp.close()
    const asks = dgram.createSocket('udp4'); asks.send('hello', to, '127.0.0.1')
    got.push(String((await once(asks, 'message'))[0])); asks.close()
    child.send('end'); child.on('disconnect', () => got.push('disconnected'))
    child.kill(); got.push(await once(child, 'exit'))
    return got
  },
  async 'detached, its group, and an exit that does not wait for it' () {
    const done = path.join(folder, 'late')
    const middle = spawnSync(node, ['-e', `const c = require('child_process').spawn('sh', ['-c', 'sleep 1; ps -o pgid= -p $$ > /dev/null; echo late > ${done}'], { detached: true, stdio: 'ignore' }); c.unref(); console.log(c.pid > 1)`], { encoding: 'utf8' })
    const early = fs.existsSync(done)
    for (let i = 0; i < 100 && !fs.existsSync(done); i++) await new Promise((resolve) => setTimeout(resolve, 100))
    const group = spawn('sh', ['-c', 'sleep 100 & sleep 100'], { detached: true, stdio: 'ignore' })
    await once(group, 'spawn')
    process.kill(-group.pid, 'SIGTERM')
    return [middle.stdout, early, fs.existsSync(done), await once(group, 'exit')]
  },
  async 'long arguments and environment' () {
    const long = 'a'.repeat(100000)
    const args = Array.from({ length: 10 }, () => long)
    const out = execFileSync('sh', ['-c', 'n=0; for a in "$@"; do n=$((n + ${#a})); done; echo $# $n ${#LONG}', 'sh', ...args], { env: { ...process.env, LONG: long }, encoding: 'utf8' })
    const tooLong = spawnSync('echo', ['b'.repeat(200000)])
    const tooMany = spawnSync('echo', Array.from({ length: 60 }, () => long))
    return [out, tooLong.error?.code, tooMany.error?.code]
  },
  async 'its folder, its name, its shell, its time and what it may write' () {
    const run = (command, options) => new Promise((resolve) => exec(command, options, (error, stdout, stderr) => resolve([error && [error.code, error.signal, error.killed], stdout, stderr])))
    return [
      await run('pwd; echo $0; echo $HERE', { cwd: '/tmp', env: { HERE: 'set', PATH: process.env.PATH } }),
      await run('pwd', { cwd: '/nowhere' }).then(([error]) => error[0]),
      await run('sleep 100', { timeout: 200 }),
      await run('sleep 100', { timeout: 200, killSignal: 'SIGKILL' }),
      await run('yes', { maxBuffer: 10 }).then(([error, stdout]) => [error[0], stdout]),
      spawnSync(node, ['-p', 'process.argv0 + process.argv.length'], { argv0: 'another name', encoding: 'utf8' }).stdout,
      spawnSync('sh', ['-c', 'exit 3']).status, spawnSync('sh', ['-c', 'kill -TERM $$']).signal,
      spawnSync('cat', { input: Buffer.alloc(300000, 'z') }).stdout.length
    ]
  },
  async 'children nobody waits for leave nothing behind' () {
    for (let i = 0; i < 30; i++) spawn('true', { stdio: 'ignore' })
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const all = fs.readdirSync('/proc').filter((name) => /^\d+$/.test(name))
    return all.filter((pid) => { try { const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); const [state, parent] = stat.slice(stat.lastIndexOf(')') + 2).split(' '); return state === 'Z' && Number(parent) === process.pid } catch { return false } }).length
  }
}
;(async () => {
  for (const [name, run] of Object.entries(cases)) console.log(name, JSON.stringify(await run().catch((error) => String(error.stack)), null, 1))
  fs.rmSync(folder, { recursive: true })
})()
