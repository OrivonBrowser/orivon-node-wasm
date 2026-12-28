// llhttp.js <llhttp.wasm of deps/undici>: a small module that calls JavaScript: its first answers and its steady state.
const fs=require('fs');const t0=performance.now();
const mod=new WebAssembly.Module(fs.readFileSync(process.argv[2]));let calls=0;
const cb=()=>{calls++;return 0};const env={};for(const i of WebAssembly.Module.imports(mod))env[i.name]=cb;
const e=new WebAssembly.Instance(mod,{env}).exports;const msg=Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: public, max-age=43200\r\nVary: Accept-Encoding, Origin\r\nContent-Length: 27\r\nDate: Sun, 27 Dec 2026 10:00:00 GMT\r\n\r\n{"a":1,"b":[1,2,3],"c":"d"}');
e._initialize?.();const p=e.llhttp_alloc(2),b=e.malloc(4096);const mem=new Uint8Array(e.memory.buffer);
const run=(n)=>{for(let i=0;i<n;i++){mem.set(msg,b);const r=e.llhttp_execute(p,b,msg.length);if(r)throw r}};
const out=[];let done=0;for(const n of [1,30,300,3000,30000,100000]){const t=performance.now();run(n-done);done=n;out.push(n+': '+(performance.now()-t).toFixed(1))}
console.log(out.join('  '),'calls',calls,'all',(performance.now()-t0).toFixed(0));
