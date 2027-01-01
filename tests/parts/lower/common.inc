// What the tests of this folder share: show(v) prints any value the same in every engine, sweep() asks functions with every mixture of receivers and arguments.
// `d8 sweep-x.js -- <text>` prints each answer of the functions whose name holds the text, where the test itself prints a hash of many.
var samples = 3; var only = typeof arguments !== 'undefined' && arguments.length ? arguments[0] : undefined;
var show = (() => {
  const R = Reflect, tagOf = Object.prototype.toString, ta = Object.getPrototypeOf(Uint8Array), getTag = Object.getOwnPropertyDescriptor(ta.prototype, Symbol.toStringTag).get;
  const bytes = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength').get, shared = Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, 'byteLength').get;
  const mapEach = Map.prototype.forEach, setEach = Set.prototype.forEach, time = Date.prototype.getTime, apply = R.apply, str = String, join = Array.prototype.join, has = Object.prototype.hasOwnProperty;
  const is = (f, v) => { try { apply(f, v, []); return true; } catch { return false; } };
  const text = (s) => { if (s.length > 90) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; s = s.slice(0, 40) + '..' + s.length + '#' + h; } let o = ''; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o += c < 32 || c > 126 ? '\\' + c.toString(16) + ';' : s[i]; } return o; };
  const go = (v, depth) => {
    if (typeof v === 'string') return "'" + text(v) + "'"; if (typeof v === 'bigint') return text(str(v)) + 'n'; if (typeof v === 'symbol') return text(str(v)); if (Object.is(v, -0)) return '-0';
    if (v === null || typeof v !== 'object' && typeof v !== 'function') return str(v);
    if (typeof v === 'function') { try { return 'fn:' + str(v.name) + '/' + str(v.length); } catch { return 'fn'; } }
    try {
      const kind = apply(getTag, v, []);
      if (kind) { const n = v.length, o = []; for (let i = 0; i < n && i < 12; i++) o.push(go(v[i], 0)); let h = 7; for (let i = 12; i < n; i++) h = (h * 31 + Number(v[i])) | 0; return kind + '(' + n + '@' + v.byteOffset + ')[' + apply(join, o, [',']) + (n > 12 ? ',#' + h : '') + ']'; }
      if (is(bytes, v)) return 'AB' + v.byteLength + (v.resizable ? '/' + v.maxByteLength : '') + (v.detached ? 'detached' : '') + (depth && v.byteLength ? go(new Uint8Array(v), 0) : '');
      if (is(shared, v)) return 'SAB' + v.byteLength + (v.growable ? '/' + v.maxByteLength : '');
      if (is(time, v)) return 'Date(' + apply(time, v, []) + ')';
      if (v instanceof Error) return 'E:' + str(v.name) + ':' + text(str(v.message).replace(/^[^]* is not (a constructor|a function|iterable)/, '? is not $1')) + (has.call(v, 'cause') ? '<' + go(v.cause, 0) : '') + (v instanceof AggregateError && depth ? go(v.errors, depth - 1) : '');
      const proto = R.getPrototypeOf(v), name = proto === null ? 'null' : proto === Object.prototype ? '' : apply(tagOf, v, []).slice(8, -1);
      if (depth <= 0) return name + '{}';
      if (is(mapEach.bind(v, () => {}), v)) { const o = []; apply(mapEach, v, [(x, k) => { o.push(go(k, depth - 1) + '=>' + go(x, depth - 1)); }]); return 'Map{' + apply(join, o, [',']) + '}'; }
      if (is(setEach.bind(v, () => {}), v)) { const o = []; apply(setEach, v, [(x) => { o.push(go(x, depth - 1)); }]); return 'Set{' + apply(join, o, [',']) + '}'; }
      const list = Array.isArray(v), o = [], n = list ? v.length : 0;
      if (list) for (let i = 0; i < n && i < 20; i++) o.push(i in v ? go(v[i], depth - 1) : '~');
      let more = 0; for (const k of R.ownKeys(v)) { if (list && (k === 'length' || typeof k === 'string' && k >>> 0 < 20 && str(k >>> 0) === k)) continue; if (++more > 14) break; const d = R.getOwnPropertyDescriptor(v, k); if (!d) continue; const f = (d.writable ?? !!d.set ? '' : 'r') + (d.enumerable ? '' : 'h') + (d.configurable ? '' : 'c'); o.push((typeof k === 'symbol' ? '@' : '') + text(str(k)) + (f ? '!' + f : '') + ':' + (has.call(d, 'value') ? go(d.value, depth - 1) : 'accessor')); }
      if (/Iterator|Generator|Helper/.test(name) && !has.call(v, 'next') && typeof v.next === 'function') { for (let i = 0; i < 6; i++) { const x = v.next(); if (typeof x !== 'object' || x.then) break; o.push(x.done ? 'done' : go(x.value, depth - 1)); if (x.done) break; } }
      const extra = R.isExtensible(v) ? '' : '#fixed'; return (list ? '' : name) + (list ? '[' : '{') + apply(join, o, [',']) + (list ? (n > 20 ? '..' + n : '') + ']' : '}') + extra;
    } catch (e) { return 'unshown:' + (e && e.name) + ':' + text(str(e && e.message)); }
  };
  return (v, depth = 3) => go(v, depth);
})();
var attempt = (f) => { try { return show(f()); } catch (e) { return '!' + show(e); } };
var say = (name, f) => print(name + ' ' + attempt(f));
// `functions`: [name, function, receivers, tuples]; receivers and arguments are made anew for each call. `how`: r.name(...), f.call(r, ...) or new f(...).
var sweep = (() => { const makers = new Map(); const caller = (n, how, name) => { const key = how + n + (how === 'method' ? name : ''); const a = Array.from({ length: n }, (_, i) => 'a' + i).join(); return Function('f', 'r', 'a', `'use strict'; const [${a}] = a; return ${how === 'method' ? `r[${typeof name === 'symbol' ? 'f.key' : JSON.stringify(name)}](${a})` : how === 'new' ? `new f(${a})` : how === 'get' ? `f.call(r)` : `f.call(r${n ? ',' : ''}${a})`}`); };
  return (name, f, key, receivers, tuples, how = 'method') => { if (only !== undefined && !name.includes(only)) return;
    receivers.forEach((make, ri) => { const callers = [], out = []; let hash = 7, count = 0; const lines = [];
      for (const tuple of tuples) { const r = make(), args = tuple.map((m) => m()), direct = how === 'method' && typeof key === 'string' && r !== null && r !== undefined && (() => { try { return r[key] === f; } catch { return false; } })();
        const slot = (direct ? 100 : 0) + args.length, call = callers[slot] ??= caller(args.length, direct ? 'method' : how === 'method' ? 'call' : how, key); let s; try { s = show(call(f, r, args)); } catch (e) { s = '!' + show(e); } const after = r !== null && typeof r === 'object' ? show(r, 2) : ''; const line = s + (after ? ' ' + after : '');
        if (only !== undefined) lines.push(`${name}.${ri}(${args.map((x) => show(x, 1)).join()}) ${line}`); for (let i = 0; i < line.length; i++) hash = (hash * 31 + line.charCodeAt(i)) | 0; if (count++ % 17 === 3 && out.length < samples) out.push(line.slice(0, 100)); }
      if (only !== undefined) lines.forEach((l) => print(l)); else print(`${name}.${ri} ${count} ${hash} ${out.join(' ; ')}`); }); };
})();
var product = (...lists) => lists.reduce((all, list) => all.flatMap((t) => list.map((x) => [...t, x])), [[]]);
// The functions of an object: [name, function, key, 'method' | 'get'].
var functionsOf = (label, o, leave = []) => Reflect.ownKeys(o).flatMap((k) => { if (leave.includes(k) || k === 'constructor') return []; const d = Object.getOwnPropertyDescriptor(o, k), n = label + '.' + String(k), l = []; if (typeof d.value === 'function') l.push([n, d.value, k, 'method']); if (d.get) l.push([n + '.get', d.get, k, 'get']); if (d.set) l.push([n + '.set', d.set, k, 'call']); return l; });
var V = { u: () => undefined, n: () => null, t: () => true, z: () => 0, mz: () => -0, one: () => 1, m1: () => -1, three: () => 3, f: () => 1.5, nan: () => NaN, inf: () => Infinity, minf: () => -Infinity, i31: () => 2 ** 31, mi31: () => -(2 ** 31) - 1, i30: () => 2 ** 30, u32: () => 2 ** 32 + 1, i53: () => 2 ** 53, s: () => '', a: () => 'a', s3: () => '3', uni: () => '\u00e9\ud835\udcb3', b1: () => 1n, bbig: () => -(2n ** 64n) + 3n, sym: () => Symbol.iterator, arr: () => [], holes: () => [1, , 3], dbl: () => [1.5, , 2.5], o: () => ({}), like: () => ({ length: 2, 0: 'x', 1: 'y' }), vo: () => ({ valueOf() { return 2; } }), ts: () => ({ toString() { return 'ab'; }, valueOf: undefined }), thr: () => ({ get valueOf() { throw new EvalError('v'); }, get toString() { throw new EvalError('t'); } }), id: () => (x) => x, cmp: () => (a, b) => (a > b) - (a < b), fthr: () => () => { throw new URIError('cb'); }, date: () => new Date(86400000), re: () => /a(b)?/g, ta: () => new Uint8Array([3, 1, 2]), map: () => new Map([[1, 2]]), proxy: () => new Proxy([5, 6], {}) };
var all = Object.values(V);
