const text = 'The quick brown fox jumps over the lazy dog. '.repeat(200);
globalThis.run = () => {
  let h = 0; for (let k = 0; k < 10; k++) for (let i = 0; i < text.length; i++) h = h * 31 + text.charCodeAt(i) | 0;
  const words = text.split(' '); let out = ''; for (const w of words) out += w.toUpperCase() + '-'; h = h + out.length;
  for (let i = 0; i < 2000; i++) { const t = `item ${i}: ${words[i % 9]}`; h = h + t.length + t.indexOf(':') + t.slice(5).trim().length | 0; if (t.startsWith('item 19') && t.endsWith('dog.')) h++; }
  return h + out.replaceAll('FOX', 'cat').length + words.join('/').length;
};
