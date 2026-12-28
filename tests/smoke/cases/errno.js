'use strict';
// Error numbers are Linux's: every one Node names, both as os.constants and as libuv hands them out, and in errors that happen.
const os = require('os'), util = require('util'), fs = require('fs'), net = require('net');
const numbers = os.constants.errno;
for (const name of Object.keys(numbers).sort()) console.log(name, numbers[name]);
for (const [n, [name, text]] of [...util.getSystemErrorMap()].sort((a, b) => a[0] - b[0])) console.log(n, name, text, util.getSystemErrorName(n));
const say = (e) => console.log(e.code, e.errno, e.message);
try { fs.statSync('/nowhere/x'); } catch (e) { say(e); }
try { fs.mkdirSync('/tmp'); } catch (e) { say(e); }
try { fs.readFileSync('/tmp'); } catch (e) { say(e); }
try { process.kill(2 ** 22); } catch (e) { say(e); }
try { fs.copyFileSync('/nowhere/x', '/tmp/y'); } catch (e) { say(e); }
net.connect({ host: '127.0.0.1', port: 1 }).on('error', say);
