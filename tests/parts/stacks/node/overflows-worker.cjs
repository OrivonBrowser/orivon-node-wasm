// node [--no-wasm-direct --liftoff-only] overflows-worker.cjs [5000] [locals]: WebAssembly overflows so often in a Worker (4 MB of stack) and is caught. Each tenth of the rounds says its time: it must not stand still, nor grow. Its engine stacks are counted by a line in the host (`create` in contexts.ts).
const { Worker, isMainThread, workerData } = require('node:worker_threads');
if (isMainThread) { const w = new Worker(__filename, { workerData: process.argv.slice(2).map(Number) }); w.on('error', (e) => console.log('ERROR', e)); w.on('exit', (c) => console.log('exit', c)); }
else { const [rounds = 5000, locals = 0] = workerData;
  const u=(n)=>{const r=[];do{r.push(n&127|(n>127?128:0));n>>>=7}while(n);return r},sec=(id,b)=>[id,...u(b.length),...b];
  const c=[]; for(let i=1;i<=locals;i++)c.push(0x20,0,0x41,i&63,0x6a,0x21,...u(i)); c.push(0x20,0,0x45,4,0x7f,0x41,0,5,0x20,0,0x41,1,0x6b,0x10,0,0x41,1,0x6a,0x0b); for(let i=1;i<=locals;i++)c.push(0x20,...u(i),0x73);
  const b=[...(locals?[1,...u(locals),0x7f]:[0]),...c,0x0b];
  const e=new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0,0x61,0x73,0x6d,1,0,0,0,...sec(1,[1,0x60,1,0x7f,1,0x7f]),...sec(3,[1,0]),...sec(7,[1,1,102,0,0]),...sec(10,[1,...u(b.length),...b])]))).exports;
  let a=100,z=1<<22; while(z-a>50){const m=(a+z)>>1;try{e.f(m);a=m}catch{z=m}} console.log('deep',a);
  let said={},t=performance.now(); for(let i=1;i<=rounds;i++){ let r='returned'; try{e.f(1<<29)}catch(x){r=x.name} said[r]=(said[r]??0)+1; if(i%Math.ceil(rounds/10)===0){console.log(i,JSON.stringify(said),(performance.now()-t).toFixed(0)+' ms');t=performance.now()} } }
