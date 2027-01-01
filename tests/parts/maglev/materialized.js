// Flags: --allow-natives-syntax --expose-gc
// Tiers: ignition maglev default turbolev deoptmaglev
// Objects that optimised code never made, seen from outside through f.arguments (once, twice, at several depths at once), written to there, and seen again by the function itself after its deopt: one object, with what was
// written. Between the two: collections, exceptions that end some of the frames, other optimised functions at the same place on the stack, a promise of WebAssembly that waits.
const turbo=%IsTurbofanEnabled();let n=0,log=[],plan='',depth=0;const kept=[];
const id=(o)=>{if(typeof o!=='object'||o===null)return String(o);let i=kept.indexOf(o);if(i<0){i=kept.length;kept.push(o)}return '#'+i};
function peek(f,tag){const a=f.arguments;if(!a){log.push('none');return}
  log.push(tag+':'+Array.from(a,(v)=>id(v)+(v&&typeof v==='object'?'{'+Object.keys(v).map((k)=>k+'='+id(v[k]))+'}':'')).join(','));
  if(plan.includes('write'))for(const v of a)if(v&&typeof v==='object'&&!Object.isFrozen(v)){v.x=typeof v.x==='number'?v.x+0.5:'w';if(plan.includes('grow'))v['g'+log.length]=1}
  if(plan.includes('gc'))gc({type:'minor'});if(plan.includes('major'))gc();if(plan.includes('deopt'))%DeoptimizeFunction(f);
  if(plan.includes('twice')&&!tag.includes('again'))peek(f,tag+' again');if(plan.includes('throw'+depth))throw new RangeError(tag)}
%NeverOptimizeFunction(peek);
function catcher(f){try{peek(f,'c');throw 1}catch(e){log.push('caught '+(e.name||e))}}
const texts=[
 // Doubles, small integers, a string, one inside another, each other.
 `function inner(o,d,p){hook(inner,'i');return o.x+d+p.in.x}function f(k){const p={x:k+0.25,in:{x:k*2}};const o={x:k,p};p.o=o;const r=inner(o,k*1.5,p);return [r,o.x,p.x,p.in.x,p.o===o,o.p===p,id(o),id(p)]}return [f,inner]`,
 // Arrays, the arguments object and rest parameters.
 `function inner(a,b){hook(inner,'i');return a.length+b[0]}function g(){const m=arguments;return inner(m,[m[0],m[1]+0.5])+m[0]}function h(...r){return inner(r,r)+r[1]}function f(k){return [g(k,k+1),h(k,k+0.5,k),g(k)]}return [f,inner,g,h]`,
 // A closure's context, and an object of a class with fields.
 `class P{y=7;constructor(x){this.x=x}add(q){hook(P.prototype.add2,'m');return this.x+q.x}}P.prototype.add2=function add2(q,z){hook(add2,'m');return this.x+q.x+z()};function f(k){let c=k;const p=new P(k),q=new P(k+0.5);const z=()=>c++;const r=p.add2(q,z);return [r,c,p.x,q.x,q.y,id(p),id(q)]}return [f,P.prototype.add2]`,
 // Four deep, each with an object of its own that it hands on.
 `function g4(o,q){hook(g4,'4');return o.x+q.x}function g3(o){const q={x:o.x+1,o};hook(g3,'3');const r=g4(o,q);return r+q.x+o.x}function g2(o){const q={x:o.x+1.5,o};const r=g3(q);return r+q.x}function g1(o,t){let r=0;try{r=g2(o)}catch(e){r=-1}hook(g1,'1');return r+o.x+t.x}function f(k){const o={x:k},t={x:0.5,o};const r=g1(o,t);return [r,o.x,t.x,t.o===o]}return [f,g1,g2,g3,g4]`,
 // Calls itself: the same function has objects at every depth.
 `function rec(o,d){if(d===0)return o.x;const q={x:o.x+1,d};depth=d;let r;try{hook(rec,'r'+d);r=rec(q,d-1)}catch(e){r=100*d;hook(rec,'e'+d)}return r+q.x+o.x}function f(k){const o={x:k};return [rec(o,4),o.x]}return [f,rec]`,
 // A loop: seen at each turn, the object lives on.
 `function inner(o,i){if(i===2)hook(inner,'i');return o.x+i}function f(k){const o={x:k,s:0.5};let t=0;for(let i=0;i<5;i++){t+=inner(o,i);o.s+=t;o.x+=1}return [t,o.x,o.s,id(o)]}return [f,inner]`,
 // After the call another function takes the place on the stack.
 `function inner(o){hook(inner,'i');return o.x}function other(o){hook(other,'o');return o.x*2}function f(k){let r=[];try{r.push(inner({x:k,a:1}))}catch(e){r.push(e.message)}try{r.push(other({x:k+0.5,b:2}))}catch(e){r.push(e.message)}try{r.push(inner({x:k+1,c:3}))}catch(e){r.push(e.message)}return r}return [f,inner,other]`];
const show=(v)=>Array.isArray(v)?'['+Array.from(v,show)+']':Object.is(v,-0)?'-0':''+v;
let hook;
for(let t=0;t<texts.length;t++)for(const how of ['peek','catcher','none'])for(plan of ['','twice','write','write twice','write grow gc','gc deopt','write deopt','major write','throw0','write throw0','throw2','write throw2 gc','write throw3','throw1 twice deopt'])for(const args of [[3],[2.5],[-0]]){
  const fs=(0,eval)('(()=>{/*'+n+++'*/'+texts[t]+'})()'),f=fs[0];const keep=plan;plan='';hook=()=>{};for(const g of fs)%PrepareFunctionForOptimization(g);
  depth=0;f(1);f(2);f(args[0]);if(turbo)%OptimizeFunctionOnNextCall(f);else %OptimizeMaglevOnNextCall(f);f(args[0]);
  plan=keep;hook=how==='peek'?peek:how==='catcher'?catcher:()=>{};const out=[];for(let i=0;i<3;i++){log=[];kept.length=0;depth=0;let r;try{r=show(f(args[0]))}catch(e){r='throws '+e.name+' '+e.message}out.push(r+' ['+log.join(' ; ')+']');if(i===1&&!turbo){%PrepareFunctionForOptimization(f);%OptimizeMaglevOnNextCall(f)}}
  print(t+' '+how+' '+plan+' '+args+': '+(out.join('|').length<300?out.join(' | '):hashed(out.join('|'))));if(arguments[0]==='all')for(const o of out)print('  '+o);}
function hashed(t){let h=17;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return h>>>0}
