class Shape { #id; constructor(id) { this.#id = id; } get id() { return this.#id; } area() { return 0; } grow() { return this; } static of(i) { return i & 1 ? new Square(i) : new Circle(i); } }
class Square extends Shape { constructor(a) { super(a); this.a = a; } area() { return super.area() + this.a * this.a; } }
class Circle extends Shape { r = 1; constructor(r) { super(r); this.r = r; } area() { return super.area() + 3 * this.r * this.r; } grow() { this.r++; return super.grow(); } }
globalThis.run = () => { let s = 0; for (let i = 0; i < 40000; i++) { const x = Shape.of(i & 255); s = s + x.grow().area() + x.id | 0; if (x instanceof Circle) s++; } return s; };
