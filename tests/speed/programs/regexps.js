const lines = Array.from({ length: 400 }, (_, i) => `127.0.0.${i % 256} - - [10/Oct/2026:13:55:${i % 60}] "GET /page/${i}?q=${i * 7} HTTP/1.1" 200 ${i * 13}`);
const line = /^(\S+) \S+ \S+ \[([^\]]+)\] "(\w+) ([^ ?]+)(?:\?q=(\d+))? HTTP\/[\d.]+" (\d{3}) (\d+)$/;
globalThis.run = () => {
  let s = 0;
  for (let k = 0; k < 10; k++) for (const l of lines) { const m = line.exec(l); s += m[1].length + +m[5] + +m[7]; if (/page\/\d*7\b/.test(l)) s++; s += l.replace(/\d+/g, d => d.length).length; }
  return s;
};
