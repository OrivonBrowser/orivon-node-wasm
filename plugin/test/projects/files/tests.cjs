// node tests.cjs jest|vitest: writes test/ with 30 tests of lib/shop.js, and for vitest the module itself.
if (process.argv[2] === 'vitest') require('node:fs').copyFileSync(`${__dirname}/jest/shop.mjs`, 'lib/shop.js')
const fs=require('fs');const kind=process.argv[2];const fn=kind==='jest'?'jest.fn':'vi.fn',ns=kind==='jest'?'jest':'vi';
const head=kind==='jest'?`const { Shop, slug } = require('../lib/shop')\nconst fs = require('fs'); const os = require('os'); const path = require('path')\n`:`import { describe, test, expect, vi } from 'vitest'\nimport { Shop, slug } from '../lib/shop.js'\nimport fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'\n`;
for(let k=0;k<5;k++)fs.writeFileSync(`test/shop${k}.test.js`,head+`describe('shop ${k}', () => {
  test('adds', () => { expect(new Shop().add('a', ${k+1}).total(['a', 'a'])).toBe(${2*(k+1)}) })
  test('refuses', () => { expect(() => new Shop().add('a', -${k})).toThrow(RangeError) })
  test('loads', async () => { const get = ${fn}(async () => [{ name: 'x', price: 1 }, { name: 'y', price: 2 }]); const shop = new Shop(); expect(await shop.load(get)).toBe(2); expect(get).toHaveBeenCalledTimes(1) })
  test('slug', () => { expect(slug('Crème Brûlée ${k}!')).toMatchInlineSnapshot(\`"cre-me-bru-le-e-${k}"\`) })
  test('time', () => { ${ns}.useFakeTimers({ now: 5000 }); const shop = new Shop().add('t', 1); expect(shop.log).toEqual([[5000, 'add', 't']]); const late = ${fn}(); setTimeout(late, 1000); ${ns}.advanceTimersByTime(1000); expect(late).toHaveBeenCalled(); ${ns}.useRealTimers() })
  test('files', () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-')); fs.writeFileSync(path.join(dir, 'a'), '${k}'); expect(fs.readdirSync(dir)).toEqual(['a']); fs.rmSync(dir, { recursive: true }) })
})\n`)
