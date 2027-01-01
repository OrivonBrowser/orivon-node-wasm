// Flags: --allow-natives-syntax
// Tiers: maglev default turbolev
// Made by gen-ops.mjs.
const NUM=[0,-0,1,-1,2,31,32,33,-31,255,256,65535,65536,2**30-1,2**30,2**30+1,-(2**30),-(2**30)-1,2**31-1,2**31,-(2**31),-(2**31)-1,2**32-1,2**32,2**53,-(2**53)-2,0.5,-0.5,1.5,254.5,1e308,5e-324,NaN,Infinity,-Infinity],ODD=[undefined,null,true,false,"","0","1x"," 12 ","-0","4294967296","abc",7n,-(2n**63n),{valueOf(){return 3}},{valueOf(){throw new RangeError("v")}},{toString(){return "7"}},[],[5],Symbol.iterator,()=>1],EDGES=[...NUM,...ODD];
const I=[1,2,3],D=[1.5,-0,NaN,4],H=[1,,3],HD=[1.5,,2.5,NaN],O=[{},'x',1.5,null],U8=new Uint8Array([1,200,255]),C8=new Uint8ClampedArray(4),I32=new Int32Array([1,-1,2**31-1]),U32=new Uint32Array([1,2**32-1,2**31]),F32=new Float32Array([0.1,NaN,-0]),F64=new Float64Array([0.1,NaN,-0]),DV=new DataView(new ArrayBuffer(16));
const show=(v)=>{switch(typeof v){case 'number':return Object.is(v,-0)?'-0':''+v;case 'string':return JSON.stringify(v);case 'bigint':return v+'n';case 'symbol':case 'function':return typeof v;case 'object':if(v===null)return 'null';if(Array.isArray(v)){let s='[';const n=v.length;if(n>20)return '#'+n;for(let i=0;i<n;i++)s+=(i?',':'')+(i in v?show(v[i]):'');return s+']';}return 'object';}return ''+v};
// Where the optimizing compiler is on, it is asked: Maglev has the tiers without it.
const WANT=arguments[0],turbo=%IsTurbofanEnabled();let n=0;const hash=(t)=>{let h=17;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return h>>>0};
const call=(f,a,b,k)=>{try{return show(f(a,b,k))}catch(e){return 'throws '+e.name}};
function ask(name,text,warm,pairs){const out=[];for(const [a,b] of pairs){const f=(0,eval)('('+text.replace('{','{/*'+n+++'*/').replace(/^/,'()=>{')+';return f})()');
    %PrepareFunctionForOptimization(f);for(let i=0;i<warm.length;i++)call(f,warm[i][0],warm[i][1],i);if(turbo)%OptimizeFunctionOnNextCall(f);else %OptimizeMaglevOnNextCall(f);out.push(call(f,warm[0][0],warm[0][1],3)+' '+call(f,a,b,7)+' '+call(f,warm[1][0],warm[1][1],100));}
  // A number for all answers; every one of them after `-- <the name of the operation>`.
  print(name+': '+hash(out.join(' | '))+' of '+out.length);if(WANT&&name.startsWith(WANT))out.forEach((o,i)=>print('  '+show(pairs[i])+' -> '+o));}
ask("I[a] smi","function f(a,b){return I[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("D[a] smi","function f(a,b){return D[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("H[a] smi","function f(a,b){return H[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("HD[a] smi","function f(a,b){return HD[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("O[a] smi","function f(a,b){return O[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("U8[a] smi","function f(a,b){return U8[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("I32[a] smi","function f(a,b){return I32[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("U32[a] smi","function f(a,b){return U32[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("F32[a] smi","function f(a,b){return F32[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("F64[a] smi","function f(a,b){return F64[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("\"hello\\u{1f600}\"[a] smi","function f(a,b){return \"hello\\u{1f600}\"[a]}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1,2,3];t[a]=a;return t})() smi","function f(a,b){return (()=>{const t=[1,2,3];t[a]=a;return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1.5,2,3];t[a]=a;return t})() smi","function f(a,b){return (()=>{const t=[1.5,2,3];t[a]=a;return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1,2,3];t[1]=a;return t})() smi","function f(a,b){return (()=>{const t=[1,2,3];t[1]=a;return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1.5,2,3];t[1]=a;return t})() smi","function f(a,b){return (()=>{const t=[1.5,2,3];t[1]=a;return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1.5,,3];t[1]=a;return t})() smi","function f(a,b){return (()=>{const t=[1.5,,3];t[1]=a;return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{C8[1]=a;return C8[1]})() smi","function f(a,b){return (()=>{C8[1]=a;return C8[1]})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{U8[1]=a;return U8[1]})() smi","function f(a,b){return (()=>{U8[1]=a;return U8[1]})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{U32[1]=a;return U32[1]})() smi","function f(a,b){return (()=>{U32[1]=a;return U32[1]})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{F32[1]=a;return F32[1]})() smi","function f(a,b){return (()=>{F32[1]=a;return F32[1]})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{F64[1]=a;return F64[1]})() smi","function f(a,b){return (()=>{F64[1]=a;return F64[1]})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1,2];t.push(a);return t})() smi","function f(a,b){return (()=>{const t=[1,2];t.push(a);return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{const t=[1.5];t.push(a);return t})() smi","function f(a,b){return (()=>{const t=[1.5];t.push(a);return t})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{DV.setInt16(1,a);return DV.getInt16(1)+\",\"+DV.getUint16(1,true)})() smi","function f(a,b){return (()=>{DV.setInt16(1,a);return DV.getInt16(1)+\",\"+DV.getUint16(1,true)})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{DV.setFloat64(1,a);return DV.getFloat64(1)+\",\"+DV.getInt32(3,true)})() smi","function f(a,b){return (()=>{DV.setFloat64(1,a);return DV.getFloat64(1)+\",\"+DV.getInt32(3,true)})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("(()=>{DV.setUint32(1,a,true);return DV.getUint32(1,true)+\",\"+DV.getFloat32(1)})() smi","function f(a,b){return (()=>{DV.setUint32(1,a,true);return DV.getUint32(1,true)+\",\"+DV.getFloat32(1)})()}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("DV.getInt8(a) smi","function f(a,b){return DV.getInt8(a)}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("DV.getUint32(a) smi","function f(a,b){return DV.getUint32(a)}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("DV.getFloat64(a,true) smi","function f(a,b){return DV.getFloat64(a,true)}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("new Array(a&7).length smi","function f(a,b){return new Array(a&7).length}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("[1,2,3].includes(a) smi","function f(a,b){return [1,2,3].includes(a)}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
ask("[1,2,3].at(a) smi","function f(a,b){return [1,2,3].at(a)}",[[1,2],[7,3],[100,5]],EDGES.map((e)=>[e,1]));
