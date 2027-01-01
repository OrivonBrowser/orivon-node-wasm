// Flags: --allow-natives-syntax --expose-gc
// Objects that optimised code never made, seen through f.arguments, while WebAssembly runs above them: called as it is, on a stack that may wait, and on one that did; with exceptions caught and collections there.
const bytes=new Uint8Array([0,97,115,109,1,0,0,0, 1,4,1,96,0,0, 2,7,1,1,109,1,99,0,0, 3,2,1,0, 7,5,1,1,101,0,1, 10,6,1,4,0,16,0,11]);
const mod=new WebAssembly.Module(bytes);
let saved,mode='';const turbo=%IsTurbofanEnabled();
function peek(f){saved=f.arguments[0];}%NeverOptimizeFunction(peek);
function cb(){if(mode==='catch'){try{throw 1}catch(e){}}if(mode==='gc')gc();if(mode==='peek')peek(F)}
function cb2(){try{thrower()}catch(e){}}function thrower(){throw 2}
const plain=new WebAssembly.Instance(mod,{m:{c:cb}}).exports.e, prom=WebAssembly.promising?WebAssembly.promising(new WebAssembly.Instance(mod,{m:{c:cb}}).exports.e):plain;
const susp=WebAssembly.promising?WebAssembly.promising(new WebAssembly.Instance(mod,{m:{c:new WebAssembly.Suspending(()=>{cb2();return Promise.resolve(1)})}}).exports.e):plain;
let how=plain;
function F(o,d){hook(F);how();return o}
let hook=()=>{};
function G(k){const o={x:k,d:0.5};const r=F(o,k);r.y=1;return [r,o.x,o.y,r===o]}
for(const [name,h] of [['plain',plain],['prom',prom],['susp',susp],['prom2',prom]])for(mode of ['','catch','gc'])for(let round=0;round<2;round++){how=h;hook=()=>{};for(const f of [F,G,cb2])%PrepareFunctionForOptimization(f);const m=mode;mode='';G(1);G(2);cb2();if(turbo){%OptimizeFunctionOnNextCall(G);%OptimizeFunctionOnNextCall(cb2)}else{%OptimizeMaglevOnNextCall(G);%OptimizeMaglevOnNextCall(cb2)}cb2();G(3);mode=m;hook=peek;saved=0;
 const r=G(5);print(name,mode,round,r[0]===saved,r[1],r[2],r[3],saved&&saved.y);%DeoptimizeFunction(G);}
