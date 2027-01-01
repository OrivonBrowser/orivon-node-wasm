// Asks lab.test.ts for the start of a program: its answer is {code, out, err, ms}. LAB_INFO is the file it writes.
import { readFileSync, writeSync } from 'node:fs'; import { request } from 'node:http';
const { port } = JSON.parse(readFileSync(process.env.LAB_INFO ?? '/tmp/orivon-lab/lab.json', 'utf8'));
export const start = (what) => new Promise((resolve, reject) => { const r = request({ host: '127.0.0.1', port, path: '/start', method: 'POST' }, (a) => { const parts = []; a.on('data', (d) => parts.push(d)); a.on('end', () => { const text = Buffer.concat(parts).toString(); if (a.statusCode === 200) resolve(JSON.parse(text)); else reject(new Error(text)); }); a.on('error', reject); }); r.on('error', reject); r.end(JSON.stringify(what)); });
export const to = (fd, text) => { const data = Buffer.from(text); for (let at = 0; at < data.length;) { try { at += writeSync(fd, data, at); } catch (error) { if (error.code !== 'EAGAIN') throw error; } } };
/** A path of this computer as the program finds it: below the site's folder. */
export const moved = (arg) => arg.replace(/^(--[\w-]+=)?(\/(?:home|tmp)\/)/, (_, flag = '', path) => `${flag}/orivon/app${path}`);
