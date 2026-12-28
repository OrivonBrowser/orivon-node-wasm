import('node:path').then((p) => console.log(p.join('/a', '../b')))
console.log(require('crypto').createHash('sha256').update('x').digest('hex'), require('zlib').gunzipSync(require('zlib').gzipSync('zip')).toString())
console.log(new Intl.NumberFormat('en-US').format(1234567.891), 'É'.normalize('NFD').length, new URL('http://ex.ämple/a b').href)
console.log(require('util').inspect(new Error('no').message), Buffer.from('héllo').toString('base64'), structuredClone({ a: [1n] }))
