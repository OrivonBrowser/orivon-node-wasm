// Flags: --allow-natives-syntax --expose-gc --wasm-wasmfx
// Limit: 120
// Made by make.mjs from compose.body. Recursions over several stacks of the engine: each kind of call, with each thing that may happen at the bottom, and somebody who catches. The place they run in: continuation.
const main = () => {
  // --- a module: calls a function of JavaScript, plainly, on a continuation, on one that is suspended before and after, and waits for a promise
  const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)]));
  const section = (id, body) => [id, ...leb(body.length), ...body], REF = 0x6f, get = i => [0x20, i], set = i => [0x21, i], call = i => [0x10, i], END = 0x0b, cont = [0x63, 5], f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), END]; return [...leb(b.length), ...b]; };
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
    ...section(1, vec([[0x60, 2, REF, REF, 1, REF], [0x60, 1, REF, 1, REF], [0x60, 0, 1, REF], [0x60, 0, 0], [0x5d, 0], [0x5d, 2]])),
    ...section(2, vec([[...str('m'), ...str('next'), 0, 1], [...str('m'), ...str('pair'), 0, 0], [...str('m'), ...str('wait'), 0, 1], [...str('m'), ...str('mid'), 0, 3]])), ...section(3, vec([[0], [0], [0], [0], [0]])), ...section(13, vec([[0, 3]])),
    ...section(7, vec(['run', 'cont', 'body', 'contwait', 'waits'].map((n, i) => [...str(n), 0, 4 + i]))),
    ...section(10, vec([
      f([], get(1), get(0), call(0), call(1)),
      f([], get(0), get(1), 0xd2, 4, 0xe0, 4, 0xe3, 4, 0),
      f([[1, REF]], 0xe2, 0, get(0), call(0), set(2), 0xe2, 0, get(1), get(2), call(1)),
      f([[1, ...cont]], [0x02, ...cont], get(0), get(1), 0xd2, 6, 0xe0, 4, 0xe3, 4, 1, 0, 0, 0, 0x0f, END, set(2), call(3), [0x02, ...cont], get(2), 0xe3, 5, 1, 0, 0, 0, 0x0f, END, set(2), call(3), get(2), 0xe3, 5, 0),
      f([], get(1), get(0), call(0), call(2), call(1)),
    ]))]);
  const later = [];
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { next: f => f(), pair: (k, r) => k.ok === 1 ? r : 'LOST', mid: () => { gc({ type: 'minor' }); }, wait: new WebAssembly.Suspending(x => typeof x === 'number' && x >= 0 ? Promise.resolve(x) : Promise.reject(new Error('refused ' + x))) } }).exports;
  const promising = WebAssembly.promising(wasm.waits), viaWasm = (name, next) => wasm[name](next, { ok: 1 });
  const clone = next => d8.serializer.deserialize(d8.serializer.serialize({ get x() { return next(); } })).x;
  const wait = (name, promise) => later.push(promise.then(v => name + ' ' + v, e => name + ' ' + e.name + ' ' + e.message));

  // --- how a frame calls the next one, and how deep: a third of what native V8 has room for, or less
  const kinds = {
    plain: ['return NEXT;', 2600], construct: ['return new (class { constructor() { this.v = NEXT; } })().v;', 1100], map: ['return [1].map(() => NEXT)[0];', 900], sort: ['let r; [2, 1].sort(() => { r ??= NEXT; return 0; }); return r;', 600],
    getter: ['return ({ get x() { return NEXT; } }).x;', 1200], proxyGet: ['return new Proxy({}, { get() { return NEXT; } }).x;', 900], proxyApply: ['return new Proxy(() => 0, { apply() { return NEXT; } })();', 900],
    toString: ["return +('' + { toString() { return '' + NEXT; } });", 900], valueOf: ['return 1 * { valueOf() { return NEXT; } };', 900], replace: ["return +'a'.replace('a', () => NEXT);", 300], replaceRegExp: ["return +'a'.replace(/a/g, () => NEXT);", 300],
    json: ['return +JSON.stringify({ toJSON() { return NEXT; } });', 60], reviver: ["return JSON.parse('1', () => NEXT);", 300], iterator: ['return [...{ [Symbol.iterator]() { const v = NEXT; let i = 0; return { next: () => ({ value: v, done: i++ > 0 }) }; } }][0];', 800],
    generator: ['return [...(function* () { yield NEXT; })()][0];', 600], evals: ["return eval('NEXT');", 250], apply: ['return Reflect.apply((a, b) => a + b, null, [0, NEXT]);', 900], bound: ['return ((a, b) => a + b()).bind(null, 0)(() => NEXT);', 1000],
    reduce: ['return [1, 2].reduce(() => NEXT);', 900], typedSort: ['let r; new Int8Array([2, 1]).sort(() => { r ??= NEXT; return 0; }); return r;', 400], symbolReplace: ["return +'a'.replace({ [Symbol.replace]() { return '' + NEXT; } }, '');", 800],
    executor: ['let r, failed, e; new Promise(() => { try { r = NEXT; } catch (x) { failed = true; e = x; } }); if (failed) throw e; return r;', 700], async: ['let r, failed, e; (async () => { try { r = NEXT; } catch (x) { failed = true; e = x; } })(); if (failed) throw e; return r;', 700],
    spread: ['return Math.max(...[-1, NEXT]);', 900], clone: ['return clone(() => NEXT);', 80], wasm: ["return viaWasm('run', () => NEXT);", 500], cont: ["return viaWasm('cont', () => NEXT);", 30], contwait: ["return viaWasm('contwait', () => NEXT);", 20],
  };
  // --- what the frames believe, until the bottom changes it
  let K = 0; const shape = { __proto__: { k: 0 } };
  const forget = () => { K = K + 1 & 1; Object.setPrototypeOf(shape, { k: 1 - K }); };   // K + shape.k is 1 after it, always
  let endless = n => endless(n + 1) + 1;
  const kept = [];
  const nest = (a, b, n) => a.repeat(n) + '1' + b.repeat(n);
  const bottoms = {
    value: () => 0, throws: () => { throw new Error('low'); }, range: () => endless(0), caught: () => { try { endless(0); } catch (e) { return e instanceof RangeError ? 0 : 9; } },
    gc: () => { gc({ type: 'minor' }); gc(); return 0; }, deopt: () => { forget(); return 0; }, deoptThrow: () => { forget(); throw new TypeError('gone'); }, deoptGc: () => { forget(); gc(); return 0; },
    stack: () => { const l = Error.stackTraceLimit; Error.stackTraceLimit = Infinity; const o = {}; Error.captureStackTrace(o); const n = o.stack.split('\n').length; Error.stackTraceLimit = l; return n > 20 ? 0 : n; },
    prepare: () => { Error.prepareStackTrace = (e, frames) => { gc({ type: 'minor' }); return frames.length + typeof frames[2].getFunctionName(); }; try { return new Error('x').stack.startsWith('10') ? 0 : 9; } finally { Error.prepareStackTrace = undefined; } },
    regexp: () => new RegExp(nest('(?:', ')?', 300)).test('1') && /^(?:(a)|b|(c))*$/.exec('abc'.repeat(50))[2] === 'c' ? 0 : 9, parse: () => eval(nest('(', ')', 300)) + (0, eval)(nest('[', ']', 200)).length - 2, jsonDeep: () => JSON.stringify(JSON.parse(nest('[', ']', 500))).length - 1001,
    parseRange: () => { try { (0, eval)(nest('(', ')', 100000)); } catch (e) { return e instanceof RangeError ? 0 : 9; } return 8; }, noSuspender: () => { try { wasm.waits(() => 0, { ok: 1 }); return 9; } catch (e) { return e instanceof WebAssembly.SuspendError ? 0 : 8; } },
    waits: () => { wait('w', promising(() => 5, { ok: 1 })); return 0; }, rejects: () => { wait('r', promising(() => -5, { ok: 1 })); return 0; }, waitsThrow: () => { wait('t', promising(() => { throw new Error('before'); }, { ok: 1 })); throw new Error('beside'); },
    generatorHeld: () => { const g = (function* (a, b) { try { yield a; yield a + b.v; } finally { kept.push(-1); } })(1, { v: 2 }); g.next(); kept.push(g); return 0; }, asyncHeld: () => { wait('a', (async o => { await 0; o.v++; await null; gc({ type: 'minor' }); return o.v; })({ v: 1 })); return 0; },
  };
  const finals = { count: 0 };
  const catchers = {
    top: (body) => `(function go(n) { if (n === 0) return bottom(); const o = { n }, d = n + 0.5; const step = () => { ${body} }; const r = step(); if (o.n !== n || d - 0.5 !== n) lost(); return r + K * 0 + shape.k * 0; })`,
    mid: (body) => `(function go(n) { if (n === 0) return bottom(); const o = { n }, d = n + 0.5; const step = () => { ${body} }; let r; if (n === half) { try { r = step(); } catch (e) { r = seen(e); } } else r = step(); if (o.n !== n || d - 0.5 !== n) lost(); return r + K * 0; })`,
    finals: (body) => `(function go(n) { if (n === 0) return bottom(); const o = { n }, d = n + 0.5; const step = () => { ${body} }; try { return step() + shape.k * 0; } finally { finals.count++; if (o.n !== n || d - 0.5 !== n) lost(); } })`,
    rethrow: (body) => `(function go(n) { if (n === 0) return bottom(); const o = { n }, d = n + 0.5; const step = () => { ${body} }; try { return step(); } catch (e) { finals.count += K + shape.k > 1 ? 1 : 1; if (o.n !== n || d - 0.5 !== n) lost(); throw e; } })`,
    replace: (body) => `(function go(n) { if (n === 0) return bottom(); const o = { n }, d = n + 0.5; const step = () => { ${body} }; try { return step(); } catch (e) { if (o.n !== n || d - 0.5 !== n) lost(); throw n % 7 ? e : Object.assign(new Error(e.message), { name: e.name }); } })`,
  };
  const lost = () => { print('LOST a value of a frame'); };
  const seen = e => { K = K; return e.name === 'Error' && e.message === 'low' ? 100 : e.name.length * 1000; };
  let bottom, half;
  const names = Object.keys(catchers), only = typeof ONLY === 'undefined' ? '' : ONLY;
  const one = (kind, how, name, scale) => {
    const [body, n] = kinds[kind], depth = Math.max(4, Math.floor(n * scale)); half = depth >> 1; bottom = bottoms[name]; finals.count = 0;
    let said; try { said = eval(catchers[how](body.replaceAll('NEXT', 'go(n - 1)')))(depth); } catch (e) { said = `${e.name}:${e instanceof RangeError || e.name === 'RangeError' ? '' : e.message}`; }
    return `${said}${finals.count ? '+' + (finals.count === depth ? 'all' : finals.count > depth ? 'all' : `${finals.count} of ${depth}`) : ''}`;
  };
  const run = (scale = 1, turn = 0, without = '') => {
    let k = turn; for (const kind of Object.keys(kinds)) { let line = kind; let b = k++; for (const name of Object.keys(bottoms)) { const how = names[b++ % 5]; if (name !== without && `${kind}/${name}/${how}`.includes(only)) line += ` ${one(kind, how, name, scale)}`; } print(line); }
    print('held', kept.splice(0).map(g => typeof g === 'number' ? g : [g.next().value, g.return(7).value].join()).join(' '));
  };
  const end = async () => { const said = {}; for (const l of await Promise.all(later.splice(0))) said[l] = (said[l] ?? 0) + 1; print(JSON.stringify(said)); };
  return { run, end, wasm, WebAssembly };
};
const place = 'continuation';
const places = {
  main: async () => { const m = main(); m.run(1, 0); await m.end(); },
  deep: async () => { const m = main(); const down = n => n === 0 ? m.run(0.6, 1) : (down(n - 1), 0); down(3000); await m.end(); },
  generator: async () => { const m = main(); const g = (function* () { yield 1; yield* (function* () { yield 2; m.run(0.8, 2); yield 3; })(); })(); const down = n => n === 0 ? g.next().value : down(n - 1); print(down(1500), down(0), down(1200), g.next().done); await m.end(); },
  async: async () => { const m = main(); const down = async n => { if (n === 0) { await 0; m.run(0.8, 3); return 1; } return await down(n - 1) + 1; }; print(await down(700)); await m.end(); },
  timer: () => new Promise(done => { setTimeout(() => { const m = main(); m.run(1, 4); m.end().then(done); }, 0); }),
  promising: async () => { const m = main(); for (const without of ['noSuspender', '']) print(await m.WebAssembly.promising(m.wasm.waits)(() => { m.run(0.8, 1, without); return 6; }, { ok: 1 }).catch(e => e.message)); await m.end(); },
  continuation: async () => { const m = main(); print(m.wasm.contwait(() => { m.run(0.8, 2); return 6; }, { ok: 1 })); await m.end(); },
  realm: async () => { const r = Realm.createAllowCrossRealmAccess(); const m = Realm.eval(r, `(${main})()`); m.run(1, 3); await m.end(); },
};
if (place === 'worker') {
  const w = new Worker(`onmessage = () => { postMessage('started'); }; const main = ${main}; const m = main(); m.run(1, 4); m.end().then(() => { postMessage('end'); });`, { type: 'string' });
  print(w.getMessage()); w.terminate();
} else places[place]().then(() => print('end'), e => print('FAILED', e));
