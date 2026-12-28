'use strict'
// Loaded before a program whose packages call `request.headers.hasOwnProperty`: from version 27 on that object has no prototype.
const http = require('node:http')
const emit = http.Server.prototype.emit
http.Server.prototype.emit = function (event, message, ...rest) {
  if (message instanceof http.IncomingMessage && Object.getPrototypeOf(message.headers) === null) Object.setPrototypeOf(message.headers, Object.prototype)
  return emit.call(this, event, message, ...rest)
}
