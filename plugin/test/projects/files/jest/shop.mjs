class Shop {
  constructor (clock = Date) { this.items = new Map(); this.clock = clock; this.log = [] }
  add (name, price) { if (!(price > 0)) throw new RangeError(`price of ${name}: ${price}`); this.items.set(name, price); this.log.push([this.clock.now(), 'add', name]); return this }
  total (names) { return names.reduce((sum, one) => sum + (this.items.get(one) ?? 0), 0) }
  async load (fetcher) { for (const { name, price } of await fetcher()) this.add(name, price); return this.items.size }
}
export { Shop }
export const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')
