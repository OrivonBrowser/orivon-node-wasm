if (process.send) { process.send({ up: true }); process.on('message', (m) => { process.exit(m === 'bye' ? 5 : 6) }) } else console.log('alone')
