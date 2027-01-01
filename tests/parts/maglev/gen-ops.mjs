// Writes ops-<group>-<shape>.js: every operation of JavaScript that a node of Maglev computes, warmed with one kind of value, optimised, then asked once with each edge: a new function each time, so that each edge meets the
// checks of that one kind and leaves by its deopt. The shape is what is alive around it: nothing; integers, doubles, a string and an object that is never made; a handler that catches; a function inlined twice.
//   node24 gen-ops.mjs      then run.mjs --record maglev
import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname;
const NUM = '[0,-0,1,-1,2,31,32,33,-31,255,256,65535,65536,2**30-1,2**30,2**30+1,-(2**30),-(2**30)-1,2**31-1,2**31,-(2**31),-(2**31)-1,2**32-1,2**32,2**53,-(2**53)-2,0.5,-0.5,1.5,254.5,1e308,5e-324,NaN,Infinity,-Infinity]';
const ODD = '[undefined,null,true,false,"","0","1x"," 12 ","-0","4294967296","abc",7n,-(2n**63n),{valueOf(){return 3}},{valueOf(){throw new RangeError("v")}},{toString(){return "7"}},[],[5],Symbol.iterator,()=>1]';
const W = { smi: '[[1,2],[7,3],[100,5]]', neg: '[[-8,3],[-5,2],[9,-4]]', big: '[[2**30,3],[2**31-7,2],[-(2**31)+3,5]]', dbl: '[[1.5,2.5],[0.25,3.5],[-7.75,0.5]]', mix: '[[1,2.5],[undefined,1],[3,null]]', str: '[["a","b"],["cd","e"],["12","3"]]' };
const groups = {
  arith: { warm: ['smi', 'neg', 'big', 'dbl', 'mix'], ops: ['a+b', 'a-b', 'a*b', 'a/b', 'a%b', '(a+b)|0', '(a*b)|0', '(a/b)|0', '(a%b)|0', '(a-b)>>>0', 'a**b'] },
  bits: { warm: ['smi', 'neg', 'big', 'dbl', 'mix'], ops: ['a&b', 'a|b', 'a^b', 'a<<b', 'a>>b', 'a>>>b', 'a<<31', 'a>>>0', '(a>>>0)+1', '(a>>>0)%7', '(a<<b)>>>b', '(a>>>b)*2'] },
  unary: { one: 1, warm: ['smi', 'neg', 'big', 'dbl', 'mix'], ops: ['-a', '~a', '+a', '!a', 'a+1', 'a-1', 'a*2', 'a*-1', '1/a', 'a%8', 'a%-3', '(()=>{let x=a;x++;return x})()', '(()=>{let x=a;x--;return x})()', '[a].length+a', '`${a}`', 'typeof a', 'a?1:2', '!!a', 'a|0', 'a>>>0', '-(a|0)', '-(a>>>0)', '(a|0)+(a|0)', '(a|0)*(a|0)', 'a===a', 'a==null'] },
  math: { one: 1, warm: ['smi', 'neg', 'big', 'dbl', 'mix'], ops: ['Math.abs(a)', 'Math.floor(a)', 'Math.ceil(a)', 'Math.round(a)', 'Math.trunc(a)', 'Math.sqrt(a)', 'Math.fround(a)', 'Math.clz32(a)', 'Math.sin(a)', 'Math.log(a)', 'Math.exp(a)', 'Math.cbrt(a)', 'Math.sign(a)', 'Math.abs(a|0)', 'Math.floor(a)|0', 'Math.round(a)|0', 'Object.is(a,-0)', 'Number.isInteger(a)', 'Number.isNaN(a)', 'isNaN(a)', 'Math.floor(a/2)', 'Math.expm1(a)', 'Math.tanh(a)'] },
  math2: { warm: ['smi', 'neg', 'dbl', 'mix'], ops: ['Math.max(a,b)', 'Math.min(a,b)', 'Math.pow(a,b)', 'Math.atan2(a,b)', 'Math.imul(a,b)', 'Math.max(a|0,b|0)', 'Math.min(a,b,0)', 'Math.max(a,-0)', 'Math.min(a,0)', 'Object.is(a,b)'] },
  compare: { warm: ['smi', 'big', 'dbl', 'mix', 'str'], ops: ['a<b', 'a<=b', 'a>b', 'a>=b', 'a==b', 'a===b', 'a!=b', 'a!==b', 'a<b?1:2', 'a>=b?1:2', 'a==b?1:2', 'a===b?1:2', '(a>>>0)<(b>>>0)', '(a>>>0)>=(b|0)?3:4', 'a>b&&a!=b'] },
  string: { warm: ['str', 'smi', 'mix'], ops: ['a+b', '""+a', 'a+"x"+b', 'String(a)', 'String(a).length', 'String(a).charCodeAt(b)', 'String(a).codePointAt(b)', 'String(a).charAt(b)', 'String(a)[b]', 'String.fromCharCode(a)', 'String.fromCharCode(a&511,b)', 'String(a).indexOf(b)', 'String(a).slice(b)', 'String(a).substring(b,1)', 'String(a)===String(b)', 'String(a)<String(b)', 'String(a).startsWith(b)', 'parseInt(a)', 'Number(a)'] },
  arrays: { one: 1, warm: ['smi'], ops: ['I[a]', 'D[a]', 'H[a]', 'HD[a]', 'O[a]', 'U8[a]', 'I32[a]', 'U32[a]', 'F32[a]', 'F64[a]', '"hello\\u{1f600}"[a]', '(()=>{const t=[1,2,3];t[a]=a;return t})()', '(()=>{const t=[1.5,2,3];t[a]=a;return t})()', '(()=>{const t=[1,2,3];t[1]=a;return t})()', '(()=>{const t=[1.5,2,3];t[1]=a;return t})()', '(()=>{const t=[1.5,,3];t[1]=a;return t})()', '(()=>{C8[1]=a;return C8[1]})()', '(()=>{U8[1]=a;return U8[1]})()', '(()=>{U32[1]=a;return U32[1]})()', '(()=>{F32[1]=a;return F32[1]})()', '(()=>{F64[1]=a;return F64[1]})()', '(()=>{const t=[1,2];t.push(a);return t})()', '(()=>{const t=[1.5];t.push(a);return t})()', '(()=>{DV.setInt16(1,a);return DV.getInt16(1)+","+DV.getUint16(1,true)})()', '(()=>{DV.setFloat64(1,a);return DV.getFloat64(1)+","+DV.getInt32(3,true)})()', '(()=>{DV.setUint32(1,a,true);return DV.getUint32(1,true)+","+DV.getFloat32(1)})()', 'DV.getInt8(a)', 'DV.getUint32(a)', 'DV.getFloat64(a,true)', 'new Array(a&7).length', '[1,2,3].includes(a)', '[1,2,3].at(a)'] },
};
const shapes = {
  bare: (op, one) => `function f(a,b){return ${op}}`,
  live: (op, one) => `function f(a,b,k){let i=k+1,d=k*1.5,s="s"+k,o={i,d,in:{s}},h=k>99?undefined:d+0.25,u=(k-5)>>>0;const r=${op};return [r,i,d,s,o.i+o.d,o.in.s,h,u]}`,
  catch: (op, one) => `function f(a,b,k){let i=k+1,d=k*1.5,o={i,d},p="p";try{p=k>99?i:d;const r=${op};d+=1;p=[r,i];return [r,i,d,p[1]]}catch(e){return [e.name,i,d,p,o.d]}}`,
  inline: (op, one) => `function g(a,b){return ${op}}function h(a,b,x){const t={x,y:x+0.5};const r=g(a,b);return [r,t.x+t.y]}function f(a,b,k){const q=h(a,b,k*2),d=k+0.125;return [q[0],q[1],d]}`,
};
for (const old of fs.readdirSync(here)) if (/^ops-.*\.js$/.test(old)) fs.unlinkSync(path.join(here, old));
for (const [g, { one, warm, ops }] of Object.entries(groups)) for (const [s, shape] of Object.entries(shapes)) {
  fs.writeFileSync(path.join(here, `ops-${g}-${s}.js`), `// Flags: --allow-natives-syntax
// Tiers: maglev default turbolev
// Made by gen-ops.mjs.
const NUM=${NUM},ODD=${ODD},EDGES=[...NUM,...ODD];
const I=[1,2,3],D=[1.5,-0,NaN,4],H=[1,,3],HD=[1.5,,2.5,NaN],O=[{},'x',1.5,null],U8=new Uint8Array([1,200,255]),C8=new Uint8ClampedArray(4),I32=new Int32Array([1,-1,2**31-1]),U32=new Uint32Array([1,2**32-1,2**31]),F32=new Float32Array([0.1,NaN,-0]),F64=new Float64Array([0.1,NaN,-0]),DV=new DataView(new ArrayBuffer(16));
const show=(v)=>{switch(typeof v){case 'number':return Object.is(v,-0)?'-0':''+v;case 'string':return JSON.stringify(v);case 'bigint':return v+'n';case 'symbol':case 'function':return typeof v;case 'object':if(v===null)return 'null';if(Array.isArray(v)){let s='[';const n=v.length;if(n>20)return '#'+n;for(let i=0;i<n;i++)s+=(i?',':'')+(i in v?show(v[i]):'');return s+']';}return 'object';}return ''+v};
// Where the optimizing compiler is on, it is asked: Maglev has the tiers without it.
const WANT=arguments[0],turbo=%IsTurbofanEnabled();let n=0;const hash=(t)=>{let h=17;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return h>>>0};
const call=(f,a,b,k)=>{try{return show(f(a,b,k))}catch(e){return 'throws '+e.name}};
function ask(name,text,warm,pairs){const out=[];for(const [a,b] of pairs){const f=(0,eval)('('+text.replace('{','{/*'+n+++'*/').replace(/^/,'()=>{')+';return f})()');
    %PrepareFunctionForOptimization(f);for(let i=0;i<warm.length;i++)call(f,warm[i][0],warm[i][1],i);if(turbo)%OptimizeFunctionOnNextCall(f);else %OptimizeMaglevOnNextCall(f);out.push(call(f,warm[0][0],warm[0][1],3)+' '+call(f,a,b,7)+' '+call(f,warm[1][0],warm[1][1],100));}
  // A number for all answers; every one of them after \`-- <the name of the operation>\`.
  print(name+': '+hash(out.join(' | '))+' of '+out.length);if(WANT&&name.startsWith(WANT))out.forEach((o,i)=>print('  '+show(pairs[i])+' -> '+o));}
${ops.map((op) => warm.map((w) => { const pairs = one ? `EDGES.map((e)=>[e,1])` : `[...EDGES.map((e)=>[e,${W[w]}[1][1]]),...EDGES.map((e)=>[${W[w]}[1][0],e]),[-1,-1],[0,-5],[-(2**31),-1],[2**31-1,2**31-1],[-0,-0],[NaN,NaN],["a","a"]]`;
    return `ask(${JSON.stringify(op + ' ' + w)},${JSON.stringify(shape(op, one))},${W[w]},${pairs});`; }).join('\n')).join('\n')}
`); }
console.log(fs.readdirSync(here).filter((f) => /^ops-/.test(f)).length + ' files');
