// Recursions of C++ over what a page may give V8, deeper than any stack: a RangeError or a SyntaxError is right, the end of the process is not.
const R = (s, n) => s.repeat(n);
const T = {
  capture: n => new RegExp(R('(', n) + 'A' + R(')', n)).test('A'),
  sequence: n => new RegExp('(?=(a))' + R('(?:a|b)', n)).test('a'),
  classes: n => new RegExp(R('[', n) + 'A' + R(']', n), 'v').test('A'),
  array: n => eval(R('[', n) + R(']', n)).length,
  paren: n => eval(R('(', n) + '1' + R(')', n)),
  func: n => typeof eval(R('(function(){return ', n) + '1' + R('})', n)),
  arrow: n => typeof eval(R('a=>', n) + '1'),
  block: n => eval(R('{', n) + '1' + R('}', n)),
  elseif: n => eval(R('if(0);else ', n) + '1'),
  add: n => eval('1' + R('+1', n)),
  addright: n => { const x = 1; return eval(R('x+(', n) + 'x' + R(')', n)); },
  pow: n => { let x = 1; return eval(R('x**', n) + 'x'); },
  not: n => eval(R('!', n) + '1'),
  cond: n => eval(R('0?1:', n) + '2'),
  comma: n => eval('1' + R(',1', n)),
  member: n => { try { eval('({})' + R('.a', n)); } catch (e) { if (e instanceof TypeError) return 1; throw e; } },
  call: n => { const f = () => f; return typeof eval('f' + R('()', n)); },
  nestcall: n => { const f = x => x; return eval(R('f(', n) + '1' + R(')', n)); },
  template: n => eval(R('`${', n) + '1' + R('}`', n)).length,
  object: n => typeof eval('(' + R('{a:', n) + '1' + R('}', n) + ')'),
  classexpr: n => typeof eval('(' + R('class{static x=', n) + '1' + R('}', n) + ')'),
  assign: n => { let a; return eval(R('a=', n) + '1'); },
  jsonparse: n => JSON.parse(R('[', n) + R(']', n)).length,
  jsonstring: n => { let a = []; for (let i = 0; i < n; i++) a = [a]; return JSON.stringify(a).length; },
  tostring: n => { let a = []; for (let i = 0; i < n; i++) a = [a]; return String(a).length; },
  proxy: n => { let p = {}; for (let i = 0; i < n; i++) p = new Proxy(p, {}); return p.x; },
  proxyproto: n => { let p = {}; for (let i = 0; i < n; i++) p = new Proxy(p, {}); return Object.isExtensible(p) && Object.keys(p).length === 0; },
  bound: n => { let f = () => 3; for (let i = 0; i < n; i++) f = f.bind(1); return f() + f.name.length; },
  cons: n => { let s = 'ab'; for (let i = 0; i < n; i++) s = i & 1 ? s + 'cdefghijklmnop' : 'cdefghijklmnop' + s; return s.charCodeAt(9) + s.length; },
};
for (const kind in T) {
  for (const n of [1000, 3000, 9000, 30000]) { try { T[kind](n); } catch (e) { if (!(e instanceof RangeError || e instanceof SyntaxError)) print(kind, e); } }
  print(kind);
}
