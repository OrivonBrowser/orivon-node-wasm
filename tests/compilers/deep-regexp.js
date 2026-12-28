// C++ that recurses: a regexp's groups.
let nested = 'a'; for (let i = 0; i < 1000; i++) nested = '(' + nested + ')a';
print('regexp', String('test'.match(RegExp(nested))), RegExp('(?:x?)'.repeat(60) + 'end').test('xxend'), RegExp('(\\d+(?:\\s|$))'.repeat(500)).exec('1 2 3') === null);
