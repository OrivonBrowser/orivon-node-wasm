// fit.mjs <folder>...: charge against what the engine's frame takes
import {parse,engine} from './frames.mjs';import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const all=[];for(const d of process.argv.slice(2)){for(const n of readdirSync(d).sort()){const f=`${d}/${n}`,u=readFileSync(f);let m;try{m=parse(u)}catch(e){console.log('parse',f,String(e));continue}
 const a=engine(f,['--no-liftoff','--no-wasm-inlining']),b=engine(f,['--liftoff-only']);
 for(const x of m.funcs){if(!a[x.index]||!b[x.index])continue;let gp=1,fp=0,st=0;for(const t of x.types){if('fd'.includes(t)){if(++fp>8)st+=8}else if(t=='v'){if(++fp>8)st+=16}else if(++gp>6)st+=8}
  const c=+(x.charge.split(',')[0]||x.sub||0);all.push({file:f,...x,charge:c,st,tf:a[x.index].sub+32+st,tfcode:a[x.index].size,lo:b[x.index].sub+32+st})}}}
const c=all.filter(x=>x.charge>=80);const need=x=>Math.max(x.tf,x.lo);
const row=x=>`${x.file} #${x.index} p${x.params} i${x.i32} l${x.i64} f${x.f} v${x.v} len ${x.len} charge ${x.charge} tf ${x.tf} lift ${x.lo}`;
console.log(all.length,'functions',c.length,'charged; under:',c.filter(x=>need(x)>x.charge).length);
for(const x of c.filter(x=>need(x)>x.charge).sort((p,q)=>need(q)/q.charge-need(p)/p.charge).slice(0,+(process.env.N||25)))console.log((need(x)/x.charge).toFixed(2),row(x));
const r=c.map(x=>need(x)/x.charge).sort((a,b)=>a-b);console.log('median use',r[r.length>>1]?.toFixed(2),'p90',r[Math.floor(r.length*.9)]?.toFixed(2));
