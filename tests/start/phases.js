const os=require('os'); const W=()=>{try{return [(20-os.getPriority(12345)-100)/100, 20-os.getPriority(12346)-100]}catch{return [0,0]}}
let l=performance.now(),[w,c]=W(); const said=[]; const mark=n=>{const t=performance.now(),[a,b]=W(); said.push(`${n}: ${(t-l).toFixed(0)} ms, waited ${(a-w).toFixed(0)} in ${b-c}`); l=performance.now();[w,c]=W()}
const express = require('express'); const http = require('http'); mark('require')
const app = express(); app.get('/x/:id', (q, s) => s.json({ id: q.params.id, at: 1, list: [1, 2, 3] }))
const sv = app.listen(0, '127.0.0.1', async () => { const { port } = sv.address(); const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
  const one = i => new Promise((r, j) => http.get({ host: '127.0.0.1', port, agent, path: '/x/' + i }, s => { let b = ''; s.on('data', d => b += d); s.on('end', () => r(b)) }).on('error', j))
  mark('listen'); await one(0); mark('first'); for (const n of [10,30,60,100,100,300,300,1000]) { for (let i = 0; i < n; i++) await one(i); mark(n) }
  await (await fetch(`http://127.0.0.1:${port}/x/7`)).text(); mark('fetch'); await (await fetch(`http://127.0.0.1:${port}/x/7`)).text(); mark('fetch2')
  console.log(said.join('\n')); process.exit() })
