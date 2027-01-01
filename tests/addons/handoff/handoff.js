// Two threads that each optimise a loop and leave the optimised code again,
// thousands of times, and hand V8 to the other in between.
const { start, pass, finish } = require(process.argv[2] ?? './build/Release/handoff.node')
const turns = Number(process.argv[3] ?? 6000)

function loop (name) {
  const made = new Function('turns', 'again', `
    let sum = 0;
    for (let i = 0; i < turns; i++) { sum += i & 3; again(i); }
    return sum;`)
  const again = () => {
    pass();
    %ClearFunctionFeedback(made);
    %PrepareFunctionForOptimization(made);
    %OptimizeOsr(1);
  }
  %PrepareFunctionForOptimization(made);
  return () => { said.push(`${name}: ${made(turns, again)}`) }
}

// A call that waits in the middle of another one, at every depth.
function deep (name) {
  const down = (n) => { if (n % 7 === 0) pass(); return n === 0 ? 0 : 1 + down(n - 1) }
  return () => {
    let sum = 0
    for (let i = 0; i < 40; i++) sum += down(3000)
    said.push(`${name}: ${sum}`)
  }
}

const said = []
for (const [kind, a, b] of [['loops', loop, loop], ['depth', deep, deep], ['both', loop, deep]]) {
  start(b('other'))
  try { a('main')() } catch (error) { said.push(`main: ${error}`) }
  const failed = finish()
  if (failed !== undefined) said.push(`other: ${failed}`)
  console.log(kind, said.splice(0).sort().join(', '))
}
