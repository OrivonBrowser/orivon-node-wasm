const data = Array.from({ length: 500 }, (_, i) => ({ id: i, name: 'user ' + i, tags: ['a', 'b' + i, null], address: { street: i + ' "Main" St', zip: 10000 + i, at: [i / 7, -i] }, on: i % 2 === 0 }));
globalThis.run = () => { const t = JSON.stringify(data); const back = JSON.parse(t); return t.length + back[499].address.zip + JSON.stringify(back, (k, v) => k === 'zip' ? undefined : v).length; };
