// What three packages with C++ in them do, from npm: packages.sh runs it on this computer's Node.js and on the WebAssembly one, which must say the same.
'use strict'
const t = (n, f) => { try { const v = f(); console.log(n, v) } catch (e) { console.log(n, 'ERR', e.message.slice(0, 600)) } }
t('bufferutil', () => {
  const b = require('bufferutil'); const s = Buffer.from('hello world, masked'), m = Buffer.from([1, 2, 3, 4]), o = Buffer.alloc(s.length)
  b.mask(s, m, o, 0, s.length); const h = o.toString('hex'); b.unmask(o, m); return [h, o.toString()]
})
t('sqlite', () => {
  const D = require('better-sqlite3'); const db = new D(require('path').join(__dirname, `a${process.pid}.db`))
  db.exec('create table t(id integer primary key, name text, n real)')
  const ins = db.prepare('insert into t(name, n) values (?, ?)'); db.transaction(() => { for (let i = 0; i < 1000; i++) ins.run('row ' + i, i / 3) })()
  db.function('twice', (x) => x * 2); let caught; try { db.prepare('select nothing') } catch (e) { caught = e.code + ' ' + e.message }
  const r = [db.prepare('select count(*) c, sum(n) s, twice(21) d, sqlite_version() v from t').get(), db.prepare('select * from t where id > ? limit 2').all(500), caught]; db.close(); return JSON.stringify(r)
})
t('bcrypt', () => { const b = require('bcrypt'); const h = b.hashSync('secret', '$2b$04$abcdefghijklmnopqrstuu'); return [h, b.compareSync('secret', h), b.compareSync('other', h)] })
const b = require('bcrypt'); b.hash('async', 4).then(async (h) => console.log('async', await b.compare('async', h), await b.compare('no', h)))
