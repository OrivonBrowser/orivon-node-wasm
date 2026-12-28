// A PostgreSQL server of the test: PGlite of the project's own node_modules, on a socket.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export async function start (dir) {
  const require = createRequire(join(dir, 'package.json'))
  const load = (name) => import(pathToFileURL(require.resolve(name)).href)
  const [{ PGlite }, { PGLiteSocketServer }] = [await load('@electric-sql/pglite'), await load('@electric-sql/pglite-socket')]
  const db = await PGlite.create()
  await db.exec('CREATE TABLE "User" (id SERIAL PRIMARY KEY, name TEXT NOT NULL)')
  const server = new PGLiteSocketServer({ db, port: 5433, host: '127.0.0.1', maxConnections: 10 })
  await server.start()
  return () => { server.stop().then(() => db.close()).catch(() => {}) }
}
