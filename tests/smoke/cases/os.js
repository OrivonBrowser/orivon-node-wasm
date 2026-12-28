const os = require('os'); console.log(os.platform(), os.EOL === '\n', os.cpus().length > 0, os.totalmem() > 0, os.endianness(), typeof os.uptime(), process.memoryUsage().rss > 0, os.tmpdir())
console.log(process.stdout.isTTY, process.cwd() !== '', process.title.length > 0, process.umask().toString(8), process.hrtime.bigint() > 0n)
