// The program of a single executable (sea.sh): plain, with a code cache, or from a snapshot.
const sea = require('node:sea'), { startupSnapshot } = require('node:v8'); const hot = (n) => { let s = 0; for (let i = 0; i < n; i++) s += i % 3; return s; }, kept = new Map([['k', [1.5, 2n]]]); hot(1e5);
const main = () => { console.log(sea.isSea(), process.argv.slice(2), hot(1e5), kept, sea.getAsset('t', 'utf8'), sea.getRawAsset('t').byteLength, Buffer.from(sea.getAsset('b')).toString('hex'), (() => { try { sea.getAsset('no'); } catch (e) { return e.code; } })()); console.log(typeof require('node:fs').readFileSync, (() => { try { require('./x'); } catch (e) { return e.code; } })()); };
if (startupSnapshot.isBuildingSnapshot()) startupSnapshot.setDeserializeMainFunction(main); else main();
