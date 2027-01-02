// Flags: --allow-natives-syntax --js-base-64 --js-immutable-arraybuffer --js-explicit-resource-management
// Tiers: ignition sparkplug maglev turbofan turbolev default
// Library calls that no other run made: each prints what it computes.
const t = (name, f) => { try { print(name, String(f())); } catch (e) { print(name, 'throws', e.constructor.name); } };
for (let round = 0; round < 3; round++) {
  const m = /(a)(b)(c)(d)(e)(f)(g)(h)(i)/.exec('xxabcdefghiyy');
  t('captures', () => [RegExp.$1, RegExp.$2, RegExp.$3, RegExp.$4, RegExp.$5, RegExp.$6, RegExp.$7, RegExp.$8, RegExp.$9, RegExp.lastParen, RegExp.leftContext, RegExp.rightContext].join());
  t('input', () => { RegExp.input = 'other' + round; return RegExp.input + RegExp.$_; });
  for (let n = 0; n < 40; n += 7) { const a = Uint8Array.from({ length: n }, (_, i) => (i * 37 + round) & 255);
    t('b64', () => a.toBase64() + ' ' + a.toBase64({ alphabet: 'base64url', omitPadding: true }) + ' ' + a.toHex());
    t('from', () => [Uint8Array.fromBase64(a.toBase64()).join(), Uint8Array.fromHex(a.toHex()).join()].join('/'));
    t('set', () => { const b = new Uint8Array(20), c = new Uint8Array(20); const x = b.setFromBase64(a.toBase64()), y = c.setFromHex(a.toHex()); return [x.read, x.written, b, y.read, y.written, c].join(); }); }
  t('badb64', () => Uint8Array.fromBase64('a*b')); t('badhex', () => new Uint8Array(4).setFromHex('0g'));
  const ab = new Uint8Array([1, 2, 3, 4, 5, 6]).buffer;
  t('slice', () => new Uint8Array(ab.sliceToImmutable(1, -1)).join());
  t('immutable', () => { const i = ab.transferToImmutable(); return [ab.detached, i.immutable, new ArrayBuffer(1).immutable, i.byteLength, new Uint8Array(i).join()].join(); });
  t('proto', () => { const P = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())); const c = P.constructor; P.constructor = 7 + round; const r = [typeof c, P.constructor].join(); P.constructor = c; return r; });
  t('tag', () => { const P = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())); const o = Object.create(P); o[Symbol.toStringTag] = 'z'; return String(o) + P[Symbol.toStringTag]; });
  t('empty', () => [Function.prototype(), Function.prototype.name.length, Math.max.apply.call(Function.prototype)].join());
  t('poison', () => Function.prototype.caller); t('poison2', () => Object.getOwnPropertyDescriptor(Function.prototype, 'arguments').get.call(null));
  t('typedbase', () => new (Object.getPrototypeOf(Int8Array))());
  t('lower', () => String.prototype.toLowerCase.call(null)); t('indexof', () => String.prototype.indexOf.call(undefined, 'a'));
  t('dv1', () => new DataView(new ArrayBuffer(2)).getInt32(0)); t('dv2', () => { const b = new ArrayBuffer(8), d = new DataView(b); b.transfer(); return d.getInt8(0); });
  t('dv3', () => DataView.prototype.getInt8.call({}, 0));
  t('boolvalue', () => [Boolean.prototype.valueOf.call(true), new Boolean(round).valueOf()].join());
  t('arr', () => [new Array().length, Array().length].join());
  t('keyedhas', () => { const f = function (a, b) { return [0 in arguments, b in arguments, 'length' in arguments].join(); }; let r = ''; for (let i = 0; i < 6; i++) r += f(1, i % 3) + ';'; return r; });
  t('copy', () => { let r; for (let i = 0; i < 20; i++) { const { a, ...rest } = { a: 1, b: i, [i % 3]: 2 }; r = JSON.stringify(rest); } return r; });
  t('console', () => { console.debug('d'); console.info('i'); console.warn('w'); console.error('e'); console.assert(true, 'no'); console.profile('p'); console.profileEnd('p'); console.assert(false, 'yes'); return 'ok'; });
  t('callsite', () => { const old = Error.prepareStackTrace; Error.prepareStackTrace = (e, s) => s.slice(0, 2).map((c) => [c.getTypeName(), c.getMethodName(), c.getFunctionName(), c.getEvalOrigin(), c.getEnclosingLineNumber(), c.getEnclosingColumnNumber(), c.getPromiseIndex(), c.isPromiseAll(), c.isEval(), String(c)].join()).join(';');
    const o = { meth() { return eval('new Error().stack'); } }; const r = o.meth(); Error.prepareStackTrace = old; return r.replace(/\S*rare-library\.js/g, 'F'); });
}
(async () => {
  const AP = Object.getPrototypeOf(Object.getPrototypeOf(async function* () {}).prototype);
  let done = 0; const o = Object.create(AP); o.return = () => { done++; return 5; };
  print('dispose', await o[Symbol.asyncDispose](), done, await Object.create(AP)[Symbol.asyncDispose]());
  const sync = { [Symbol.iterator]() { return { next: () => ({ done: false, value: 1 }), return: () => ({ done: true }) }; } };
  async function* g() { try { yield* sync; } catch (e) { print('delegated throw', e.constructor.name); } }
  const it = g(); await it.next(); try { await it.throw(new RangeError('x')); } catch (e) { print('outer', e.constructor.name); }
  const AGF = Object.getPrototypeOf(async function* () {}).constructor; const made = AGF('a', 'yield a; yield a + 1'); const r = []; for await (const v of made(3)) r.push(v); print('agf', r.join());
  const all = Promise.all([1, 2].map(async (i) => { await 0; if (i === 2) throw new Error('p'); return i; })); try { await all; } catch (e) { print('all', e.message); }
})();
