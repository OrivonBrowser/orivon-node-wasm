'use strict'
// Loaded before a program with a package that reads `buffer.SlowBuffer` as it loads, such as every jwa before 1.4.2: version 25 took it away. This is what version 24 has.
const buffer = require('node:buffer')
if (buffer.SlowBuffer === undefined) {
  function SlowBuffer (length) { return buffer.Buffer.allocUnsafeSlow(length) }
  Object.setPrototypeOf(SlowBuffer.prototype, Uint8Array.prototype)
  Object.setPrototypeOf(SlowBuffer, Uint8Array)
  buffer.SlowBuffer = SlowBuffer
}
