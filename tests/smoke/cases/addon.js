require('fs').writeFileSync('/tmp/none.node', 'not a library'); try { process.dlopen({ exports: {} }, '/tmp/none.node') } catch (e) { console.log(e.code) }
