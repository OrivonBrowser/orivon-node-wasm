// Loaded before every Node.js that a package's own install script starts: `process` says what the program of the site says of itself, since a script
// chooses its sources and switches by it. The compiler and node-gyp are told by their options (tools.js).
'use strict'
const { arch, platform, versions, files = {} } = JSON.parse(process.env.ORIVON_ADDON_FOR ?? '{}')
const say = (name, value) => { if (value !== undefined) Object.defineProperty(process, name, { value, enumerable: true, configurable: true, writable: false }) }
say('arch', arch)
// Windows keeps its own: a path there is not one of Linux.
if (process.platform !== 'win32') say('platform', platform)
if (versions !== undefined) {
  say('versions', Object.freeze({ ...process.versions, ...versions }))
  say('version', `v${versions.node}`)
}
// Files of the site's system that a package reads to name what it builds, and reads again there to find it: which C library there is.
const fs = require('node:fs')
for (const [from, names] of [[fs, ['open', 'openSync', 'readFile', 'readFileSync']], [fs.promises, ['open', 'readFile']]]) {
  for (const name of names) {
    const own = from[name]
    from[name] = Object.assign(function (path, ...rest) { return Reflect.apply(own, this, [typeof path === 'string' && Object.hasOwn(files, path) ? files[path] : path, ...rest]) }, own)
  }
}
require('node:module').syncBuiltinESMExports()
// What Node.js says of the libraries of this computer, where the site's has none.
const report = process.report?.getReport
if (report !== undefined) {
  process.report.getReport = function (...args) {
    const said = Reflect.apply(report, this, args)
    const { glibcVersionRuntime, glibcVersionCompiler, ...header } = said.header
    return { ...said, header, sharedObjects: [] }
  }
}
