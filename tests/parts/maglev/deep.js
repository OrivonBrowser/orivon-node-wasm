// Flags: --allow-natives-syntax --expose-gc
// Tiers: ignition maglev default turbolev osr
// Recursion to the end of the stack through optimised functions that hold doubles, holes, integers and objects that are never made: each frame looks whether it still has what it had, on the way back from a RangeError, from a
// deopt of all of them asked for at the bottom, from a collection there. How deep it went is not printed.
const turbo=%IsTurbofanEnabled();let n=0,bad=0,why='',plan='',bottom=0,fs=[],K=[];const opt=(f)=>turbo?%OptimizeFunctionOnNextCall(f):%OptimizeMaglevOnNextCall(f);
const wrong=(w)=>{bad++;why=why||w};function atBottom(){bottom++;if(plan.includes('gc'))gc({type:'minor'});if(plan.includes('deopt'))for(const f of fs)%DeoptimizeFunction(f);if(plan.includes('throw'))throw new RangeError('mine')}%NeverOptimizeFunction(atBottom);
const HAVE='const x=d*1.5+0.25,y=(d*7)|0,h=[1.5,,2.5][d&1],o={x,y,in:{d}},s="s"+(d&15);let z=-0;',CHECK='if(x!==d*1.5+0.25)wrong("x");if(y!==((d*7)|0))wrong("y");if((d&1)?h!==undefined:h!==1.5)wrong("h");if(o.x!==x||o.y!==y||o.in.d!==d)wrong("o");if(s!=="s"+(d&15))wrong("s");if(!Object.is(z,-0))wrong("z");';
const FORMS={
 plain:`function f(d,m){${HAVE}let r=0;if(d>=m)atBottom();else r=f(d+1,m);${CHECK}return r+1}`,
 caught:`function f(d,m){${HAVE}let r=0;try{if(d>=m)atBottom();else r=f(d+1,m)}catch(e){if(!(e instanceof RangeError))wrong("e");r=-1;if(d&1){${CHECK}throw e}}${CHECK}return r+1}`,
 after:`function f(d,m){${HAVE}let r=0;try{if(d>=m)atBottom();else r=f(d+1,m)}catch(e){r=0.5}finally{z=z*1}${CHECK}if(d<m&&(d&63)===0){try{r+=g(d)}catch(e){r+=2}}${CHECK}return r+0.5}function g(d){${HAVE}K[d&7]=[o,x];${CHECK}return x-x}`,
 made:`function C(d,m){${HAVE}this.x=x;if(d>=m)atBottom();else this.n=new C(d+1,m);${CHECK}this.y=y;if(new.target!==C)wrong("t");this.n=null}function f(d,m){const c=new C(d,m);if(c.x!==d*1.5+0.25)wrong("cx");return 1}`,
 spread:`function f(...a){const d=a[0],m=a[1];${HAVE}let r=0;if(d>=m)atBottom();else r=f(...[d+1,m],x,s);${CHECK}if(a[0]!==d||a.length!==(d===0?2:4))wrong("a");return r+1}`,
 each:`function f(d,m){${HAVE}let r=0;if(d>=m)atBottom();else r=[1].map(()=>f(d+1,m))[0];${CHECK}return r+1}`,
 mutual:`function f(d,m){${HAVE}const r=d>=m?(atBottom(),0):g(d+1,m,x,y);${CHECK}return r+1}function g(d,m,p,q){${HAVE}const r=d>=m?(atBottom(),0):f(d+1,m);if(p!==(d-1)*1.5+0.25)wrong("p");if(q!==(((d-1)*7)|0))wrong("q");${CHECK}return r+1}`,
 few:`function f(d,m,u,v){${HAVE}let r=0;if(d>=m)atBottom();else r=(d&1)?f(d+1,m):f(d+1,m,1,2,3,4,x);if(d>0&&arguments.length!==((d&1)?7:2))wrong("n"+arguments.length);${CHECK}return r+1}`};
for(const name in FORMS)for(const depth of [40,600,1e9])for(plan of ['','deopt','gc deopt','throw','throw deopt','gc throw']){fs=(0,eval)(`(()=>{/*${n++}*/${FORMS[name]};return [f${/function g/.test(FORMS[name])?',g':''}${/function C/.test(FORMS[name])?',C':''}]})()`);const f=fs[0],keep=plan;plan='';
  for(const q of fs)%PrepareFunctionForOptimization(q);f(0,3);f(0,5);for(const q of fs)opt(q);f(0,3);plan=keep;bad=0;why='';const out=[];for(let t=0;t<3;t++){bottom=0;let r;try{r=f(0,depth);r=depth>1e6?typeof r:r}catch(e){r=e.name+(e.message==='mine'?' mine':'')}out.push(r+(depth>1e6?'':' '+bottom))}print(name+' '+depth+' '+plan+': '+out.join(', ')+' wrong '+bad+why);}
