// Flags: --allow-natives-syntax
// Variables of a context that a function keeps as a small integer, an integer of 32 bits, a double or a tagged value, each written with every edge from inside and outside of optimised code, and read by functions that were
// optimised for the kind before.
const turbo=%IsTurbofanEnabled();const V=[0,-0,1,-1,2**30-1,2**30,-(2**30),-(2**30)-1,2**31-1,2**31,-(2**31),-(2**31)-1,2**32,0.5,NaN,Infinity,1e300,undefined,null,'s',7n,true];
const show=(v)=>Array.isArray(v)?'['+v.map(show)+']':Object.is(v,-0)?'-0':typeof v==='bigint'?v+'n':typeof v==='string'?JSON.stringify(v):''+v;
let n=0;const opt=(f)=>turbo?%OptimizeFunctionOnNextCall(f):%OptimizeMaglevOnNextCall(f);
const make=(kind)=>(0,eval)(`(()=>{/*${n++}*/let x=${kind};const h={get:()=>x,get2:()=>{const a=x;return [a,x]},add:(d)=>{x+=d;return x},inc:()=>x++,dec:()=>--x,set:(v)=>{x=v},setget:(v)=>{x=v;return [x,v]},or:()=>x|0,twice:(v)=>{const a=x;x=v;return [a,x]},loop:(m)=>{let t=0;for(let i=0;i<m;i++){t+=x;x=x+1}return [t,x]},both:(v)=>{const o={x};x=v;%DeoptimizeNow();return [o.x,x]},call:(g)=>{const a=x;g();return [a,x]}};return h})()`);
const KIND={smi:['1',[2,3,1]],int32:['2**30+5',[2**30+7,-(2**30)-9,2**31-3]],double:['0.5',[1.5,-2.5,0.25]],tagged:['"a"',['b','c','a']],same:['5',[]]};
for(const k in KIND){const [first,warm]=KIND[k];for(const m of ['get','get2','add','inc','dec','set','setget','or','twice','loop','both','call']){const out=[];
  for(const v of V){const h=make(first),f=h[m];const g=()=>h.set(v),q=()=>{};const arg=m==='loop'?3:m==='call'?q:m==='add'?(k==='tagged'?'z':warm[0]??1):warm[0]??5;for(const w of warm)h.set(w);if(m!=='both')%PrepareFunctionForOptimization(f);else %PrepareFunctionForOptimization(f);for(const w of [0,1,2]){f(arg);if(warm.length)h.set(warm[w])}
    opt(f);const r=[f(arg)];r.push(h.get());for(const a of [0,1]){try{r.push(f(m==='loop'?2:m==='call'?g:v))}catch(e){r.push(e.name)}r.push(h.get());h.set(v);try{r.push(f(arg))}catch(e){r.push(e.name)}r.push(h.get())}out.push(show(r));}
  print(k+' '+m+' '+out.join(' '));}}
