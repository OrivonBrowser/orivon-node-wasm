// Contexts of node:vm are made and dropped while the event loop turns. What is used has to stay level, as on Linux; without patch 1680 the heap is full after some 18,000.
const vm = require('vm');
const mb = () => (process.memoryUsage.rss() / 1048576) | 0;
const used = () => (process.memoryUsage().heapUsed / 1048576) | 0;
let round = 0;
function step() {
  for (let i = 0; i < 1000; i++) vm.createContext({});
  round++;
  setTimeout(() => {
    console.log('contexts', round * 1000, 'rss', mb(), 'used', used());
    if (round < 30) setTimeout(step, 0); else console.log('done');
  }, 0);
}
step();
