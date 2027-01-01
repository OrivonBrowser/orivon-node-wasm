// node24 cover.mjs <folder>: writes COVER.tsv. In the folder is a file for each test here, named as it is, with a line `<node of Maglev>\t<how often its code was made>`, from a d8 that says OpcodeToString(node->opcode())
// before each node->GenerateCode of maglev-code-generator.cc. A node is said to have a test where a test here made its code and prints what came of it. Those without one keep the reason of tests/native/coverage-reasons.tsv.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const here = import.meta.dirname, from = process.argv[2], native = path.join(here, '../../native'), rows = (text) => text.split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const nodes = rows(zlib.gunzipSync(fs.readFileSync(path.join(native, 'coverage.tsv.gz'))).toString()).filter(([kind]) => kind === 'maglev').map((r) => r[1]);
const reasons = rows(fs.readFileSync(path.join(native, 'coverage-reasons.tsv'), 'utf8')).filter(([kind]) => kind === 'maglev').map(([, names, , why]) => [new RegExp(`^(${names})$`), why]);
const made = new Map(); for (const f of fs.readdirSync(from).sort()) for (const [node, n] of rows(fs.readFileSync(path.join(from, f), 'utf8'))) { if (!made.has(node)) made.set(node, []); made.get(node).push([+n, f]); }
// The tests that ask it most often come first; the operations with their edges before the rest.
const best = (l) => l.sort((a, b) => (b[1].startsWith('ops-') || b[1].startsWith('unsafe')) - (a[1].startsWith('ops-') || a[1].startsWith('unsafe')) || b[0] - a[0]).slice(0, 3).map(([, f]) => f).join(' ');
const own = { CheckedIntPtrToUint32: 'Out of reach: GetUint32ElementIndex, its one maker, is only given tagged values and what GetInt32ElementIndex returned.' };
let tested = 0; const out = nodes.map((n) => { if (made.has(n)) { tested++; return `${n}\t${best(made.get(n))}\t`; } return `${n}\t-\t${own[n] ?? reasons.find(([r]) => r.test(n))?.[1] ?? 'No test here makes it yet; V8\'s own suites did (tests/native/coverage.tsv.gz).'}`; });
fs.writeFileSync(path.join(here, 'COVER.tsv'), `# node\ttests here that make its code\twhy there is none\n${out.join('\n')}\n`); console.log(`${tested} of ${nodes.length} have a test`);
