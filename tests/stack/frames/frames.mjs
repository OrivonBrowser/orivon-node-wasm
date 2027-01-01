// frames.mjs f.wasm...: per function: locals, bytes, charge, engine frame (TurboFan, Liftoff) in native d8
import {execFileSync} from 'node:child_process';import {readFileSync,writeFileSync} from 'node:fs';
export function parse(u){let p=8;const leb=()=>{let r=0,s=0,b;do{b=u[p++];r+=(b&127)*2**s;s+=7}while(b&128);return r};const out={imports:0,funcs:[],types:[]};let types=[],fi=[];
 while(p<u.length){const id=u[p++],n=leb(),e=p+n;
  if(id==1){let c=leb();const val=()=>{const t=u[p++];if(t==0x63||t==0x64)leb();return t};const comp=()=>{let k=u[p++];if(k==0x50||k==0x4f){let m=leb();while(m--)leb();k=u[p++]}if(k==0x60){let a=leb(),A=[];while(a--)A.push(val());let r=leb(),R=[];while(r--)R.push(val());types.push([A,R])}else if(k==0x5e){val();p++;types.push(0)}else if(k==0x5f){let m=leb();while(m--){val();p++}types.push(0)}};while(c--){if(u[p]==0x4e){p++;let m=leb();while(m--)comp()}else comp()}}
  else if(id==2){let c=leb();while(c--){for(let i=0;i<2;i++){const l=leb();p+=l}const k=u[p++];if(k==0){leb();out.imports++}else if(k==1){const t=u[p++];if(t==0x63||t==0x64)leb();const f=u[p++];leb();if(f&1)leb()}else if(k==2){const f=u[p++];leb();if(f&1)leb()}else if(k==3){const t=u[p++];if(t==0x63||t==0x64)leb();p++}else{p++;leb()}}}
  else if(id==3){let c=leb();while(c--)fi.push(leb())}
  else if(id==10){let c=leb(),i=0;while(c--){const len=leb(),s=p;let g=leb(),L={};while(g--){const k=leb(),t=u[p++];if(t==0x63||t==0x64)leb();L[t]=(L[t]||0)+k}
    const code0=p;const ch=new Set;for(let q=p;q<s+len-6;q++)if(u[q]==0x41&&u[q+1]&128&&u[q+2]&128&&u[q+3]&128&&u[q+4]&128&&!(u[q+5]&128)&&(u[q+6]==0x6a||u[q+6]==0x6b)){let v=0;for(let j=0;j<5;j++)v|=(u[q+1+j]&127)<<(7*j);ch.add(v)}
    out.funcs.push({code0,end:s+len,index:out.imports+i,params:(types[fi[i]]||[[]])[0].length,types:(types[fi[i]]||[[]])[0].map(t=>({0x7f:'i',0x7e:'l',0x7d:'f',0x7c:'d',0x7b:'v'}[t]||'r')).join(''),i32:L[0x7f]||0,i64:L[0x7e]||0,f:(L[0x7d]||0)+(L[0x7c]||0),v:L[0x7b]||0,ref:Object.entries(L).filter(([k])=>k<0x7b).reduce((a,[,b])=>a+b,0),len,charge:[...ch].join(),sub:(()=>{for(let q=s;q<Math.min(s+len,s+400);q++)if(u[q]==0x41){let v=0,j=q+1,k=0;do{v+=(u[j]&127)*2**(7*k++)}while(u[j++]&128);if(u[j]==0x6b)return v}return 0})()});p=s+len;i++}}
  p=e}
 return out}
const JOB=`${process.env.TMPDIR||'/tmp'}/frames-${process.pid}.js`;const D8=process.env.NW_NATIVE_D8;
export function engine(f,flags){writeFileSync(JOB,`new WebAssembly.Module(readbuffer('${f}'))`);let t='';try{t=execFileSync(D8,[...flags,'--no-wasm-lazy-compilation','--no-wasm-native-module-cache','--print-wasm-code',JOB],{maxBuffer:1<<30,stdio:['ignore','pipe','ignore']}).toString('latin1')}catch(e){t=(e.stdout||'').toString('latin1');if(!t)return {err:e}}
 const r={};for(const part of t.split('--- WebAssembly code ---').slice(1)){const i=/^index: (\d+)/m.exec(part);if(!i)continue;let m=/REX\.W sub(?:q|l)? rsp,0x([0-9a-f]+)/.exec(part);const b=/Instructions \(size = (\d+)/.exec(part);r[i[1]]={sub:m?parseInt(m[1],16):0,size:+b[1]}}
 return r}
if(process.argv[1].endsWith('frames.mjs'))for(const f of process.argv.slice(2)){const m=parse(readFileSync(f)),a=engine(f,['--no-liftoff','--no-wasm-inlining']),b=engine(f,['--liftoff-only']);console.log(f);for(const x of m.funcs)console.log(' ',JSON.stringify(x).replace(/"/g,''),'TF',a[x.index]?.sub,'code',a[x.index]?.size,'L',b[x.index]?.sub)}
