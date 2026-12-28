let n = 0; const f = () => { n++; f() }; try { f() } catch (e) { console.log(e instanceof RangeError, e.message, n > 1000) }
