// node top.js <file.cpuprofile> [lines] [i]: which functions a CPU profile spent its time in, by their own time and, with a third argument, by the time of all they called too.
const { profile = '', lines = 45, inclusive } = { profile: process.argv[2], lines: Number(process.argv[3] ?? 45), inclusive: process.argv[4] }
const { nodes, samples, timeDeltas } = JSON.parse(require('node:fs').readFileSync(profile, 'utf8'))
const byId = new Map(nodes.map((node) => [node.id, node]))
const parent = new Map(nodes.flatMap((node) => (node.children ?? []).map((child) => [child, node.id])))
const name = ({ callFrame: { functionName, url, columnNumber } }) => functionName + (url.includes('wasm') ? '' : ' [js]') + (functionName ? '' : `${url.slice(-30)}:${columnNumber}`)
const own = new Map(); const all = new Map(); let total = 0
samples.forEach((id, i) => {
  total += timeDeltas[i]
  own.set(name(byId.get(id)), (own.get(name(byId.get(id))) ?? 0) + timeDeltas[i])
  const seen = new Set()
  for (let at = id; at !== undefined; at = parent.get(at)) { const one = name(byId.get(at)); if (!seen.has(one)) { seen.add(one); all.set(one, (all.get(one) ?? 0) + timeDeltas[i]) } }
})
const show = (times, title) => { console.log(title); for (const [one, time] of [...times].sort((a, b) => b[1] - a[1]).slice(0, lines)) console.log(`${(100 * time / total).toFixed(1).padStart(5)}% ${one.slice(0, 150)}`) }
console.log('total ms', total / 1000); show(own, 'own'); if (inclusive) show(all, 'with what they called')
