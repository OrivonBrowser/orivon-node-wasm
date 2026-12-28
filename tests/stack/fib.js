function fib(n){return n<2?n:fib(n-1)+fib(n-2)}
function leaf(a){return a+1} 
function calls(n){let s=0;for(let i=0;i<n;i++)s=leaf(s);return s}
function best(name,f,k=7){let b=1e9;for(let i=0;i<k;i++){const t=performance.now();f();b=Math.min(b,performance.now()-t)}print(name,b.toFixed(1)+'ms')}
fib(25);calls(1e5);
best('fib32',()=>fib(32));best('leaf calls 1e7',()=>calls(1e7));
