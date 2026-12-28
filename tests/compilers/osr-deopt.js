// Flags: --allow-natives-syntax --no-lazy-feedback-allocation
// The inner loop is entered optimised and left by a deopt again and again until the better code is ready: --trace-osr counts up to 1,000 entries.
function load(a, i) {
  return a[i];
}

var a = new Int32Array(1000);
for (var i = 0; i < 1000; ++i) {
  var x = 0;
  for (var j = 0; j < a.length; ++j) {
    x += load(a, j);
  }
}
print(i, j, x);
