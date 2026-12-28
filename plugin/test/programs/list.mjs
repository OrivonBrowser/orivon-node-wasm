// Finished programs that others wrote, as their own pages say to install and start them (make.sh), and what each is asked. `files` is the configuration a person writes, never a file of the
// program. `check(t)` asks; t.ask writes the answer down, t.say a line, and `plain` takes out what no two runs share. `start` becomes the start script of the folder's package.json, `command`
// the plugin's option `start`. `peer` is a server the program dials. `{dir}` in a variable is the project's folder.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const from = (t, name) => createRequire(join(t.dir, 'package.json'))(name)
const page = (title) => `<!doctype html><title>${title}</title><h1>${title}</h1>\n`
const STATIC = { 'www/index.html': page('Hello'), 'www/about.html': page('About'), 'www/data.json': '{"a":[1,2,3]}\n', 'www/big.txt': 'All work and no play makes Jack a dull boy.\n'.repeat(5000), 'www/names/one two.txt': 'one two\n', 'www/names/caffè.txt': 'caffè\n' }
/** Dates, times, identifiers and tokens. */
const TIMES = (text) => text.replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:\.\d+)?Z?/g, 'DATE').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, 'UUID')

/** An IRC server as small as a client needs: one channel, and a bot that answers. */
async function irc () {
  const server = createServer((socket) => {
    let nick = '*'
    let rest = ''
    const say = (line) => socket.write(`${line}\r\n`)
    socket.on('error', () => {})
    socket.on('data', (data) => {
      const lines = (rest + data).split('\r\n')
      rest = lines.pop()
      for (const line of lines) {
        const [word, ...args] = line.split(' ')
        if (word === 'CAP' && args[0] === 'LS') say(':test CAP * LS :')
        else if (word === 'NICK') nick = args[0]
        else if (word === 'USER') { say(`:test 001 ${nick} :Welcome ${nick}`); say(`:test 005 ${nick} CHANTYPES=# NETWORK=TestNet :are supported`); say(`:test 376 ${nick} :End of MOTD`) }
        else if (word === 'PING') say(`:test PONG test ${args[0]}`)
        else if (word === 'JOIN') { say(`:${nick}!u@h JOIN ${args[0]}`); say(`:test 332 ${nick} ${args[0]} :What we talk of`); say(`:test 353 ${nick} = ${args[0]} :${nick} @bot`); say(`:test 366 ${nick} ${args[0]} :End of NAMES`) }
        else if (word === 'PRIVMSG') say(`:bot!b@h PRIVMSG ${args[0]} :you said ${args.slice(1).join(' ').replace(/^:/, '')}`)
      }
    })
  })
  await new Promise((done) => server.listen(16667, '127.0.0.1', done))
  // The Lounge asks GitHub for its newest version at its start, and version 4.5 ends on any computer where the name does not resolve. Where the test gives that name to this one (api.github.com
  // in /etc/hosts), nobody answers.
  const silent = createServer((socket) => { socket.on('error', () => {}); socket.resume() }).on('error', () => {}).listen(443, '127.0.0.1')
  return { close () { server.close(); silent.close() } }
}

const rpc = async (t, method, params = []) => { const { json } = await t.raw('/', { json: { jsonrpc: '2.0', id: 1, method, params } }).then(async (answer) => ({ json: await answer.json() })); return json }
/** A development chain: accounts, a transfer, a contract that is deployed and called, the time moved, a snapshot. */
async function chain (t) {
  const say = async (method, params) => { const answer = await rpc(t, method, params); t.say(`${method} ${JSON.stringify(answer.result ?? { code: answer.error?.code, message: answer.error?.message })}`); return answer.result }
  await say('eth_chainId')
  const [a, b] = await say('eth_accounts')
  await say('eth_getBalance', [a, 'latest'])
  const snapshot = await say('evm_snapshot')
  const sent = await rpc(t, 'eth_sendTransaction', [{ from: a, to: b, value: '0xde0b6b3a7640000', gas: '0x5208', gasPrice: '0x77359400' }])
  t.say(`sent ${JSON.stringify(sent.error ?? /^0x[0-9a-f]{64}$/.test(sent.result))}`)
  await say('eth_getBalance', [b, 'latest'])
  // Runtime code: answers the 32 bytes of storage slot 0, set to 42 when it is made.
  const made = await rpc(t, 'eth_sendTransaction', [{ from: a, data: '0x602a600055600b601160003960' + '0b6000f3' + '60005460005260206000f3', gas: '0x186a0', gasPrice: '0x77359400' }])
  const receipt = (await rpc(t, 'eth_getTransactionReceipt', [made.result])).result
  t.say(`contract ${receipt?.status} ${receipt?.contractAddress} ${receipt?.gasUsed}`)
  await say('eth_getCode', [receipt?.contractAddress, 'latest'])
  await say('eth_call', [{ to: receipt?.contractAddress }, 'latest'])
  await say('personal_sign', ['0x68656c6c6f', a])
  await say('eth_sign', [a, '0x68656c6c6f'])
  await say('evm_mine')
  await say('eth_blockNumber')
  await say('evm_revert', [snapshot])
  await say('eth_getBalance', [b, 'latest'])
  await say('eth_noSuchMethod')
}

export const PROGRAMS = {
  'http-server': {
    start: 'http-server www -p 18101 -a 127.0.0.1 --gzip', port: 18101, files: STATIC,
    async check (t) {
      for (const path of ['/', '/about.html', '/data.json', '/big.txt', '/names/', '/names/one%20two.txt', '/names/caff%C3%A8.txt', '/none']) await t.ask(path)
      await t.ask('/big.txt', { headers: { range: 'bytes=100-199' } })
      await t.ask('/big.txt', { method: 'HEAD' })
    },
    plain: (text) => text.replace(/\d\d-\w{3}-\d{4} \d\d:\d\d/g, 'DATE').replace(/Node\.js v[\d.]+(?:-[\w.]+)?/g, 'Node.js V')
  },
  serve: {
    start: 'serve www -l tcp://127.0.0.1:18102 --no-clipboard', port: 18102, files: STATIC,
    async check (t) {
      for (const path of ['/', '/about', '/about.html', '/data.json', '/big.txt', '/names/', '/names/one%20two.txt', '/names/caff%C3%A8.txt', '/none']) await t.ask(path)
      await t.ask('/big.txt', { headers: { range: 'bytes=100-199' } })
    }
  },
  'json-server': {
    start: 'json-server --port 18103 db.json', port: 18103, files: { 'db.json': JSON.stringify({ posts: [{ id: '1', title: 'a title', views: 100 }, { id: '2', title: 'another title', views: 200 }], comments: [{ id: '1', text: 'a comment about post 1', postId: '1' }], profile: { name: 'typicode' } }) },
    async check (t) {
      await t.ask('/posts'); await t.ask('/posts/1'); await t.ask('/posts/9')
      await t.ask('/posts?views:gt=150'); await t.ask('/posts?_sort=-views'); await t.ask('/posts?_embed=comments')
      const made = await t.ask('/posts', { json: { title: 'third', views: 5 } })
      t.say(`changed ${JSON.stringify(await (await t.raw(`/posts/${made.json?.id}`, { method: 'PATCH', json: { views: 6 } })).json()).replace(made.json?.id, 'ID')}`)
      await t.ask('/posts/2', { method: 'DELETE' }); await t.ask('/profile', { method: 'PUT', json: { name: 'me' } })
      // It may be reading its own last write back, and answers with the one before meanwhile. A change it lost that way stays lost.
      await t.sleep(3000); await t.ask('/posts'); await t.ask('/profile'); await t.ask('/', { show: false })
    },
    plain: (text) => text.replace(/"id": ?"(?!\d")[\w-]+"/g, '"id": "ID"')
  },
  'node-red': {
    start: 'node-red --userDir data -p 18104', port: 18104, first: '/settings', clean: ['data'],
    files: { 'data/settings.js': "module.exports = { flowFile: 'flows.json', credentialSecret: 'a secret', uiPort: 18104, uiHost: '127.0.0.1', telemetry: { enabled: false }, logging: { console: { level: 'info' } } }\n" },
    async check (t) {
      const { json } = await t.ask('/settings', { show: false })
      t.say(`version ${json.version}`)
      const nodes = await t.raw('/nodes', { headers: { accept: 'application/json' } }).then((answer) => answer.json())
      t.say(`nodes ${nodes.map((one) => `${one.id} ${one.enabled} ${one.err ?? ''}`).sort().join(', ')}`)
      const flow = [
        { id: 'f1', type: 'tab', label: 'Test' },
        { id: 'in', type: 'http in', z: 'f1', url: '/hello', method: 'get', wires: [['fn']] },
        { id: 'fn', type: 'function', z: 'f1', func: "const n = (context.get('n') || 0) + 1; context.set('n', n); msg.payload = { name: msg.req.query.name, n, sorted: [3, 1, 2].sort(), hash: 1 + 1 }; return msg;", outputs: 1, wires: [['tpl']] },
        { id: 'tpl', type: 'template', z: 'f1', field: 'payload', format: 'handlebars', syntax: 'mustache', template: 'Hello {{payload.name}}, {{payload.n}} times, {{payload.sorted}}', wires: [['out']] },
        { id: 'out', type: 'http response', z: 'f1', statusCode: '200', wires: [] },
        { id: 'in2', type: 'http in', z: 'f1', url: '/xml', method: 'post', wires: [['toxml']] }, { id: 'toxml', type: 'xml', z: 'f1', property: 'payload', attr: '', chr: '', wires: [['out']] },
        { id: 'in3', type: 'http in', z: 'f1', url: '/exec', method: 'get', wires: [['run']] }, { id: 'run', type: 'exec', z: 'f1', command: 'echo from a program', addpay: '', append: '', useSpawn: 'false', wires: [['out'], [], []] }
      ]
      await t.ask('/flows', { json: { flows: flow }, headers: { 'Node-RED-API-Version': 'v2' }, show: false })
      await t.until('the flow', 20000, async () => (await t.raw('/hello?name=x')).status === 200)
      await t.ask('/hello?name=Ada'); await t.ask('/hello?name=Bob')
      await t.ask('/xml', { method: 'POST', body: '<a x="1"><b>two</b></a>', headers: { 'content-type': 'text/plain' } })
      await t.ask('/exec')
      const kept = await t.raw('/flows', { headers: { accept: 'application/json' } }).then((answer) => answer.json())
      t.say(`flows ${JSON.stringify(kept).length} ${kept.length}`)
      await t.ask('/', { show: false }); await t.ask('/red/red.min.js'); await t.ask('/library/local/examples/', { show: false })
    }
  },
  verdaccio: {
    start: 'verdaccio --config config.yaml --listen 127.0.0.1:18105', port: 18105, first: '/-/ping', clean: ['storage', 'htpasswd'],
    files: { 'config.yaml': 'storage: ./storage\nauth:\n  htpasswd:\n    file: ./htpasswd\npackages:\n  "**":\n    access: $all\n    publish: $authenticated\nlog: { type: stdout, format: pretty, level: http }\n' },
    async check (t) {
      const dir = mkdtempSync(join(tmpdir(), 'verdaccio-'))
      // Never spawnSync: this process carries the tab's sockets meanwhile.
      const npm = (cwd, ...args) => new Promise((done) => execFile('npm', args, { cwd, encoding: 'utf8', timeout: 180000, env: { ...process.env, PATH: `${process.env.NW_ROOT}/node24/bin:${process.env.PATH}`, npm_config_registry: t.origin, npm_config_userconfig: join(dir, 'npmrc'), npm_config_cache: join(dir, 'cache'), npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false', HOME: dir } }, (error, stdout, stderr) => done({ status: error === null ? 0 : error.code ?? error.signal, stdout, stderr })))
      const user = await t.raw('/-/user/org.couchdb.user:me', { method: 'PUT', json: { name: 'me', password: 'secret-word' } }).then(async (answer) => ({ status: answer.status, json: await answer.json() }))
      t.say(`user ${user.status} ${user.json.ok} ${typeof user.json.token}`)
      writeFileSync(join(dir, 'npmrc'), `//127.0.0.1:18105/:_authToken=${user.json.token}\n`)
      // npm names its own log by the hour and by this run's folder.
      const quiet = (text) => text.slice(-300).replace(/\S*\/_logs\/\S+/g, 'LOG')
      const make = (name, version, extra = {}) => { const at = join(dir, name); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'package.json'), JSON.stringify({ name, version, main: 'index.js', ...extra })); writeFileSync(join(at, 'index.js'), `module.exports = '${name} ${version}'\n`); writeFileSync(join(at, 'data.bin'), createHash('sha512').update(name).digest()); return at }
      for (const [name, version, extra] of [['tiny-a', '1.0.0'], ['tiny-a', '1.1.0'], ['tiny-b', '2.0.0', { dependencies: { 'tiny-a': '^1.0.0' } }]]) { const done = await npm(make(name, version, extra), 'publish'); t.say(`publish ${name}@${version} ${done.status} ${done.stdout.trim()} ${done.status === 0 ? '' : quiet(done.stderr)}`) }
      const again = await npm(join(dir, 'tiny-a'), 'publish'); t.say(`publish again ${again.status} ${/E\d+/.exec(again.stderr)?.[0]}`)
      mkdirSync(join(dir, 'use')); writeFileSync(join(dir, 'use/package.json'), '{"name":"use","version":"1.0.0"}')
      const used = await npm(join(dir, 'use'), 'install', 'tiny-b'); t.say(`install ${used.status} ${used.stdout.replace(/in \d+\w+/, '').trim()} ${used.status === 0 ? '' : quiet(used.stderr)}`)
      if (used.status === 0) t.say(['tiny-a', 'tiny-b'].map((name) => `${readFileSync(join(dir, 'use/node_modules', name, 'index.js'), 'utf8').trim()} ${createHash('md5').update(readFileSync(join(dir, 'use/node_modules', name, 'data.bin'))).digest('hex')}`).join('; '))
      const packument = await t.raw('/tiny-a').then((answer) => answer.json()); t.say(`versions ${Object.keys(packument.versions)} ${JSON.stringify(packument['dist-tags'])} ${Object.values(packument.versions).map((one) => one.dist.integrity)}`)
      await t.ask('/none'); await t.ask('/-/whoami', { headers: { authorization: `Bearer ${user.json.token}` } }); await t.ask('/-/v1/search?text=tiny')
      await t.ask('/', { show: false })
      rmSync(dir, { recursive: true, force: true })
    },
    plain: (text) => TIMES(text).replace(/"_rev": ?"[^"]*"/g, '"_rev":""')
  },
  'uptime-kuma': {
    start: 'node server/server.js', port: 18106, first: '/setup-database-info', clean: ['data'], env: { UPTIME_KUMA_PORT: '18106', UPTIME_KUMA_HOST: '127.0.0.1' },
    async check (t) {
      await t.ask('/setup-database-info')
      await t.ask('/setup-database', { json: { dbConfig: { type: 'sqlite' } } })
      const { io } = from(t, 'socket.io-client')
      await t.until('the server after the database is chosen', 200000, async () => (await (await t.raw('/api/entry-page')).json()).type === 'entryPage')
      const socket = io(t.origin, { transports: ['websocket'] })
      const heard = []
      socket.onAny((name, ...args) => heard.push([name, ...args]))
      const call = (...args) => new Promise((done) => { const timer = setTimeout(() => done({ ok: 'no answer' }), 120000); socket.emit(...args, (answer) => { clearTimeout(timer); done(answer) }) })
      try {
        await t.until('a socket', 60000, () => socket.connected)
        t.say(`need setup ${await call('needSetup')}`)
        t.say(`setup ${JSON.stringify(await call('setup', 'admin', 'A-long-Pass1'))}`)
        const login = await call('login', { username: 'admin', password: 'A-long-Pass1', token: '' }); t.say(`login ${login.ok} ${typeof login.token}`)
        const wrong = await call('login', { username: 'admin', password: 'wrong', token: '' }); t.say(`wrong ${JSON.stringify(wrong)}`)
        const monitor = { type: 'port', name: 'itself', hostname: '127.0.0.1', port: 18106, interval: 20, retryInterval: 20, resendInterval: 0, maxretries: 0, notificationIDList: {}, accepted_statuscodes: ['200-299'], kafkaProducerBrokers: [], kafkaProducerSaslOptions: { mechanism: 'None' }, rabbitmqNodes: [], conditions: [], active: true }
        const added = await call('add', monitor); t.say(`add ${JSON.stringify(added)}`)
        const beat = await t.until('a heartbeat', 60000, () => heard.find(([name]) => name === 'heartbeat')?.[1]); t.say(`heartbeat ${beat?.status} ${typeof beat?.ping}`)
        const list = heard.filter(([name]) => name === 'monitorList' || name === 'updateMonitorIntoList').at(-1)?.[1]; t.say(`monitors ${Object.values(list ?? {}).map((one) => `${one.name} ${one.type} ${one.hostname}`)}`)
        t.say(`info ${JSON.stringify(heard.filter(([name]) => name === 'info').at(-1)?.[1]?.version)}`)
      } finally { socket.close() }
      await t.ask('/', { show: false }); await t.ask('/metrics', { show: false })
    },
    plain: TIMES
  },
  etherpad: {
    command: 'pnpm run prod', port: 18107, first: '/api', clean: ['var/dirty.db', 'var/rusty.db', 'var/minified'],
    files: { 'settings.json': JSON.stringify({ title: 'Pad', ip: '127.0.0.1', port: 18107, authenticationMethod: 'apikey', dbType: 'dirty', dbSettings: { filename: 'var/dirty.db' }, defaultPadText: 'Welcome!\n', minify: false, updates: { tier: 'off' } }), 'APIKEY.txt': 'a-key-of-the-test' },
    async check (t) {
      const api = (name, args = {}) => t.ask(`/api/1.3.0/${name}?${new URLSearchParams({ apikey: 'a-key-of-the-test', ...args })}`)
      await t.ask('/api'); await api('checkToken')
      await api('createPad', { padID: 'notes', text: 'First line\nSecond line\n' }); await api('getText', { padID: 'notes' })
      await api('setText', { padID: 'notes', text: 'Changed\ncaffè\n' }); await api('appendText', { padID: 'notes', text: 'more\n' }); await api('getHTML', { padID: 'notes' })
      await api('setHTML', { padID: 'notes', html: '<html><body><ul><li>one</li><li><b>two</b></li></ul></body></html>' }); await api('getText', { padID: 'notes', rev: '1' }); await api('getRevisionsCount', { padID: 'notes' })
      await api('createDiffHTML', { padID: 'notes', startRev: '1', endRev: '2' }); await api('listAllPads'); await api('getText', { padID: 'none' })
      await t.ask('/p/notes/export/txt'); await t.ask('/p/notes/export/html'); await t.ask('/p/notes', { show: false }); await t.ask('/', { show: false }); await t.ask('/stats', { show: false })
      const { io } = createRequire(join(t.dir, 'src/package.json'))('socket.io-client')
      const socket = io(t.origin, { transports: ['websocket'], query: { padId: 'notes' } })
      const heard = []
      socket.on('message', (one) => heard.push(one))
      await t.until('a socket', 30000, () => socket.connected)
      socket.emit('message', { component: 'pad', type: 'CLIENT_READY', padId: 'notes', sessionID: null, token: 't.0123456789abcdefghij', userInfo: { colorId: null, name: 'Ada' } })
      const vars = await t.until('the pad over the socket', 30000, () => heard.find((one) => one.type === 'CLIENT_VARS')); t.say(`client vars ${JSON.stringify(vars?.data?.collab_client_vars?.initialAttributedText)}`)
      const rev = vars?.data?.collab_client_vars?.rev; const long = vars?.data?.collab_client_vars?.initialAttributedText?.text?.length
      socket.emit('message', { component: 'pad', type: 'COLLABROOM', data: { type: 'USER_CHANGES', baseRev: rev, changeset: `Z:${long.toString(36)}>3=0+3$abc`, apool: { numToAttrib: {}, nextNum: 0 } } })
      t.say(`accepted ${JSON.stringify((await t.until('the change', 30000, () => heard.find((one) => one.data?.type === 'ACCEPT_COMMIT' || one.disconnect !== undefined)))?.data)}`)
      socket.close(); await api('getText', { padID: 'notes' })
    },
    plain: (text) => TIMES(text).replace(/a\.\w{16}/g, 'AUTHOR').replace(/randomVersionString\S*/g, '').replace(/\?v=\w+/g, '')
  },
  strapi: {
    start: 'strapi start', port: 18108, first: '/_health', clean: ['.tmp'],
    env: { HOST: '127.0.0.1', PORT: '18108', APP_KEYS: 'a2V5LW9uZS0x,a2V5LXR3by0y', API_TOKEN_SALT: 'c2FsdA==', ADMIN_JWT_SECRET: 'YWRtaW4tc2VjcmV0', JWT_SECRET: 'and0LXNlY3JldA==', TRANSFER_TOKEN_SALT: 'dHJhbnNmZXI=', ENCRYPTION_KEY: 'ZW5jcnlwdGlvbi1rZXktMTIz', DATABASE_CLIENT: 'sqlite', DATABASE_FILENAME: '.tmp/data.db', STRAPI_TELEMETRY_DISABLED: 'true', NODE_ENV: 'development' },
    async check (t) {
      await t.ask('/_health'); await t.ask('/admin/init')
      const made = await t.ask('/admin/register-admin', { json: { firstname: 'Ada', lastname: 'L', email: 'ada@example.com', password: 'A-long-Pass1' } })
      const headers = { authorization: `Bearer ${made.json?.data?.token}` }
      await t.ask('/admin/users/me', { headers }); await t.ask('/content-manager/content-types', { headers, show: false })
      await t.ask('/admin/roles', { headers, json: { name: 'Writers', description: 'who write' } }); await t.ask('/admin/roles', { headers })
      await t.ask('/api/auth/local/register', { json: { username: 'bob', email: 'bob@example.com', password: 'another-Pass1' } }); await t.ask('/api/auth/local', { json: { identifier: 'bob', password: 'wrong' } })
      const bob = await t.ask('/api/auth/local', { json: { identifier: 'bob', password: 'another-Pass1' } }); await t.ask('/api/users/me', { headers: { authorization: `Bearer ${bob.json?.jwt}` } })
      const form = new FormData(); form.append('files', new Blob([readFileSync(join(t.dir, 'favicon.png'))], { type: 'image/png' }), 'favicon.png')
      const up = await t.ask('/upload', { method: 'POST', body: form, headers }); if (up.json?.[0]?.url) t.say(`the file ${(await t.raw(up.json[0].url)).bytes.equals(readFileSync(join(t.dir, 'favicon.png')))}`)
      await t.ask('/admin', { show: false }); await t.ask('/api/none')
    },
    plain: (text) => TIMES(text).replace(/eyJ[\w.-]+/g, 'TOKEN').replace(/"(?:uuid|documentId|hash|url)":"[^"]*"/g, '"X"').replace(/favicon_\w{10}/g, 'favicon').replace(/"code":"writers-\w+"/g, '"code":"writers"').replace(/"(?:registrationToken|refreshToken)":"[^"]*"/g, '')
  },
  ghost: {
    start: 'node index.js', port: 18109, first: '/ghost/api/admin/site/', clean: ['content/data/ghost-dev.db', 'content/logs'],
    env: { NODE_ENV: 'development', url: 'http://127.0.0.1:18109', server__port: '18109', server__host: '127.0.0.1', mail__transport: 'Direct', privacy__useUpdateCheck: 'false', GHOST_CONTENT: 'content/' },
    async check (t) {
      await t.ask('/ghost/api/admin/site/'); await t.ask('/ghost/api/admin/authentication/setup/')
      await t.ask('/ghost/api/admin/authentication/setup/', { json: { setup: [{ name: 'Ada', email: 'ada@example.com', password: 'a-Long-pass-9', blogTitle: 'Ada writes' }] }, headers: { origin: t.origin } })
      const login = await t.raw('/ghost/api/admin/session/', { json: { username: 'ada@example.com', password: 'a-Long-pass-9' }, headers: { origin: t.origin } }); t.say(`login ${login.status}`)
      const headers = { cookie: (login.headers.get('set-cookie') ?? '').split(';')[0], origin: t.origin }
      const post = await t.ask('/ghost/api/admin/posts/?source=html', { json: { posts: [{ title: 'A first post', html: '<p>Hello <strong>there</strong></p><ul><li>one</li></ul>', status: 'published', published_at: '2026-01-01T10:00:00.000Z' }] }, headers, show: false }); t.say(`post ${post.json?.posts?.[0]?.slug} ${post.json?.posts?.[0]?.status}`)
      await t.ask('/a-first-post/'); await t.ask('/'); await t.ask('/rss/', { show: false }); t.say(`sitemap ${(await (await t.raw('/sitemap-posts.xml')).text()).match(/<loc>[^<]*/g)?.sort()}`); await t.ask('/ghost/', { show: false }); await t.ask('/none/', { show: false })
      const users = await t.ask('/ghost/api/admin/users/', { headers, show: false }); t.say(`users ${users.json?.users?.map((one) => one.email)}`)
    },
    plain: (text) => TIMES(text).replace(/[0-9a-f]{24}/g, 'ID').replace(/\?v=\w+/g, '').replace(/data-key="\w+"/g, '').replace(/"(?:ghost_uuid|uuid|site_uuid)": ?"[^"]*"/g, '')
  },
  hedgedoc: {
    start: 'node app.js', port: 18110, first: '/status', clean: ['db.hedgedoc.sqlite'], env: { NODE_ENV: 'production', CMD_PORT: '18110', CMD_HOST: '127.0.0.1' },
    files: { 'config.json': JSON.stringify({ production: { loglevel: 'info', domain: '127.0.0.1', urlAddPort: true, sessionSecret: 'a secret', db: { dialect: 'sqlite', storage: './db.hedgedoc.sqlite' }, allowAnonymous: true, email: true, allowEmailRegister: true, hsts: { enable: false } } }) },
    async check (t) {
      await t.ask('/status', { show: false })
      const made = await t.raw('/new', { method: 'POST', body: '# A title\n\nSome *text* and $x^2$\n', headers: { 'content-type': 'text/markdown' } }); t.say(`new ${made.status}`)
      const at = new URL(made.headers.get('location') ?? '/', t.origin).pathname
      const got = await t.raw(`${at}/download`); t.say(`download ${got.status} ${got.headers.get('content-type')} ${await got.text()}`)
      const info = await t.raw(`${at}/info`); const json = await info.json(); t.say(`info ${info.status} ${json.title} ${json.viewcount}`)
      const published = await t.raw(`${at}/publish`); t.say(`publish ${published.status}`); const shown = await t.raw(new URL(published.headers.get('location'), t.origin).pathname); t.say(`shown ${shown.status} ${/<title>(.*?)<\/title>/s.exec(await shown.text())?.[1]}`)
      const register = await t.raw('/register', { method: 'POST', body: new URLSearchParams({ email: 'ada@example.com', password: 'a-pass' }) }); t.say(`register ${register.status} ${register.headers.get('location')}`)
      const cookie = register.headers.get('set-cookie')?.split(';')[0] ?? ''
      const login = await t.raw('/login', { method: 'POST', body: new URLSearchParams({ email: 'ada@example.com', password: 'a-pass' }), headers: { cookie } }); t.say(`login ${login.status}`)
      const me = await t.raw('/me', { headers: { cookie: login.headers.get('set-cookie')?.split(';')[0] ?? cookie } }); t.say(`me ${(await me.text()).replace(/"id":"[^"]*"/, '')}`)
      await t.ask('/', { show: false }); await t.ask('/s/none', { show: false })
    }
  },
  wikijs: {
    start: 'node server', port: 18111, first: '/', clean: ['data/db.sqlite', 'data/cache', 'data/content'],
    files: { 'config.yml': 'port: 18111\nbindIP: 127.0.0.1\ndb:\n  type: sqlite\n  storage: ./data/db.sqlite\nssl:\n  enabled: false\nlogLevel: info\noffline: true\nha: false\ndataPath: ./data\nbodyParserLimit: 5mb\n' },
    async check (t) {
      await t.ask('/', { show: false })
      await t.ask('/finalize', { json: { adminEmail: 'ada@example.com', adminPassword: 'a-Long-pass-9', adminPasswordConfirm: 'a-Long-pass-9', siteUrl: t.origin, telemetry: false } })
      const graph = async (query, variables, token) => (await t.raw('/graphql', { json: { query, variables }, headers: token === undefined ? {} : { authorization: `Bearer ${token}` } })).json()
      const signIn = () => graph('mutation ($u: String!, $p: String!) { authentication { login(username: $u, password: $p, strategy: "local") { responseResult { succeeded errorCode message } jwt } } }', { u: 'ada@example.com', p: 'a-Long-pass-9' })
      const login = await t.until('the wiki after its setup', 200000, async () => { const got = await signIn(); return got.data?.authentication ? got : undefined }) ?? {}
      t.say(`login ${JSON.stringify(login.data?.authentication?.login?.responseResult ?? login)}`)
      const token = login.data?.authentication?.login?.jwt
      const made = await graph('mutation ($c: String!) { pages { create(content: $c, description: "d", editor: "markdown", isPublished: true, isPrivate: false, locale: "en", path: "home", tags: ["one"], title: "The home") { responseResult { succeeded errorCode message } page { id path } } } }', { c: '# Hello\n\nA *page* with a table\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1\n```\n' }, token)
      t.say(`page ${JSON.stringify(made.data ?? made)}`)
      const read = await t.until('the page made into HTML', 60000, async () => { const got = await graph('{ pages { single(id: 1) { title render tags { tag } toc } } }', {}, token); return got.data?.pages?.single?.render ? got : undefined }); t.say(`render ${JSON.stringify(read?.data)}`)
      const home = await t.raw('/en/home'); const text = await home.text(); t.say(`home ${home.status} ${/<title>(.*?)<\/title>/.exec(text)?.[1]} ${text.includes('<table')}`)
      t.say(`search ${JSON.stringify((await graph('{ pages { search(query: "home") { totalHits results { title path } } } }', {}, token)).data)}`)
    }
  },
  thelounge: {
    start: 'thelounge start', port: 18112, first: '/', clean: ['home/sts-policies.json', 'home/vapid.json', 'home/users'], peer: irc, env: { THELOUNGE_HOME: '{dir}/home' },
    files: { 'home/config.js': "module.exports = { public: true, host: '127.0.0.1', port: 18112, reverseProxy: false, prefetch: false, messageStorage: [], leaveMessage: 'bye', fileUpload: { enable: false }, defaults: { name: 'TestNet', host: '127.0.0.1', port: 16667, password: '', tls: false, rejectUnauthorized: false, nick: 'ada', username: 'ada', realname: 'Ada', join: '#talk' }, lockNetwork: false }\n" },
    async check (t) {
      await t.ask('/', { show: false })
      const { io } = createRequire(join(process.env.NW_CLIENTS, 'package.json'))('socket.io-client')
      const socket = io(t.origin, { transports: ['websocket'] })
      const heard = []
      socket.onAny((name, ...args) => { heard.push([name, ...args]); if (name === 'auth:start') socket.emit('auth:perform', {}) })
      const found = (name, test = () => true) => heard.find(([one, first]) => one === name && test(first))
      try {
        await t.until('the configuration', 60000, () => found('configuration'))
        socket.emit('network:new', { name: 'TestNet', host: '127.0.0.1', port: '16667', nick: 'ada', username: 'ada', realname: 'Ada', join: '#talk', password: '', tls: '', rejectUnauthorized: '' })
        const network = await t.until('the network', 60000, () => found('network'))
        const id = network?.[1].network.channels.find((one) => one.name === '#talk')?.id
        await t.until('the topic', 60000, () => found('topic')); t.say(`topic ${found('topic')?.[1].topic}`)
        socket.emit('input', { target: id, text: 'hello caffè' })
        const answer = await t.until('the answer', 60000, () => found('msg', (one) => one.msg.from.nick === 'bot')); t.say(`${answer?.[1].msg.from.nick}: ${answer?.[1].msg.text}`)
        socket.emit('names', { target: id }); const names = await t.until('the names', 30000, () => found('names')); t.say(`names ${JSON.stringify(names?.[1].users.map((one) => one.nick).sort())}`)
      } finally { socket.close() }
    }
  },
  'bittorrent-tracker': {
    start: 'bittorrent-tracker --port 18113 --http --ws --http-hostname 127.0.0.1', port: 18113, first: '/stats',
    async check (t) {
      const hash = '%aa'.repeat(20)
      const announce = (peer, port, left, event = 'started') => t.ask(`/announce?info_hash=${hash}&peer_id=-TS0001-00000000000${peer}&port=${port}&uploaded=0&downloaded=0&left=${left}&compact=1&event=${event}`)
      await announce(1, 7001, 0); await announce(2, 7002, 100); await announce(3, 7003, 50); await announce(3, 7003, 0, 'completed')
      await t.ask(`/scrape?info_hash=${hash}`); await announce(1, 7001, 0, 'stopped'); await t.ask(`/scrape?info_hash=${hash}`); await t.ask('/announce?info_hash=x')
      const peers = [1, 2].map((n) => { const socket = new WebSocket(`ws://127.0.0.1:${t.port}`); const heard = []; socket.onmessage = ({ data }) => heard.push(JSON.parse(data)); return { n, socket, heard, id: `-TS0001-10000000000${n}` } })
      await t.until('two sockets', 30000, () => peers.every(({ socket }) => socket.readyState === 1))
      for (const { n, socket, heard, id } of peers) {
        socket.send(JSON.stringify({ action: 'announce', info_hash: 'b'.repeat(20), peer_id: id, uploaded: 0, downloaded: 0, left: 10, event: 'started', numwant: 5, offers: [{ offer: { type: 'offer', sdp: `sdp ${n}` }, offer_id: `${n}`.repeat(20) }] }))
        await t.until(`the answer to ${n}`, 30000, () => heard.length > 0)
      }
      await t.until('an offer handed on', 30000, () => peers[0].heard.some((one) => one.offer))
      for (const { n, heard, socket } of peers) { t.say(`socket ${n} ${JSON.stringify(heard)}`); socket.close() }
    },
    // Peers of six bytes each, in an order the tracker draws.
    plain: (text) => text.replace(/peers\d+:((?:[^]{6})*?)(?=6:peers6)/, (all, list) => `peers:${(list.match(/[^]{6}/g) ?? []).sort().map(encodeURIComponent)}`),
  },
  'bittorrent-tracker-10': { get check () { return PROGRAMS['bittorrent-tracker'].check }, get plain () { return PROGRAMS['bittorrent-tracker'].plain }, start: 'bittorrent-tracker --port 18122 --http --ws --http-hostname 127.0.0.1', port: 18122, first: '/stats' },
  pm2: {
    start: 'pm2-runtime start app.js -i 2 --name web', port: 18114, first: '/', clean: ['home'], env: { PM2_HOME: '/tmp/pm2-home' },
    files: { 'app.js': "const http = require('http')\nlet n = 0\nhttp.createServer((q, r) => {\n  if (q.url === '/die') { r.end('dying'); setTimeout(() => process.exit(3), 50); return }\n  r.end(`worker ${process.env.NODE_APP_INSTANCE} request ${++n}`)\n}).listen(18114, '127.0.0.1', () => console.log('listening', process.env.NODE_APP_INSTANCE))\n" },
    async check (t) {
      await t.until('both workers', 60000, () => (t.output().match(/listening \d/g) ?? []).length >= 2)
      const seen = new Set()
      for (let i = 0; i < 40; i++) seen.add(/worker (\d)/.exec(await (await t.raw('/', { headers: { connection: 'close' } })).text())?.[1])
      t.say(`workers ${[...seen].sort()}`)
      await t.ask('/die', { headers: { connection: 'close' } })
      await t.until('a worker started anew', 60000, () => (t.output().match(/listening \d/g) ?? []).length >= 3)
      t.say(`started ${(t.output().match(/listening \d/g) ?? []).length}`); const still = await t.raw('/'); t.say(`still ${still.status}`)
    }
  },
  'pm2-daemon': {
    folder: 'pm2', start: 'sh all.sh', env: { PM2_HOME: '/tmp/pm2-home', NO_COLOR: '1' }, clean: ['list.json', 'd.txt'],
    files: { 'all.sh': 'pm2 start app.js -i 2 --name web && pm2 jlist > list.json && node show.js && pm2 scale web 3 && pm2 reload web && pm2 describe 0 > d.txt; pm2 stop web && pm2 delete web && pm2 kill && echo ALL DONE\n', 'show.js': "const list = JSON.parse(require('fs').readFileSync('list.json', 'utf8').split('\\n').at(-1))\nconsole.log('LIST', JSON.stringify(list.map((one) => [one.name, one.pm_id, one.pm2_env.status, one.pm2_env.exec_mode, one.pm2_env.restart_time])))\n" },
    ended: /ALL DONE/,
    async check (t) { t.say(/^LIST .*$/m.exec(t.output())?.[0]); for (const word of ['online', 'Scaling', 'web', 'stopped', 'ALL DONE', 'errored']) t.say(`${word} ${t.output().includes(word)}`) }
  },
  nodemon: {
    start: 'nodemon -e js,json app.js', port: 18115, clean: ['lib'],
    files: { 'lib/words.js': "module.exports = 'before'\n", 'app.js': "const http = require('http'), fs = require('fs'), path = require('path')\nconst words = require('./lib/words.js')\nhttp.createServer((q, r) => {\n  r.end(words)\n  if (q.url === '/change') setTimeout(() => fs.writeFileSync(path.join(__dirname, 'lib/words.js'), \"module.exports = 'after'\\n\"), 100)\n}).listen(18115, '127.0.0.1', () => console.log('listening', words))\n" },
    async check (t) {
      await t.ask('/'); await t.ask('/change')
      await t.until('the change', 60000, async () => (await (await t.raw('/')).text()) === 'after'); await t.ask('/')
      t.say(`restarting ${t.output().includes('restarting due to changes')}`)
    }
  },
  hubot: {
    start: 'hubot -a Shell -n bot', port: 18116, first: '/hubot/version', input: true, env: { EXPRESS_PORT: '18116', PORT: '18116', EXPRESS_BIND_ADDRESS: '127.0.0.1' },
    files: { 'scripts/hello.mjs': "export default async robot => {\n  robot.respond(/greet (.*)/i, async res => { await res.reply(`good day, ${res.match[1]}`) })\n  robot.hear(/deploy/i, async res => { await res.send('deploying') })\n  robot.router.post('/say', async (req, res) => { const { TextMessage, User } = robot.constructor.Message ?? {}; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ name: robot.name, listeners: robot.listeners.length > 1, body: req.body ?? null })) })\n  robot.router.get('/hubot/version', (req, res) => { res.end(robot.name) })\n}\n" },
    async check (t) { await t.ask('/hubot/version'); await t.ask('/say', { json: { text: 'x' } }); await t.ask('/none', { show: false }) }
  },
  astro: {
    start: 'astro dev --port 18117 --host 127.0.0.1', port: 18117, first: '/', clean: ['dist', '.astro', 'node_modules/.vite', 'node_modules/.astro'], env: { ASTRO_TELEMETRY_DISABLED: '1' },
    files: {
      'src/pages/index.astro': "---\nimport Card from '../components/Card.astro'\nconst items = ['one', 'two']\n---\n<html lang=\"en\"><head><title>Site</title></head><body><h1>Astro</h1>{items.map((name) => <Card name={name} />)}</body></html>\n<style>h1 { color: rebeccapurple }</style>\n",
      'src/components/Card.astro': '---\nconst { name } = Astro.props\n---\n<article class="card">{name.toUpperCase()}</article>\n<style>.card { border: 1px solid }</style>\n',
      'src/pages/posts/first.md': '---\ntitle: First\n---\n# A post\n\nWith *words*, and code:\n\n```js\nconst a = 1\n```\n', 'src/pages/data.json.ts': "export const GET = () => new Response(JSON.stringify({ made: [1, 2, 3].map((n: number) => n * 2) }))\n", 'astro.config.mjs': "import { defineConfig } from 'astro/config'\nexport default defineConfig({ devToolbar: { enabled: false } })\n"
    },
    async check (t) { for (const path of ['/', '/posts/first/', '/data.json', '/none']) await t.ask(path); await t.ask('/@vite/client', { show: false }) },
    plain: (text) => text.replaceAll(/\/(?:tmp|orivon)\/[\w/.-]*?(?=\/(?:src|node_modules)\/)/g, '/APP').replace(/\?v=\w+/g, '').replace(/[?&]t=\d+/g, '')
  },
  'astro-build': {
    folder: 'astro', start: 'astro build && node sums.cjs', ended: /^SUMS/m, clean: ['dist', '.astro', 'node_modules/.vite', 'node_modules/.astro'], env: { ASTRO_TELEMETRY_DISABLED: '1' },
    files: { 'sums.cjs': "const fs = require('fs'), c = require('crypto')\nconst all = fs.readdirSync('dist', { recursive: true }).filter((f) => fs.statSync('dist/' + f).isFile()).sort()\nconsole.log(all.map((f) => `FILE ${f} ${c.createHash('md5').update(fs.readFileSync('dist/' + f)).digest('hex')}`).join('\\n') + '\\nSUMS')\n" },
    async check (t) { t.say((t.output().match(/^FILE .*$/gm) ?? ['no file']).join('\n')) }
  },
  sveltekit: {
    start: 'vite preview --port 18118 --host 127.0.0.1', port: 18118, first: '/',
    async check (t) { for (const path of ['/', '/about', '/sverdle', '/none', '/robots.txt']) await t.ask(path) },
    plain: (text) => text.replace(/nonce-[\w+/=]+/g, 'nonce').replace(/__sveltekit_\w+/g, '__sveltekit').replace(/\?v=\w+/g, '')
  },
  // version.json and three others hold the time of the build.
  'sveltekit-build': {
    start: 'vite build && node sums.cjs', ended: /^SUMS/m, clean: ['.svelte-kit'],
    files: { 'sums.cjs': "const fs = require('fs'), c = require('crypto')\nconst at = '.svelte-kit/output/'\nconst all = fs.readdirSync(at, { recursive: true }).filter((f) => fs.statSync(at + f).isFile()).sort()\nconsole.log(all.map((f) => `FILE ${f} ${c.createHash('md5').update(fs.readFileSync(at + f)).digest('hex')}`).join('\\n') + '\\nSUMS')\n" },
    async check (t) { t.say((t.output().match(/^FILE .*$/gm) ?? ['no file']).filter((line) => !/ (?:client\/_app\/version\.json|prerendered\/pages\/index\.html|server\/chunks\/(?:instance|internal)\.js) /.test(line)).join('\n')) }
  },
  hardhat: { start: 'hardhat node --hostname 127.0.0.1 --port 18119', port: 18119, files: { 'hardhat.config.js': "module.exports = { solidity: '0.8.28' }\n" }, env: { HARDHAT_DISABLE_TELEMETRY_PROMPT: 'true' }, check: chain },
  'hardhat-js': { start: 'hardhat node --hostname 127.0.0.1 --port 18121', port: 18121, files: { 'hardhat.config.js': "module.exports = { solidity: '0.8.19' }\n" }, env: { HARDHAT_DISABLE_TELEMETRY_PROMPT: 'true' }, check: chain },
  ganache: { start: 'ganache --wallet.deterministic --server.port 18120 --server.host 127.0.0.1 --chain.time 2026-01-01T00:00:00Z', port: 18120, check: chain }
}
