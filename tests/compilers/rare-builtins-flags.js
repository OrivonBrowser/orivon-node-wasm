// Flags: --allow-natives-syntax --js-source-phase-imports --turboshaft-assert-types --regexp-interpret-all --enable-experimental-regexp-engine
// Builtins that only a flag of V8 leads to: types that the optimizing compiler asserts as the code runs, the constructor nobody may call, the interpreter of regular expressions and the engine without backtracking.
const say = (name, ...v) => print(name, ...v.map(String));
const hot = (f, ...a) => { %PrepareFunctionForOptimization(f); f(...a); const first = f(...a); %OptimizeFunctionOnNextCall(f); return [first, f(...a), f(...a)]; };
say("numbers", hot((n, d) => { let i = 0, s = 0.5; for (let k = 0; k < n; k++) { i = i + k | 0; s = s * d + 1; } return i + s; }, 9, 1.25)); say("floats", hot((a, n) => { let s = 0; for (let k = 0; k < n; k++) { a[k] = Math.fround(k / 3); s += a[k]; } return s; }, new Float32Array(8), 8));
say("words", hot((a, b) => BigInt.asIntN(64, BigInt.asIntN(64, a) * BigInt.asIntN(64, b) + 1n), 2n ** 40n, 12345678901n), hot((a) => a >>> 1, -5));
const source = Object.getPrototypeOf(WebAssembly.Module); try { say(source.name, new source()); } catch (e) { say(source.name, e.name); } try { source(); } catch (e) { say(source.name, e.name); }
say("regexp", /(a+)(b)?\1/.exec("xaaba"), "a1b22".replace(/\d+/g, (m) => "<" + m + ">"), /^(?:x|y)*$/.test("xyxy"), /(?<n>\w)\k<n>/u.exec("abccd").groups.n);
{ const re = /(a|ab)(c|bcd)*(d*)/l; say("no backtracking", re.flags, re.exec("abcd"), "zzabcd".match(re)?.index, /x{2,3}/lg[Symbol.replace]("axxxbxx", "-")); }
