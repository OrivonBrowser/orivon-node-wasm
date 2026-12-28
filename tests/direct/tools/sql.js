const fs = require('fs'); const t0 = performance.now();
require('/tmp/direct/bench/node_modules/sql.js')().then(SQL => {
  const db = new SQL.Database(); db.run('create table t(a integer primary key, b text, c real)'); console.log('start', (performance.now() - t0).toFixed(0)); const t1 = performance.now();
  db.run('begin'); const st = db.prepare('insert into t values(?,?,?)'); for (let i = 0; i < 20000; i++) st.run([i, 'row ' + i * 7919 % 1000, i / 3]); st.free(); db.run('commit'); console.log('insert 20k', (performance.now() - t1).toFixed(0)); const t2 = performance.now();
  for (let k = 0; k < 5; k++) var r = db.exec('select b, count(*), sum(c), avg(x.a) from t join (select a, a*2 d from t) x on x.d = t.a group by b order by 3 desc limit 5'); console.log(JSON.stringify(r[0].values)); console.log('query x5', (performance.now() - t2).toFixed(0), 'rss', (process.memoryUsage().rss / 1e6).toFixed(0)); });
