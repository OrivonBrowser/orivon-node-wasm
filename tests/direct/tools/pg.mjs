const t0 = performance.now(); const { PGlite } = await import('/tmp/direct/bench/node_modules/@electric-sql/pglite/dist/index.js');
const db = new PGlite(); await db.waitReady; console.log('start', (performance.now() - t0).toFixed(0)); const t1 = performance.now();
await db.exec('create table t(id serial primary key, n int, s text)'); for (let i = 0; i < 1000; i++) await db.query('insert into t(n, s) values ($1, $2)', [i, 'row ' + i]); console.log('insert 1000', (performance.now() - t1).toFixed(0));
const r = await db.query('select count(*), sum(n), max(s), md5(string_agg(s, \',\' order by id)) m from t where n % 3 = 1'); console.log(JSON.stringify(r.rows), 'rss', (process.memoryUsage().rss / 1e6).toFixed(0)); process.exit(0);
