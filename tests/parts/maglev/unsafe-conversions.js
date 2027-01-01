// Flags: --allow-natives-syntax --no-maglev-loop-peeling
// Tiers: ignition maglev default turbolev
// The conversions that a check before them makes safe: UnsafeSmiTagIntPtr, UnsafeSmiTagHoleyFloat64, UnsafeFloat64ToInt32 and UnsafeHoleyFloat64ToInt32. String.prototype.startsWith asks that its start is a small
// integer and leaves the value as it is: a length, a double of an array with holes, a phi of doubles that a loop made. What is done with it after is tagged, or made an integer, without a check.
// Each edge of a small integer, then what is none and has to leave by the check before.
const G={o:null},S='abcabcabc',H=[1.5,,2,3,-0,2**30,2**31,NaN,0,-5,2**30-1,-(2**30),-(2**30)-1,0.5,-1,8,9,1.5,2**32,-Infinity,2**29,-(2**29),5e-324,-1.5];
const D=H.map((x)=>x);D[1]=4;
const show=(v)=>Array.isArray(v)?'['+v.map(show)+']':Object.is(v,-0)?'-0':''+v;
let seen=[];const keep=(v)=>{seen.push(v);return v};%NeverOptimizeFunction(keep);
const text={
  tagIntPtr:'(b,x,o)=>{const n=b.length;const r=S.startsWith("ca",n);keep(n);return [r,x,o.x]}',
  tagHoley:'(h,i,x,o)=>{const v=h[i];const r=S.startsWith("ca",v);keep(v);return [r,x,o.x]}',
  returnHoley:'(h,i)=>{const v=h[i];S.startsWith("c",v);return v}',
  phiFloat:'(b,c,n,x)=>{let v=b,t=0.5;v=v*1;for(let k=0;k<n;k++){t+=v*0.5;v=v*c}const r=S.startsWith("ca",v);return [t,r,x]}',
  phiHoley:'(h,i,n,x)=>{let v=h[i],t=0.5;for(let k=0;k<n;k++){t+=v*0.5;v=h[i]}const r=S.startsWith("ca",v);return [t,r,x]}',
  phiThen:'(h,i,n,x)=>{let v=h[i],t=0.5;for(let k=0;k<n;k++){t+=v*0.5;v=h[i]}const r=S.startsWith("ca",v);keep(v);return [r,v,v+x]}'};
const ask={tagIntPtr:(f,i)=>f(new Uint8Array(i),i+0.5,{x:i}),tagHoley:(f,i)=>f(H,i,i+0.5,{x:i}),returnHoley:(f,i)=>f(H,i),phiFloat:(f,i)=>f(D[i],1,2,i+0.5),phiHoley:(f,i)=>f(H,i,2,i+0.5),phiThen:(f,i)=>f(H,i,2,i+0.5)};
const turbo=%IsTurbofanEnabled();let n=0;
for(const name in text)for(let e=0;e<H.length;e++){const f=(0,eval)('/*'+n++ +'*/'+text[name]);%PrepareFunctionForOptimization(f);for(let k=0;k<4;k++)ask[name](f,2+(k&1));if(turbo)%OptimizeFunctionOnNextCall(f);else %OptimizeMaglevOnNextCall(f);
  seen=[];const r=[];for(const i of [2,3,e,2])r.push(ask[name](f,i));print(name+' '+show(H[e])+' '+show(r)+' '+show(seen));}
