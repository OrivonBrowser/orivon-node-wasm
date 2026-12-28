// Writes src/ with 500 modules that import each other.
const fs = require('node:fs')
fs.mkdirSync('src/m', { recursive: true })
for (let i = 0; i < 500; i++) {
  const from = i === 0 ? [] : [...new Set([i >> 1, i - 1])]
  fs.writeFileSync(`src/m/f${i}.ts`, `${from.map((j) => `import { Item${j}, make${j} } from './f${j}.js'`).join('\n')}
export interface Item${i} { id: number; name: string; tags: readonly string[]; parent?: ${from.map((j) => `Item${j}`).join(' | ') || 'undefined'} }
export type Keys${i} = { [K in keyof Item${i} as \`get\${Capitalize<K>}\`]: () => Item${i}[K] }
export function make${i}(id: number): Item${i} { return { id, name: 'item' + String(id), tags: ['a', 'b'].map((t) => t + String(id))${from.length > 0 ? `, parent: id > 0 ? make${from[0]}(id - 1) : undefined` : ''} } }
export class Store${i}<T extends Item${i}> { readonly #all = new Map<number, T>()
  add(one: T): this { this.#all.set(one.id, one); return this }
  find(test: (one: T) => boolean): T | undefined { for (const one of this.#all.values()) if (test(one)) return one; return undefined }
  get size(): number { return this.#all.size } }
export const total${i} = [1, 2, 3].map(make${i}).reduce((sum, one) => sum + one.id, 0)${from.length > 0 ? ` + (make${from.at(-1)}(1)).id` : ''}
`)
}
const all = [...Array(500).keys()]
fs.writeFileSync('src/index.ts', `${all.map((i) => `import { total${i} } from './m/f${i}.js'`).join('\n')}\nconsole.log(${all.map((i) => `total${i}`).join(' + ')})\n`)
