class Emitter {
  constructor() { this.on_ = new Map(); }
  on(n, f) { let l = this.on_.get(n); if (l === undefined) this.on_.set(n, l = []); l.push(f); return this; }
  emit(n, ...args) { const l = this.on_.get(n); if (l === undefined) return false; for (let i = 0; i < l.length; i++) Reflect.apply(l[i], this, args); return true; }
}
globalThis.run = () => {
  let s = 0; const e = new Emitter(); e.on('data', x => { s = s + x | 0; }).on('data', function (x, y) { s = s + y | 0; if (this !== e) throw 1; }).on('end', () => s++);
  const bound = e.emit.bind(e, 'data'); for (let i = 0; i < 50000; i++) { e.emit('data', i, 2); bound(1, 2); if (!e.emit('none')) s++; e.emit('end'); } return s;
};
