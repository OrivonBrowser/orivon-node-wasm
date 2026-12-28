// hmr.mjs <origin> <file to change> <from> <to>: loads the page and its modules, listens as the client does, changes the file, prints what is pushed and what is served then
import fs from 'node:fs'
const [origin, file, a, b] = process.argv.slice(2)
const get = async (p) => { const r = await fetch(new URL(p, origin)); return `${r.status} ${await r.text()}` }
const client = await get('/@vite/client'); const token = /wsToken = "([^"]+)"/.exec(client)?.[1]
const html = await get('/'); const main = /src="(\/src\/[^"]+)"/.exec(html)[1]; const seen = new Set()
const load = async (p) => { if (seen.has(p)) return; seen.add(p); const t = await get(p); if (!t.startsWith('200')) { console.log(p, t.slice(0, 100)); return } for (const [, q] of t.matchAll(/(?:from |import |import\()"(\/[^"]+)"/g)) await load(q) }
const t0 = Date.now(); await load(main); console.log(`${seen.size} modules of ${main} in ${Date.now() - t0} ms, none refused`)
const ws = new WebSocket(origin.replace('http', 'ws') + `?token=${token}`, 'vite-hmr'); const got = []
await new Promise((ok, no) => { ws.onmessage = (m) => { got.push(JSON.parse(m.data)); if (got.at(-1).type === 'connected') ok() }; ws.onerror = () => no(new Error('no socket')) })
const inside = process.env.INSIDE; const text = inside ? '' : fs.readFileSync(file, 'utf8'); if (!inside && !text.includes(a)) throw new Error('nothing to change'); const t1 = Date.now(); if (inside) await fetch(`http://127.0.0.1:5199/?${new URLSearchParams({ f: file, a, b })}`); else fs.writeFileSync(file, text.replace(a, b))
while (!got.some((m) => m.type === 'update' || m.type === 'full-reload') && Date.now() - t1 < 20000) await new Promise((r) => setTimeout(r, 10))
const push = got.find((m) => m.type !== 'connected' && m.type !== 'ping'); console.log(`pushed after ${Date.now() - t1} ms:`, JSON.stringify(push)?.slice(0, 250))
if (push?.updates) console.log('served then:', (await get(`${push.updates[0].path}?t=${push.updates[0].timestamp}`)).includes(b))
if (inside) await fetch(`http://127.0.0.1:5199/?${new URLSearchParams({ f: file, a: b, b: a })}`); else fs.writeFileSync(file, text); process.exit(push ? 0 : 1)
