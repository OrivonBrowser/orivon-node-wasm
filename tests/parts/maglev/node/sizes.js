const turbo=arguments[0]==='turbo';const rep=(n,f,s='')=>Array.from({length:n},(_, i)=>f(i)).join(s);
const S={
 locals:(n)=>`(x)=>{${rep(n,(i)=>`let v${i}=x+${i};`)}if(x>1000)%DeoptimizeNow();return ${rep(n,(i)=>'v'+i,'+')}}`,
 doubles:(n)=>`(x)=>{${rep(n,(i)=>`let v${i}=x*${i}.5;`)}g(x);if(x>1000)%DeoptimizeNow();return ${rep(n,(i)=>'v'+i,'+')}}`,
 objects_:(n)=>`(x)=>{${rep(n,(i)=>`let v${i}={a:x,b:${i}.5};`)}if(x>1000)%DeoptimizeNow();return ${rep(n,(i)=>`v${i}.a+v${i}.b`,'+')}}`,
 calls:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`t+=g(x+${i});`)}return t}`,
 big_calls:(n)=>`(x)=>{let t=0.5;${rep(n,(i)=>`t+=h(x,t,${i});`)}return t}`,
 ifs:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`if(x>${i%7})t+=x;else t-=1;`)}return t}`,
 else_ifs:(n)=>`(x)=>{${rep(n,(i)=>`if(x===${i*3+1})return ${i}.5;else `)}return -1}`,
 nested_ifs:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`if(x!==${i+5000}){t+=x;`)}${'}'.repeat(n)}return t}`,
 nested_loops:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`for(let i${i}=0;i${i}<1;i${i}++){t+=x+i${i};`)}${'}'.repeat(n)}return t}`,
 loops:(n)=>`(x)=>{let t=0.5;${rep(n,(i)=>`for(let i=0;i<2;i++)t+=x*i;`)}return t}`,
 tries:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`try{t+=g(x);if(x>1000)throw 1}catch(e){t+=0.5}`)}return t}`,
 nested_tries:(n)=>`(x)=>{let t=0;${rep(n,()=>'try{t+=g(x);')}if(x>1000)throw 1;${rep(n,(i)=>`}catch(e){t+=0.5;throw e}`).replace(/throw e\}$/,'}')}return t}`,
 finallys:(n)=>`(x)=>{let t=0;for(let i=0;i<3;i++){${rep(n,(i)=>`try{t+=g(x);if(x>${1000+i}&&i===1)continue}finally{t+=0.5}`)}}return t}`,
 cases:(n)=>`(x)=>{let t=0.25;for(let i=0;i<9;i++)switch((x*i)|0){${rep(n,(i)=>`case ${i}:t+=${i};${i%3?'break;':''}`)}default:t-=1}return t}`,
 far_cases:(n)=>`(x)=>{switch(x){${rep(n,(i)=>`case ${i*17}:return ${i};`)}default:return -1}}`,
 literal:(n)=>`(x)=>{const a=[${rep(n,(i)=>i%5===0?'x':i,',')}];return a[a.length-1]+a[0]+a.length}`,
 dliteral:(n)=>`(x)=>{const a=[${rep(n,(i)=>i%5===0?'x+0.5':i+'.25',',')}];return a[a.length-1]+a[0]+a.length}`,
 properties:(n)=>`(x)=>{const o={${rep(n,(i)=>`p${i}:${i%5===0?'x':i+'.5'}`,',')}};return o.p0+o.p${n-1}}`,
 stores:(n)=>`(x)=>{const o={};${rep(n,(i)=>`o.p${i}=x+${i};`)}return o.p0+o.p${n-1}}`,
 concat:(n)=>`(x)=>(''+${rep(n,(i)=>i%2?`'a${i}'`:'x','+')}).length`,
 template:(n)=>`(x)=>\`${rep(n,(i)=>'a${x}')}\`.length`,
 sum:(n)=>`(x)=>${rep(n,(i)=>i%3?'x':'x*0.5','+')}`,
 ternaries:(n)=>`(x)=>${rep(n,(i)=>`x===${i}?${i}.5:`)}x`,
 and_or:(n)=>`(x)=>(${rep(n,(i)=>`x!==${i+9000}`,'&&')})?1:(${rep(n,(i)=>`x===${i}`,'||')})?2:3`,
 params:(n)=>`((f)=>(x)=>f(x)+f(${rep(Math.min(n,60000),(i)=>'x',',')}))(function(${rep(Math.min(n,60000),(i)=>'p'+i,',')}){return (p0|0)+(p${Math.min(n,60000)-1}|0)+arguments.length})`,
 spread:(n)=>`((a)=>(x)=>{a[0]=x;return s(...a)+m(...a)})(new Array(${Math.min(n*4,60000)}).fill(1))`,
 rest:(n)=>`((f)=>(x)=>f(${rep(Math.min(n,60000),(i)=>'x',',')}))((...r)=>r.length+r[${Math.min(n,60000)-1}])`,
 inlined:(n)=>`(x)=>{let t=0.5;${rep(n,(i)=>`t+=k(x,t);`)}return t}`,
 closures:(n)=>`(x)=>{const a=[];${rep(n,(i)=>`a.push(()=>x+${i});`)}return a[0]()+a[${n-1}]()}`,
 elements:(n)=>`(x)=>{const a=A;let t=0;${rep(n,(i)=>`t+=a[(x+${i})&7];a[${i%8}]=t&15;`)}return t}`,
 holes:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`t+=(H[(x+${i})&3]??0.5);`)}return t}`,
 fields:(n)=>`(x)=>{const o=O;let t=0;${rep(n,(i)=>`t+=o.a+o.b;o.a=x;`)}return t}`,
 strings:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`t+='abcdefgh'.charCodeAt((x+${i})&7);`)}return t}`,
 bigints:(n)=>`(x)=>{let t=BigInt(x);${rep(n,(i)=>`t=BigInt.asIntN(64,t*3n+${i}n);`)}return t}`,
 generators:(n)=>`((g)=>(x)=>[...g(x)].length)(function*(x){${rep(n,(i)=>`yield x+${i};`)}})`,
 labels:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`l${i}:{`)}${rep(n,(i)=>`t+=1;if(x===${i+3})break l${n-1-i};}`)}return t}`,
 math:(n)=>`(x)=>{let t=x;${rep(n,(i)=>`t=Math.${['floor','sqrt','abs','round'][i&3]}(t+${i}.5);`)}return t}`,
 destruct:(n)=>`(x)=>{let t=0;${rep(n,(i)=>`{const [a,b]=[x,${i}];t+=a+b;}`)}return t}`,
};
function g(x){return x+1}%NeverOptimizeFunction(g);function s(...a){return a.length+a[0]}function m(){return arguments.length+arguments[arguments.length-1]}function k(a,b){return a>1?a*0.5+b:b-a}
const h=(0,eval)(`(a,b,c)=>{let t=b;${rep(60,(i)=>`if(a===${i})t+=c;`)}return t*0.5}`);const A=[1,2,3,4,5,6,7,8],H=[1.5,,2.5,,],O={a:1,b:0.5};
const N=(arguments[1]??'300,3000').split(',').map(Number),only=arguments[2];const slow=[];
for(const name in S)if(only?only===name:!name.endsWith("_"))for(const n0 of N){const n=/^nested|^finallys|^labels/.test(name)?Math.min(n0,400):n0;let r;const t0=performance.now();let t1=0;try{const f=(0,eval)(S[name](n));%PrepareFunctionForOptimization(f);if(name==='inlined')%PrepareFunctionForOptimization(k);f(2);f(3);if(turbo)%OptimizeFunctionOnNextCall(f);else %OptimizeMaglevOnNextCall(f);t1=performance.now();r=[f(2),f(3),f(1001),f(2.5)]+''}catch(e){r=(e.name+' '+e.message).slice(0,80)}
  const t2=performance.now();print(name+' '+n+': '+r.slice(0,100));if(arguments[3]!==undefined)slow.push(name+' '+n+' '+Math.round(t1-t0)+' '+Math.round(t2-t1));}
if(arguments[3]!==undefined)printErr(slow.join('\n'));
