'use strict'
// registry.js <port>: an npm registry of three packages of its own: one plain, one that depends on it and has install scripts, one with a program. Every request goes to stdout.
const http = require('http'), crypto = require('crypto'), zlib = require('zlib')
const PORT = Number(process.argv[2])
const packages = {
  'plain-pkg': { 'package.json': { version: '1.2.3', main: 'index.js' }, 'index.js': 'module.exports = "plain"\n' },
  'scripted-pkg': {
    'package.json': { version: '1.0.0', scripts: { install: 'node install.js', postinstall: 'echo done-$npm_package_name > post.txt' }, dependencies: { 'plain-pkg': '^1.0.0' } },
    'install.js': 'require("fs").writeFileSync("built.txt", process.env.npm_lifecycle_event + " " + require("plain-pkg"))\n',
    'index.js': 'module.exports = require("fs").readFileSync(__dirname + "/built.txt", "utf8")\n'
  },
  'tool-pkg': { 'package.json': { version: '2.0.0', bin: { 'tool-pkg': 'cli.js' } }, 'cli.js': '#!/usr/bin/env node\nconsole.log("tool", process.argv.slice(2).join(","))\n' }
}
function tar (files) {
  const parts = []
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content), head = Buffer.alloc(512)
    head.write(`package/${name}`, 0); head.write('0000755\0', 100); head.write('0000000\0', 108); head.write('0000000\0', 116)
    head.write(body.length.toString(8).padStart(11, '0') + '\0', 124); head.write('00000000000\0', 136); head.write('        ', 148); head.write('0', 156); head.write('ustar\x0000', 257)
    head.write(head.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148)
    parts.push(head, body, Buffer.alloc((512 - body.length % 512) % 512))
  }
  return zlib.gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]))
}
const served = {}
for (const [name, files] of Object.entries(packages)) {
  const about = { name, ...files['package.json'] }, file = `/${name}-${about.version}.tgz`
  const bytes = tar({ ...files, 'package.json': JSON.stringify(about) })
  served[file] = bytes
  const dist = { tarball: `http://127.0.0.1:${PORT}${file}`, integrity: 'sha512-' + crypto.createHash('sha512').update(bytes).digest('base64'), shasum: crypto.createHash('sha1').update(bytes).digest('hex') }
  served[`/${name}`] = JSON.stringify({ name, 'dist-tags': { latest: about.version }, versions: { [about.version]: { ...about, hasInstallScript: about.scripts !== undefined, dist } } })
}
http.createServer((request, response) => {
  const found = served[request.url]
  if (typeof found === 'string' || found === undefined) response.setHeader('content-type', 'application/json')
  if (found === undefined && request.method !== 'POST') response.statusCode = 404
  response.end(found ?? '{}')
}).listen(PORT, '127.0.0.1', () => console.log('listening'))
