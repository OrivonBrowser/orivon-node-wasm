setTimeout(() => console.log('timeout'), 500); setImmediate(() => console.log('immediate')); process.nextTick(() => console.log('tick'))
Promise.resolve().then(() => console.log('promise')); process.on('exit', (c) => console.log('exit', c))
