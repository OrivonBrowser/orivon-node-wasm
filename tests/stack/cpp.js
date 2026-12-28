const P=typeof print==='function'?print:console.log;
function most(n,f,top=200000){let lo=0,hi=top,e;while(hi-lo>lo/40+1){const m=(lo+hi)>>1;try{f(m);lo=m}catch(x){e=x;hi=m}}P(n,lo,e?String(e).slice(0,40):'')}
const rep=(a,b,c)=>k=>eval(a.repeat(k)+b+c.repeat(k));
most('parens',rep('(','1',')'));most('arrays',rep('[','',']'));most('objects',k=>eval('('+'{a:'.repeat(k)+'1'+'}'.repeat(k)+')'));
most('blocks',rep('{','','}'));most('functions',rep('(function(){','','})'));most('arrows',rep('()=>','1',''));most('unary',rep('- ','1',''));
most('plus',k=>eval('1'+'+x'.repeat(k).replace(/x/g,'1')));most('ternary',rep('1?','1',':1'));most('power',rep('2**','1',''));most('ifs',rep('if(1)','1',''));
most('members',k=>eval('var o={};o=()=>o;o'+'()'.repeat(k)));most('templates',rep('`${','1','}`'));
const nest=k=>{let a=[];for(let i=0;i<k;i++)a=[a];return a};const no=k=>{let a={};for(let i=0;i<k;i++)a={a};return a};
most('stringify array',k=>JSON.stringify(nest(k)));most('stringify object',k=>JSON.stringify(no(k)));most('stringify indent',k=>JSON.stringify(nest(k),null,''+'x'),5000);
most('stringify replacer',k=>JSON.stringify(nest(k),(a,b)=>b));most('parse',k=>JSON.parse('['.repeat(k)+']'.repeat(k)));most('parse reviver',k=>JSON.parse('['.repeat(k)+']'.repeat(k),(a,b)=>b));
most('join',k=>String(nest(k)));most('flat',k=>nest(k).flat(Infinity));
most('proxy chain get',k=>{let p={};for(let i=0;i<k;i++)p=new Proxy(p,{});return p.x});most('proxy chain keys',k=>{let p={};for(let i=0;i<k;i++)p=new Proxy(p,{});return Object.keys(p)});
most('proxy call',k=>{let p=()=>1;for(let i=0;i<k;i++)p=new Proxy(p,{});return p()});most('bound chain',k=>{let p=()=>1;for(let i=0;i<k;i++)p=p.bind();return p()},20000);
most('cons flatten',k=>{let s='abcdefghijklmnop';for(let i=0;i<k;i++)s=i&1?s+'x':'x'+s;return s.charCodeAt(5)});
if(typeof structuredClone==='function')most('clone',k=>structuredClone(nest(k)));else most('clone',k=>d8.serializer.deserialize(d8.serializer.serialize(nest(k))));
most('regexp a?',k=>new RegExp('a?'.repeat(k)).exec('zz'),40000);most('regexp ncgroup',k=>new RegExp('(?:'.repeat(k)+'a'+')'.repeat(k)).exec('zz'),40000);
