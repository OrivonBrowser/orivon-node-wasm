// Transfers through ethers, read back by viem, indexed in SQLite and served as JSON.
const http = require('node:http')
const { DatabaseSync } = require('node:sqlite')
const { spawn } = require('node:child_process')
const { JsonRpcProvider, HDNodeWallet, Mnemonic, parseEther } = require('ethers')
const { createPublicClient, http: transport, formatEther } = require('viem')

async function main () {
  const chain = spawn('npx', ['hardhat', 'node'], { cwd: __dirname, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((resolve) => chain.stdout.on('data', (text) => { if (String(text).includes('Started HTTP')) resolve() }))
  const provider = new JsonRpcProvider('http://127.0.0.1:8545', 31337, { staticNetwork: true, cacheTimeout: -1 })
  const words = Mnemonic.fromPhrase('test test test test test test test test test test test junk')
  const [from, to] = [0, 1].map((n) => HDNodeWallet.fromMnemonic(words, `m/44'/60'/0'/0/${n}`))
  const signer = from.connect(provider)
  for (let n = 1; n <= 5; n++) await (await signer.sendTransaction({ to: to.address, value: parseEther(String(n)) })).wait()
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE transfer (block INTEGER, sender TEXT, receiver TEXT, ether TEXT)')
  const insert = db.prepare('INSERT INTO transfer VALUES (?, ?, ?, ?)')
  const client = createPublicClient({ transport: transport('http://127.0.0.1:8545') })
  const last = await client.getBlockNumber()
  for (let block = 1n; block <= last; block++) {
    for (const tx of (await client.getBlock({ blockNumber: block, includeTransactions: true })).transactions) insert.run(block, tx.from, tx.to, formatEther(tx.value))
  }
  http.createServer((request, response) => {
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify(request.url === '/sum' ? db.prepare('SELECT receiver, count(*) AS n, sum(ether) AS ether FROM transfer GROUP BY receiver').all() : db.prepare('SELECT * FROM transfer ORDER BY block').all()))
  }).listen(3000, () => console.log('indexer listening on 3000'))
  process.on('SIGTERM', () => { chain.kill(); process.exit(0) })
}
main()
