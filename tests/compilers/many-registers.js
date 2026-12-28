// Flags: --allow-natives-syntax
// A function whose frame is larger than all the memory below the stack is out of stack, as any that does not fit: a frame of 10 MB, called, made with new, resumed as a generator, and from compiled code.
const N = 2500000, names = []; for (let i = 0; i < N; i++) names.push('a' + i + '=x');
const text = 'var ' + names.join(',') + ';', says = g => { try { return g(); } catch (e) { return e.constructor.name; } }; names.length = 0;
const f = new Function('x', text + 'return a0 + a1'), g = new (function* () { }).constructor('x', text + 'yield a0');
print(says(() => f(1)), says(() => typeof new f(1)), says(() => g(1).next().value));
const call = () => says(() => f(1)); %PrepareFunctionForOptimization(call); call(); call(); %OptimizeFunctionOnNextCall(call); print(call(), call());
