// One large function of JavaScript with hundreds of variables that all live to its end: thousands of statements, conditions, loops and handlers, so that the compilers meet frames of many kilobytes, code that goes to the
// engine in parts, translations of a deopt with hundreds of values, and what they keep in mind of a function bounded. It is warmed with small integers and doubles, optimised, then called with what does not fit.
// What each call prints is a sum of every variable, and the first ones by name.
export function program(seed) {
  let s = (seed * 2654435761 + 12345) >>> 0; const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; let t = s ^ (s >>> 15); t = Math.imul(t, 0x2c1b3c6d); t ^= t >>> 12; return t >>> 0; }, R = (n) => next() % n, one = (...a) => a[R(a.length)];
  const kinds = { i: [], d: [], o: [], s: [], a: [], h: [] }, all = []; const size = one(150, 400, 900, 1800), many = one(8, 40, 150, 300), inner = R(3) === 0;
  const lines = []; let loops = 0, tries = 0;
  const v = (k) => one(...(kinds[k].length > 12 && R(3) ? kinds[k].slice(-12) : kinds[k]));
  const int = () => one(v('i'), v('i'), String(R(100)), 'k', `(${v('i')}&15)`, `${v('o')}.i`), num = () => one(v('d'), v('d'), v('i'), `${R(50)}.5`, `${v('o')}.d`, `(${v('h')}??0.25)`, '(-0)');
  const I = () => one(`(${int()}+${int()})|0`, `(${int()}-${int()})|0`, `Math.imul(${int()},${int()})`, `${int()}&${int()}`, `${int()}^${int()}`, `${int()}>>${R(33)}`, `${int()}<<${R(32)}`, `(${int()}>>>${1 + R(31)})`, `(${num()}*2)|0`, `${v('a')}[${int()}&3]|0`, `${v('s')}.length`, `${int()}%${1 + R(20)}`, `~${int()}`, `Math.max(${int()},${int()})`, `Math.abs(${int()}|0)`);
  const D = () => one(`${num()}+${num()}`, `${num()}-${num()}`, `${num()}*0.5`, `${num()}/${1 + R(7)}`, `Math.min(${num()},${num()})`, `Math.sqrt(Math.abs(${num()}))`, `-(${num()})`, `Math.floor(${num()})+0.5`, `${v('a')}[${int()}&3]`, `${num()}%3.5`, `+(${num()}>${num()})+0.5`);
  const C = () => one(`${int()}<${int()}`, `${num()}>${num()}`, `${int()}===${int()}`, `${v('h')}===undefined`, `${int()}&1`, `${v('s')}===${v('s')}`, `${num()}<=${num()}`, `Object.is(${num()},-0)`);
  const set = () => one(() => `${v('i')}=${I()};`, () => `${v('d')}=${D()};`, () => `${v('o')}.d=${D()};`, () => `${v('o')}.i=${I()};`, () => `${v('h')}=H[${int()}&7];`, () => `${v('a')}[${int()}&3]=${num()};`, () => `${v('s')}=${one(`'t'+(${int()}&7)`, `${v('s')}.slice(0,3)+'${R(9)}'`)};`, () => `${v('o')}={i:${I()},d:${D()},q:${R(4) ? 'null' : v('o')}};`, () => `${v('i')}++;`, () => `${v('d')}+=${v('i')};`)();
  const fresh = (k, e) => { const n = k + all.length; lines.push(`let ${n}=${e};`); kinds[k].push(n); all.push(n); };
  for (const [k, e] of [['i', 'x|0'], ['i', 'k+1'], ['d', 'y*0.5'], ['d', '-0'], ['o', '{i:1,d:0.5,q:null}'], ['o', '{i:k,d:y,q:null}'], ['s', "'s'"], ['s', "'u'+(k&3)"], ['a', '[1.5,2,3,4.25]'], ['a', '[0.5,-0,NaN,8]'], ['h', 'H[1]'], ['h', 'H[0]']]) fresh(k, e);
  const statement = (d) => { const r = R(20); if (r < 9 || d > 2) return set();
    if (r < 13) return `if(${C()}){${Array.from({ length: 1 + R(3) }, () => statement(d + 1)).join('')}}${R(2) ? `else{${statement(d + 1)}}` : ''}`;
    if (r < 14 && loops < 12) { loops++; const j = 'j' + loops; return `for(let ${j}=0;${j}<${1 + R(4)};${j}++){${statement(d + 1)}${v('i')}=(${v('i')}+${j})|0;${R(3) ? '' : `if(${C()})continue;`}${statement(d + 1)}}`; }
    if (r < 15 && tries < 10) { tries++; return `try{${statement(d + 1)}if(${C()})throw ${num()};${statement(d + 1)}}catch(e){${v('d')}=+e;${statement(d + 1)}}${R(2) ? `finally{${set()}}` : ''}`; }
    if (r < 16) return `if((k|0)===${10 + R(6)})hit(${R(1000)});`; if (r < 17) return `${v('d')}=small(${v('o')},${num()});`; if (r < 18) return `switch(${int()}&7){case 0:${set()}break;case 3:${set()}case 4:${set()}break;case 6:${set()}}`; return set(); };
  for (let n = 0; n < size; n++) { if (all.length < many && R(3) === 0) { const k = one('i', 'd', 'd', 'o', 's', 'a', 'h'); fresh(k, k === 'i' ? I() : k === 'd' ? D() : k === 'o' ? `{i:${I()},d:${D()},q:${R(3) ? 'null' : v('o')}}` : k === 's' ? `'v'+(${int()}&15)` : k === 'a' ? `[${num()},${num()},1.5,${num()}]` : `H[${int()}&7]`); } else lines.push(statement(0)); }
  const sum = (n) => ({ i: `m(${n});`, d: `m(${n});`, o: `m(${n}.i);m(${n}.d);`, s: `m(${n}.length+${n}.charCodeAt(0));`, a: `m(${n}[0]);m(${n}[3]);`, h: `m(${n});` })[n[0]];
  const body = lines.join('\n') + `\nconst m=mix;${all.map(sum).join('')}\nreturn [${all.slice(0, 40)}]`;
  return `const H=[1.5,,2.5,-0,,NaN,7,0.125];let total=0;const F=new Float64Array(1),W=new Int32Array(F.buffer);
function mix(v){if(v===undefined)v=77;F[0]=v===v?v:0.123;total=(Math.imul(total^W[0],16777619)^Math.imul(W[1],31))|0}
function small(o,d){const p={a:o.d,b:d};o.i=(o.i+1)|0;return p.a>p.b?p.b:p.a+0.5}
let act=0;function hit(n){if(act===1)%DeoptimizeFunction(big);if(act===2)gc({type:'minor'});if(act===3){%DeoptimizeFunction(big);gc({type:'minor'})}out(n)}
function big(x,y,k){${body}}
%PrepareFunctionForOptimization(big);const ask=(x,y,k)=>{total=0;let r;try{r=big(x,y,k)}catch(e){r=e}out(r);out(total)};
for(let i=0;i<4;i++)ask(i,i+0.5,i);%OptimizeMaglevOnNextCall(big);ask(1,1.5,2);ask(2,3.5,3);
for(const [x,y,k] of [[2**30,1e300,4],[-1,NaN,5],[1.5,-0,2**31-2],['7',undefined,1],[2**31,Infinity,-3]]){ask(x,y,k);%PrepareFunctionForOptimization(big);%OptimizeMaglevOnNextCall(big);ask(x,y,k)}
for(act=0;act<4;act++)for(let k=10;k<16;k++){ask(k,k*0.75,k);%PrepareFunctionForOptimization(big);${inner ? '%OptimizeFunctionOnNextCall(big)' : '%OptimizeMaglevOnNextCall(big)'}}`;
}
