// Text nested deep, compiled in a Worker, whose stack in memory (4 MB, or what it asks for) is larger than the main thread's: what walks the tree or the graph after the parser has one stack of the
// engine all the same. A value, a RangeError or a SyntaxError is right, the end of the process is not. `node worker-nested.cjs [kind...]`: a Worker for each kind, a line for each.
'use strict'
const { Worker } = require('node:worker_threads')
const kinds = {
  array: n => '['.repeat(n) + ']'.repeat(n), object: n => '(' + '{a:'.repeat(n) + '1' + '}'.repeat(n) + ')', index: n => 'var o=[0];o' + '[o'.repeat(n) + '[0]' + ']'.repeat(n), paren: n => '('.repeat(n) + '1' + ')'.repeat(n),
  func: n => '(function(){return '.repeat(n) + '1' + '})'.repeat(n), arrow: n => 'a=>'.repeat(n) + '1', block: n => '{let a=1;()=>a;'.repeat(n) + '1' + '}'.repeat(n), class: n => '(' + 'class{static{('.repeat(n) + '1' + ')}}'.repeat(n) + ')',
  destruct: n => 'var ' + '{a:'.repeat(n) + 'a' + '}'.repeat(n) + '={}', params: n => '(function(' + '['.repeat(n) + 'a' + ']'.repeat(n) + '){})', template: n => '`${'.repeat(n) + '1' + '}`'.repeat(n), ternary: n => '0?1:'.repeat(n) + '1',
  loops: n => 'for(;0;)'.repeat(n) + '1', labels: n => Array.from({ length: n }, (_, i) => `l${i}:`).join('') + '1', tries: n => 'try{'.repeat(n) + '1' + '}finally{}'.repeat(n), awaits: n => '(async()=>' + 'await ('.repeat(n) + '1' + ')'.repeat(n) + ')',
  capture: n => 'new RegExp("' + '('.repeat(n) + 'a' + ')'.repeat(n) + '").test("a")', look: n => 'new RegExp("' + '(?='.repeat(n) + 'a' + ')'.repeat(n) + '").test("a")', behind: n => 'new RegExp("' + '(?<='.repeat(n) + 'a' + ')'.repeat(n) + '").test("a")',
  repeat: n => 'new RegExp("' + '(?:'.repeat(n) + 'a' + ')*'.repeat(n) + '").test("a")', either: n => 'new RegExp("' + '(?:b|'.repeat(n) + 'a' + ')'.repeat(n) + '").test("a")', optional: n => 'new RegExp("' + 'a?'.repeat(n) + '").test("a")', long: n => 'new RegExp("' + 'a+b'.repeat(n) + '").test("ab")'
}
const wanted = process.argv.slice(2).filter(a => a in kinds)
const next = names => { if (!names.length) return
  const [name] = names
  const w = new Worker(`const make = ${kinds[name]}; const said = new Set(); let deepest = 0
    for (const n of [500, 1000, 2000, 3000, 4500, 7000, 11000, 17000, 30000, 100000]) { try { (0, eval)(make(n)); deepest = n } catch (e) { if (e.name === 'TypeError') deepest = n; else said.add(e.name) } }
    console.log(${JSON.stringify(name)}, deepest >= 500 ? 'some' : 'none', [...said].every(s => s === 'RangeError' || s === 'SyntaxError') ? 'an error' : [...said].join(' '), process.env.NW_DEEPEST ? deepest : '')`, { eval: true, resourceLimits: process.env.NW_STACK_MB ? { stackSizeMb: +process.env.NW_STACK_MB } : undefined })
  w.on('error', e => console.log(name, 'ended by', e.name)); w.on('exit', () => next(names.slice(1))) }
next(wanted.length ? wanted : Object.keys(kinds))
