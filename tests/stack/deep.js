let d=0; function r(){d++;r()} 
function run(n,f){d=0;const t=Date.now();let e;try{f()}catch(x){e=x}print(n,d,e instanceof RangeError?'RangeError':String(e).slice(0,60),Date.now()-t+'ms')}
run('plain',r);
function r3(a,b,c){d++;return r3(b,c,a)+1} run('args3',()=>r3(1,2,3));
function R(){d++;new R()} run('new',()=>new R());
const m=()=>{d++;[1].map(m)}; run('map',m);
const s=()=>{d++;[2,1].sort(s)}; run('sort',s);
const a=()=>{d++;Reflect.apply(a,null,[])}; run('apply',a);
const o={get x(){d++;return this.x}}; run('getter',()=>o.x);
const p=new Proxy({},{get(t,k,q){d++;return q[k]}}); run('proxy',()=>p.x);
const c={toString(){d++;return ''+this}}; run('toString',()=>''+c);
const j={toJSON(){d++;return JSON.stringify(j)}}; run('toJSON',()=>JSON.stringify(j));
const re=()=>{d++;return 'a'.replace(/a/,re)}; run('replace',re);
function* g(){d++;yield* g()} run('gen',()=>[...g()]);
async function as(){d++;await as()} run('async',()=>{as().catch(()=>0)});
class A{constructor(){d++;new this.constructor()}} class B extends A{} run('class',()=>new B());
function t(){d++;try{t()}finally{d+=0}} run('finally',t);
let nest=[];for(let i=0;i<20000;i++)nest=[nest]; run('stringify nested',()=>{d=JSON.stringify(nest).length});
run('parse nested',()=>{d=JSON.parse('['.repeat(1e5)+']'.repeat(1e5)).length});
run('src nested',()=>{d=eval('('.repeat(3000)+'1'+')'.repeat(3000))});
run('regexp nested',()=>{d=new RegExp('(?:'.repeat(3000)+'a'+')'.repeat(3000)).test('a')?3000:0});
run('flat',()=>{d=nest.flat(Infinity).length});
run('plain again',r);
