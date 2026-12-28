// The text of a function of Node.js itself: its source is unpacked when it is first read (patch 0961), and reads as any string does.
process.removeAllListeners("warning")
const fs = require('fs'), src = fs.readFileSync.toString(), copy = Buffer.from(src).toString()
const nat = process.binding('natives'); 
function sum(s) { let t = 0; for (let i = 0; i < s.length; i++) t = (t * 31 + s.charCodeAt(i)) | 0; return t }
function at(s) { let t = ''; for (let i = 0; i < 200; i++) t += s[i] + s.at(-i - 1) + String.fromCodePoint(s.codePointAt(i)); return t }
const same = []
for (let r = 0; r < 60; r++) { same.push(sum(src) === sum(copy) && at(src) === at(copy)) }
const two = nat['internal/deps/acorn/acorn/dist/acorn'], twoCopy = Buffer.from(two).toString()
for (let r = 0; r < 12; r++) same.push(sum(two) === sum(twoCopy))
same.push(src === copy, two === twoCopy, src.split('\n').length === copy.split('\n').length, src.replace(/\w+/g, 'x') === copy.replace(/\w+/g, 'x'), two.indexOf('tokenizer') === twoCopy.indexOf('tokenizer'), two.normalize() === twoCopy.normalize(), JSON.stringify(src) === JSON.stringify(copy), Buffer.from(src, 'latin1').equals(Buffer.from(copy, 'latin1')), src.localeCompare(copy) === 0, new Map([[src, 1]]).get(copy) === 1, structuredClone(src) === copy, src.concat('a').slice(3) === copy.concat('a').slice(3), [...src].length === [...copy].length, parseInt(src.slice(9)) !== 0, src.toUpperCase() === copy.toUpperCase(), eval('(' + src.replace('readFileSync', '') + ')').length === 2)
console.log(same.every(Boolean), same.length, require('util').inspect(class A extends fs.ReadStream {}))
