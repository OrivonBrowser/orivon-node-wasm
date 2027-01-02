// Flags: --allow-natives-syntax
// Typed arrays and views of every kind of element: loads and stores by a constant array and by one that is handed in, at every edge of the index and of the value, over buffers that end, shrink, grow or are given away between
// the check and the next call.
const turbo=%IsTurbofanEnabled();let n=0;const opt=(f)=>turbo?%OptimizeFunctionOnNextCall(f):%OptimizeMaglevOnNextCall(f);
const T=[Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float16Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array];
const V=[0,-0,1,-1,127,128,255,256,-129,32767,32768,65535,65536,-32769,2**31-1,2**31,-(2**31)-1,2**32-1,2**32+5,2**53,0.5,1.5,254.5,255.5,-0.5,1e-8,6e-8,65504,65519.99,65520,3.4028235677973366e38,1e39,5e-324,NaN,Infinity,-Infinity,undefined,null,true,'12','x',{valueOf(){return 9}}],BV=[0n,1n,-1n,2n**63n-1n,2n**63n,2n**64n-1n,2n**64n,-(2n**63n)-1n,2n**70n+3n];
const I=[0,1,3,4,-1,-0,7,8,1.5,NaN,'1','x',2**30,2**31,2**32-1,undefined];
const show=(v)=>Array.isArray(v)?'['+v.map(show)+']':Object.is(v,-0)?'-0':typeof v==='bigint'?v+'n':''+v;const hash=(t)=>{let h=17;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return h>>>0};
const say=(name,out)=>{const t=out.join('|');print(name+': '+(t.length<240?t:hash(t)+' of '+out.length));if(arguments[0]===name)out.forEach((o)=>print('  '+o))};
const tried=(f)=>{try{return show(f())}catch(e){return e.name}};
for(const A of T){const big=A.name.startsWith('Big'),vals=big?BV:V,one=big?1n:1;
  const CODE={load:'(a,i,d)=>{const x=d*0.5;const v=a[i];return [v,x,i]}',store:'(a,i,d,v)=>{const x=d*0.5;a[i]=v;return [a[0],a[1],a[2],a[3],x]}',get:'(a,i,d,v)=>{a[1]=v;return [a[1],d]}',loop:'(a,i,d,v)=>{let s=d;for(let k=0;k<a.length;k++){a[k]=v;s=[a[k],k]}return [s,a.length]}',length:'(a)=>[a.length,a.byteLength,a.byteOffset,a.length*2+0.5]',twice:big?'(a,i)=>[a[0]+a[1],-a[1],BigInt.asIntN(64,a[1]*3n)]':'(a,i)=>[a[0]+a[1],a[1]|0,a[1]*2,-a[1],a[1]>>>1,a[1]===a[2]]',swap:'(a,i)=>{const t=a[0];a[0]=a[3];a[3]=t;return [a[0],a[3]]}'};
  for(const k in CODE)for(const constant of [false,true]){const out=[];const list=k==='load'||k==='store'?I:[1];
    for(const i of list)for(const v of k==='load'||k==='length'?[one]:vals){const a=new A(4);a[1]=one;a[2]=one;const text=CODE[k];const f=constant?(0,eval)('((C)=>'+text.replace('(a,','(a_,').replace('(a)','(a_)').replace(/\ba(?=[[.])/g,'C').replace('=>','=>/*'+n+++'*/')+')')(a):(0,eval)(text.replace('=>','=>/*'+n+++'*/'));
      %PrepareFunctionForOptimization(f);for(let q=0;q<3;q++)f(a,q,2,one);opt(f);f(a,2,2,one);out.push(tried(()=>f(a,i,3,v)));out.push(tried(()=>f(a,i,3,v)));out.push(show(Array.from(a)));}
    say(A.name+' '+k+(constant?' constant':''),out);}
  // Buffers that change.
  const f=(0,eval)('(a,i,v)=>{/*'+n+++'*/const l=a.length;a[i]=v;return [l,a[i],a.length]}'),out=[];const rab=(len,max)=>new ArrayBuffer(len*A.BYTES_PER_ELEMENT,{maxByteLength:max*A.BYTES_PER_ELEMENT});
  for(const kind of ['fixed','track','window','gone']){%PrepareFunctionForOptimization(f);for(let how=0;how<5;how++){const b=kind==='fixed'||kind==='gone'?new ArrayBuffer(8*A.BYTES_PER_ELEMENT):rab(8,16),a=kind==='window'?new A(b,A.BYTES_PER_ELEMENT,4):new A(b);for(const i of [1,3])out.push(tried(()=>f(a,i,one)));opt(f);out.push(tried(()=>f(a,2,one)));
      if(b.resizable)b.resize([0,2,5,12,16][how]*A.BYTES_PER_ELEMENT);else if(kind==='gone')b.transfer();for(const i of [0,1,3,4,7,8,11,15,16])out.push(tried(()=>f(a,i,one)));}}say(A.name+' buffers',out);}
const G=['Int8','Uint8','Int16','Uint16','Int32','Uint32','Float32','Float64','BigInt64','BigUint64'],O=[0,1,2,7,8,9,12,13,14,15,16,17,-1,-0,1.5,NaN,2**30,2**31-1,2**31,2**32,undefined,'3'];
for(const g of G)for(const end of ['true','false','','e']){const big=g[0]==='B',one=big?1n:1,out=[],e=end?','+end:'';
  for(const o of O)for(const v of o===1?(big?BV:V):[big?-2n:-2.5]){const f=(0,eval)(`(d,o,v,e,x)=>{/*${n++}*/const y=x+0.5;d.set${g}(o,v${e});return [d.get${g}(o${e}),y]}`),h=(0,eval)(`(d,o,e)=>{/*${n++}*/return d.get${g}(o${e})}`);const b=new ArrayBuffer(16),d=new DataView(b);
    %PrepareFunctionForOptimization(f);%PrepareFunctionForOptimization(h);for(let q=0;q<3;q++){f(d,q,one,true,2);h(d,q,false)}opt(f);opt(h);out.push(tried(()=>f(d,o,v,true,2)));out.push(tried(()=>f(d,o,v,false,2)));out.push(tried(()=>h(d,o,true)));out.push(big||Number(v)===Number(v)?new Uint8Array(b).join():'NaN');}
  const r=new ArrayBuffer(16,{maxByteLength:32}),d=new DataView(r),h=(0,eval)(`(d,o)=>{/*${n++}*/return [d.get${g}(o),d.byteLength]}`);%PrepareFunctionForOptimization(h);h(d,1);h(d,2);opt(h);for(const len of [16,8,0,1,32])for(const o of [0,1,8,24,31]){r.resize(len);out.push(tried(()=>h(d,o)));}
  const z=new DataView(new ArrayBuffer(16));%PrepareFunctionForOptimization(h);tried(()=>h(z,1));opt(h);out.push(tried(()=>h(z,1)));z.buffer.transfer();out.push(tried(()=>h(z,1)));say('DataView '+g+' '+end,out);}
