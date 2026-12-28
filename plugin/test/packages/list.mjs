// Projects of popular packages, each written as the package's own README shows it and knowing nothing of Orivon. `gets` are asked of
// the server, else the whole output is what counts; `peer` is a server of the test the program dials.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const REBUILD = fileURLToPath(new URL('../../addons/cli.js', import.meta.url))
const MANY = ['sqlite3', 'classic-level', 'leveldown', 'node-pty', '@parcel/watcher', 'utf-8-validate', 'cpu-features', 'ssh2', 'argon2', 'sodium-native', 'secp256k1', 'keccak', 'bigint-buffer', 'lz4', 're2', 'isolated-vm', 'serialport', ...(process.env.MANY_MORE?.split(' ') ?? [])]
const cjs = (files, more = {}) => ({ files, ...more })
const esm = (files, more = {}) => ({ files, type: 'module', ...more })

export const PROJECTS = {
  express: cjs({
    'index.js': `const express = require('express')
const app = express()
const port = 3000
app.use(express.json())
app.get('/', (req, res) => { res.send('Hello World!') })
app.get('/user/:id', (req, res) => { res.json({ user: req.params.id, query: req.query }) })
app.listen(port, () => { console.log(\`Example app listening on port \${port}\`) })`
  }, { deps: ['express'], gets: ['/', '/user/7?a=1', '/nothing'] }),
  fastify: esm({
    'server.js': `import Fastify from 'fastify'
const fastify = Fastify({ logger: false })
fastify.get('/', async (request, reply) => ({ hello: 'world' }))
fastify.get('/typed', { schema: { querystring: { type: 'object', properties: { n: { type: 'integer' } }, required: ['n'] } } }, async (request) => ({ twice: request.query.n * 2 }))
fastify.listen({ port: 3000 }, (err, address) => { if (err) throw err; console.log('listening') })`
  }, { deps: ['fastify'], gets: ['/', '/typed?n=21', '/typed?n=x'] }),
  koa: cjs({
    'app.js': `const Koa = require('koa'); const Router = require('@koa/router')
const app = new Koa(); const router = new Router()
app.use(async (ctx, next) => { await next(); ctx.set('X-Powered', 'koa') })
router.get('/', (ctx) => { ctx.body = 'Hello Koa' }).get('/j', (ctx) => { ctx.body = { path: ctx.path } })
app.use(router.routes()); app.listen(3000, () => console.log('listening'))`
  }, { deps: ['koa', '@koa/router'], start: 'node app.js', gets: ['/', '/j'] }),
  hono: esm({
    'index.js': `import { serve } from '@hono/node-server'
import { Hono } from 'hono'
const app = new Hono()
app.get('/', (c) => c.text('Hello Node.js!')).get('/json/:x', (c) => c.json({ x: c.req.param('x') }))
serve({ fetch: app.fetch, port: 3000 }, (info) => { console.log(\`Listening on http://localhost:\${info.port}\`) })`
  }, { deps: ['hono', '@hono/node-server'], gets: ['/', '/json/5'] }),
  hapi: cjs({
    'index.js': `const Hapi = require('@hapi/hapi')
const init = async () => {
  const server = Hapi.server({ port: 3000, host: 'localhost' })
  server.route({ method: 'GET', path: '/', handler: () => 'Hello World!' })
  await server.start(); console.log('Server running on %s', server.info.uri)
}
process.on('unhandledRejection', (err) => { console.log(err); process.exit(1) })
init()`
  }, { deps: ['@hapi/hapi'], gets: ['/'] }),
  apollo: esm({
    'index.js': `import { ApolloServer } from '@apollo/server'
import { startStandaloneServer } from '@apollo/server/standalone'
const typeDefs = \`#graphql
  type Book { title: String author: String }
  type Query { books: [Book] }\`
const books = [{ title: 'The Awakening', author: 'Kate Chopin' }, { title: 'City of Glass', author: 'Paul Auster' }]
const server = new ApolloServer({ typeDefs, resolvers: { Query: { books: () => books } }, csrfPrevention: false })
const { url } = await startStandaloneServer(server, { listen: { port: 4000 } })
console.log(\`Server ready at: \${url}\`)`
  }, { deps: ['@apollo/server', 'graphql'], gets: ['/?query=%7Bbooks%7Btitle%20author%7D%7D'] }),
  ws: esm({
    'index.js': `import WebSocket, { WebSocketServer } from 'ws'
const wss = new WebSocketServer({ port: 8080 })
wss.on('connection', (ws) => { ws.on('error', console.error); ws.on('message', (data) => { console.log('received: %s', data); ws.send(\`echo \${data}\`) }) })
const ws = new WebSocket('ws://127.0.0.1:8080', { perMessageDeflate: true })
ws.on('open', () => ws.send('something'.repeat(200)))
ws.on('message', (data) => { console.log(String(data).length); ws.close(); wss.close() })`
  }, { deps: ['ws'] }),
  'socket.io': cjs({
    'index.js': `const { createServer } = require('http'); const { Server } = require('socket.io'); const { io } = require('socket.io-client')
const http = createServer(); const server = new Server(http)
server.on('connection', (socket) => { console.log('a user connected'); socket.on('chat message', (msg, ack) => { server.emit('chat message', msg); ack('got it') }) })
http.listen(3000, () => {
  const socket = io('http://127.0.0.1:3000')
  socket.on('chat message', (msg) => { console.log('message:', msg, socket.io.engine.transport.name === 'websocket' || 'polling first') })
  socket.on('connect', async () => { console.log(await socket.emitWithAck('chat message', { text: 'hello', bytes: Buffer.from('raw') })); setTimeout(() => { socket.close(); server.close() }, 1500) })
})`
  }, { deps: ['socket.io', 'socket.io-client'] }),
  discord: cjs({
    'bot.js': `const { Client, Events, GatewayIntentBits } = require('discord.js')
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent], rest: { api: 'http://127.0.0.1:9797/api' } })
client.once(Events.ClientReady, (ready) => { console.log(\`Ready! Logged in as \${ready.user.tag}\`) })
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || message.content !== '!ping') return
  const sent = await message.reply('Pong!'); console.log('answered', sent.id); await client.destroy(); process.exit(0)
})
client.login(process.env.DISCORD_TOKEN ?? 'MTIz.abc.def')`
  }, { deps: ['discord.js'], start: 'node bot.js', peer: 'discord', connect: '127.0.0.1:9797' }),
  axios: esm({
    'index.js': `import axios from 'axios'; import { createServer } from 'node:http'; import { request } from 'undici'; import FormData from 'form-data'
const server = createServer((req, res) => { let n = 0; req.on('data', (d) => { n += d.length }).on('end', () => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ method: req.method, url: req.url, n })) }) })
server.listen(3000, async () => {
  console.log((await axios.get('http://127.0.0.1:3000/a', { params: { q: 'x y' } })).data)
  const form = new FormData(); form.append('f', Buffer.alloc(100000), 'f.bin')
  console.log((await axios.post('http://127.0.0.1:3000/up', form)).data.n > 100000)
  console.log(await (await request('http://127.0.0.1:3000/undici')).body.json(), await (await fetch('http://127.0.0.1:3000/fetch')).json())
  await axios.get('http://127.0.0.1:3001/').catch((error) => console.log(error.code))
  server.close()
})`
  }, { deps: ['axios', 'undici', 'form-data'] }),
  commander: cjs({
    'string-util.js': `const { Command } = require('commander'); const program = new Command()
program.name('string-util').description('CLI to some JavaScript string utilities').version('0.8.0')
program.command('split').description('Split a string into substrings').argument('<string>', 'string to split').option('--first', 'display just the first substring').option('-s, --separator <char>', 'separator character', ',')
  .action((str, options) => { const limit = options.first ? 1 : undefined; console.log(str.split(options.separator, limit)) })
program.parse()`
  }, { deps: ['commander'], start: 'node string-util.js split --separator=/ a/b/c && node string-util.js help split; node string-util.js nope' }),
  yargs: esm({
    'index.js': `import yargs from 'yargs'; import { hideBin } from 'yargs/helpers'; import chalk, { Chalk } from 'chalk'; import figlet from 'figlet'; import Table from 'cli-table3'
const argv = yargs(hideBin(process.argv)).option('ships', { type: 'number' }).parse()
console.log(argv.ships > 3 && argv.distance < 53.5 ? 'Plunder more riffiwobbles!' : 'Retreat from the xupptumblers!')
console.log(new Chalk({ level: 1 }).blue.bold('blue'), chalk.level)
console.log(figlet.textSync('Node')); const table = new Table({ head: ['a', 'b'] }); table.push([1, 'два']); console.log(table.toString())`
  }, { deps: ['yargs', 'chalk', 'figlet', 'cli-table3'], start: 'node index.js --ships 4 --distance 22' }),
  eslint: esm({
    'eslint.config.js': `import js from '@eslint/js'
export default [js.configs.recommended, { files: ['src/**/*.js'], rules: { semi: ['error', 'never'], 'no-unused-vars': 'warn' } }]`,
    'src/a.js': 'const unused = 1;\nexport const b = undefinedName\n'
  }, { deps: ['eslint', '@eslint/js'], start: 'eslint src' }),
  prettier: esm({ 'src/a.ts': 'export   const x : number=1;function f( a:string ){return a}\n', 'b.css': 'a{color:red}' }, { deps: ['prettier'], start: 'prettier src b.css; prettier --write src/a.ts --log-level silent; cat src/a.ts' }),
  typescript: cjs({
    'tsconfig.json': '{ "compilerOptions": { "target": "es2022", "module": "commonjs", "outDir": "dist", "strict": true, "types": [] }, "include": ["src"] }',
    'src/index.ts': 'interface User { name: string }\nenum Kind { A = 1, B }\nconst greet = (user: User): string => `hello ${user.name} ${Kind[2]}`\nconst log: (text: string) => void = (globalThis as any).console.log\nlog(greet({ name: "ts" }))\n'
  }, { deps: ['typescript@5'], scripts: { build: 'tsc', start: 'npm run build && node dist/index.js' } }),
  'typescript 7': cjs({ 'a.ts': 'export const x: number = 1\n' }, { deps: ['typescript@7'], start: 'tsc --noEmit a.ts' }),
  mocha: cjs({
    'test/a.test.js': `const { expect } = require('chai'); const sinon = require('sinon')
describe('Array', () => { it('finds', () => { expect([1, 2, 3].indexOf(4)).to.equal(-1) }); it('spies', () => { const spy = sinon.spy(); spy(1); sinon.assert.calledOnce(spy) }); it('waits', async () => { await new Promise((r) => setTimeout(r, 5)) }) })`
  }, { deps: ['mocha', 'chai@4', 'sinon'], start: 'mocha' }),
  jest: cjs({ 'sum.js': 'module.exports = (a, b) => a + b\n', 'sum.test.js': "const sum = require('./sum')\ntest('adds 1 + 2 to equal 3', () => { expect(sum(1, 2)).toBe(3) })\ntest('mock', () => { const f = jest.fn(() => 2); f(); expect(f).toHaveBeenCalledTimes(1) })\n" }, { deps: ['jest'], start: 'jest --ci 2>&1', loose: /Tests: +2 passed/ }),
  webpack: cjs({
    'src/index.js': "import { join } from 'lodash-es'\nconsole.log(join(['Hello', 'webpack'], ' '))\n",
    'webpack.config.js': "module.exports = { mode: 'production', target: 'node', entry: './src/index.js', output: { filename: 'main.js' } }"
  }, { deps: ['webpack', 'webpack-cli', 'lodash-es'], start: 'webpack --stats=errors-only && node dist/main.js' }),
  esbuild: cjs({ 'src/index.js': "import { x } from './x.js'\nconsole.log(x)\n", 'src/x.js': 'export const x = 42\n' }, { deps: ['esbuild'], start: 'esbuild src/index.js --bundle --outfile=dist/out.js --log-level=error && node dist/out.js' }),
  'esbuild api': cjs({
    'src/index.ts': "import { x } from './x'\nconsole.log(x as number)\n", 'src/x.ts': 'export const x: number = 42\n',
    'build.js': "const esbuild = require('esbuild')\n;(async () => {\n  console.log((await esbuild.transform('let x: number = 1', { loader: 'ts' })).code)\n  const late = { name: 'late', setup (build) { build.onLoad({ filter: /x\\.ts$/ }, () => new Promise((done) => setTimeout(() => done({ contents: 'export const x = 9' }), 50))) } }\n  const built = await esbuild.build({ entryPoints: ['src/index.ts'], bundle: true, write: false, plugins: [late] })\n  console.log(built.outputFiles[0].text)\n  await esbuild.build({ entryPoints: ['src/index.ts'], bundle: true, outfile: 'dist/out.js' })\n  require('./dist/out.js')\n})()\n"
  }, { deps: ['esbuild'], start: 'node build.js' }),
  tsx: esm({ 'index.ts': 'const n: number = 5\nconsole.log(n)\n' }, { deps: ['tsx'], start: 'tsx index.ts' }),
  sqlite: esm({
    'index.js': `import { DatabaseSync } from 'node:sqlite'
const database = new DatabaseSync('./data.db')
database.exec('CREATE TABLE IF NOT EXISTS data(key INTEGER PRIMARY KEY, value TEXT) STRICT')
const insert = database.prepare('INSERT INTO data (key, value) VALUES (?, ?)')
database.exec('BEGIN'); for (let i = 0; i < 1000; i++) insert.run(i, 'v' + i); database.exec('COMMIT')
console.log(database.prepare('SELECT count(*) AS n, max(value) AS m FROM data').get()); database.close()
console.log(new DatabaseSync('./data.db').prepare('SELECT value FROM data WHERE key = 7').get())`
  }, { deps: [] }),
  drizzle: esm({
    'index.js': `import { drizzle } from 'drizzle-orm/node-postgres'; import { eq } from 'drizzle-orm'; import { pgTable, serial, text } from 'drizzle-orm/pg-core'; import pg from 'pg'
const users = pgTable('User', { id: serial().primaryKey(), name: text().notNull() })
const pool = new pg.Pool({ host: '127.0.0.1', port: 5433, user: 'postgres', password: 'x', database: 'postgres', max: 1 }); const db = drizzle({ client: pool })
await db.insert(users).values([{ name: 'John' }, { name: 'Ada' }]); await db.update(users).set({ name: 'Joan' }).where(eq(users.name, 'John'))
console.log(await db.select().from(users).orderBy(users.id)); await pool.end()`
  }, { deps: ['drizzle-orm', 'pg', '@electric-sql/pglite', '@electric-sql/pglite-socket'], peer: 'postgres' }),
  pglite: esm({
    'index.js': `import { PGlite } from '@electric-sql/pglite'
const client = new PGlite('./pgdata'); console.log((await client.query('SELECT 1 + 1 AS two')).rows); await client.close()`
  }, { deps: ['@electric-sql/pglite'] }),
  'sql.js': cjs({
    'index.js': `const initSqlJs = require('sql.js'); const fs = require('fs')
initSqlJs().then((SQL) => { const db = new SQL.Database(); db.run('CREATE TABLE hello (a int, b char); INSERT INTO hello VALUES (0, \\'hello\\'); INSERT INTO hello VALUES (1, \\'world\\')'); console.log(JSON.stringify(db.exec('SELECT * FROM hello'))); fs.writeFileSync('f.sqlite', Buffer.from(db.export())); console.log(fs.statSync('f.sqlite').size) })`
  }, { deps: ['sql.js'] }),
  'better-sqlite3': cjs({ 'index.js': "const db = require('better-sqlite3')('foobar.db')\nconsole.log(db.prepare('SELECT 1 AS one').get())\n" }, { deps: ['better-sqlite3'], scriptsRun: true }),
  sharp: cjs({ 'index.js': "const sharp = require('sharp')\nsharp({ create: { width: 48, height: 48, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.5 } } }).resize(20).png().toBuffer({ resolveWithObject: true }).then(({ info }) => console.log(info.format, info.width, info.height))\n" }, { deps: ['sharp'] }),
  jsdom: cjs({ 'index.js': "const { JSDOM } = require('jsdom'); const cheerio = require('cheerio'); const { marked } = require('marked')\nconst dom = new JSDOM('<!DOCTYPE html><p>Hello world</p><script>document.body.append(\"ran\")</script>', { runScripts: 'dangerously' })\nconsole.log(dom.window.document.querySelector('p').textContent, dom.window.document.body.lastChild.textContent)\nconst $ = cheerio.load('<h2 class=\"title\">Hello</h2>'); $('h2').addClass('welcome'); console.log($.html())\nconsole.log(marked.parse('# x\\n\\n- a'))\n" }, { deps: ['jsdom', 'cheerio', 'marked'] }),
  ejs: cjs({
    'index.js': `const express = require('express'); const session = require('express-session'); const multer = require('multer'); const helmet = require('helmet'); const compression = require('compression'); require('dotenv').config()
const app = express(); app.set('view engine', 'ejs'); app.use(helmet()); app.use(compression()); app.use(session({ secret: 'cat', resave: false, saveUninitialized: true })); app.use(express.static('public'))
const upload = multer({ dest: 'uploads/' }); app.post('/up', upload.single('f'), (req, res) => res.json(req.file))
app.get('/', (req, res) => { req.session.views = (req.session.views || 0) + 1; res.render('index', { items: ['a', '<b>'], views: req.session.views }) })
app.listen(process.env.PORT || 3000, () => console.log('up'))`,
    'views/index.ejs': '<ul><% for (const item of items) { %><li><%= item %></li><% } %></ul><p><%= views %></p><%- include("foot") %>', 'views/foot.ejs': '<footer>foot</footer>', 'public/a.css': 'a{}'
  }, { deps: ['express', 'express-session', 'multer', 'helmet', 'compression', 'dotenv', 'ejs'], gets: ['/', '/a.css'] }),
  bcrypt: cjs({ 'index.js': "const bcrypt = require('bcryptjs'); const jwt = require('jsonwebtoken'); const { nanoid } = require('nanoid'); const { z } = require('zod'); const winston = require('winston')\nconst hash = bcrypt.hashSync('bacon', 8); console.log(bcrypt.compareSync('bacon', hash), hash.length)\nconsole.log(jwt.verify(jwt.sign({ foo: 'bar' }, 'shhhhh', { noTimestamp: true }), 'shhhhh'), nanoid().length)\nconsole.log(z.object({ a: z.number() }).safeParse({ a: 'x' }).success)\nwinston.createLogger({ transports: [new winston.transports.Console({ format: winston.format.simple() }), new winston.transports.File({ filename: 'logs/x.log' })] }).info('logged')\n" }, { deps: ['bcryptjs', 'jsonwebtoken', 'nanoid', 'zod', 'winston'] }),
  // Add-ons compiled from their own source; the folder ORIVON_NODE_PROGRAM names has what scripts/addon-files.sh puts there.
  addons: cjs({ 'index.js': readFileSync(new URL('../../../tests/addons/packages.js', import.meta.url), 'utf8') }, { deps: ['better-sqlite3@13.2.0', 'bcrypt@6.0.0', 'bufferutil@4.3.0'], prepare: `node "${REBUILD}" rebuild` }),
  // The packages that tests/addons/many.sh runs in Node's own host, each by the same calls here.
  'addons-many': cjs({ 'many.js': readFileSync(new URL('../../../tests/addons/many.js', import.meta.url), 'utf8') }, { deps: MANY, scriptsRun: true, prepare: `node "${REBUILD}" rebuild`, main: 'many.js', start: `node many.js all ${process.env.MANY ?? MANY.join(' ')}` }),
  pino: cjs({ 'index.js': "const pino = require('pino')\nconst logger = pino({ base: null, timestamp: false, transport: { target: 'pino/file', options: { destination: 1 } } })\nlogger.info('hello world'); logger.child({ a: 'property' }).warn('hello child!')\n" }, { deps: ['pino'] }),
  prisma: cjs({
    'prisma/schema.prisma': 'generator client {\n  provider = "prisma-client"\n  output = "../generated"\n  moduleFormat = "cjs"\n  generatedFileExtension = "ts"\n}\ndatasource db {\n  provider = "postgresql"\n}\nmodel User {\n  id Int @id @default(autoincrement())\n  name String\n}\n',
    'index.ts': `const { PrismaClient } = require('./generated/client.ts'); const { PrismaPg } = require('@prisma/adapter-pg')
async function main () { const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: 'postgresql://postgres:x@127.0.0.1:5433/postgres', max: 1 }) })
  await prisma.user.create({ data: { name: 'Alice' } }); console.log(await prisma.user.findMany({ where: { name: { startsWith: 'A' } } })); await prisma.$disconnect() }
main()`
  }, { deps: ['prisma@7', '@prisma/client@7', '@prisma/adapter-pg@7', '@electric-sql/pglite', '@electric-sql/pglite-socket'], peer: 'postgres', scriptsRun: true, prepare: 'npx prisma generate', start: 'node index.ts' })
}
