const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const C = require('../ui/composer'), { createPastes, extension, title } = require('../src/pastes');
// | is the caret, or two of them a selection.
const at = t => { const s = t.indexOf('|'), v = t.replace('|', ''), e = v.indexOf('|'); return e < 0 ? [v, s, s] : [v.replace('|', ''), s, e]; };
const show = x => x && x.v.slice(0, x.s) + '|' + (x.e > x.s ? x.v.slice(x.s, x.e) + '|' : '') + x.v.slice(x.e), enter = t => show(C.enter(...at(t)));
const known = n => ['compact', 'review', 'compare', 'ask chatgpt', 'ask claude'].includes(n), names = (t, o) => C.pieces(t, '', { first: true, alone: true, known, ...o }).filter(p => p[0]).map(p => p.join(':'));

test('commands and skills count anywhere, and only when they exist', () => {
  assert.deepEqual(names('/compact now'), ['cmd:/compact']); assert.deepEqual(names('/compact'), ['cmd:/compact']); assert.deepEqual(names('@chatgpt what is this'), ['cmd:@chatgpt']); assert.deepEqual(names('/ask chatgpt: hi'), ['cmd:/ask chatgpt']);
  assert.deepEqual(names('/compare @claude @chatgpt @nobody x'), ['cmd:/compare', 'cmd:@claude', 'cmd:@chatgpt']);
  assert.deepEqual(names('/compare 3 AIs: x'), ['cmd:/compare', 'cmd:3 AIs']); assert.deepEqual(names('/compare 3 @claude x'), ['cmd:/compare', 'cmd:3', 'cmd:@claude']); assert.deepEqual(names('/compare 3 day weeks'), ['cmd:/compare']);
  assert.deepEqual(names('/comp'), ['cmd try:/comp']); for (const t of ['/nothing here', '/usr/bin/env', '/compact/x', 'me@chatgpt', '@nobody hi', '5/6']) assert.deepEqual(names(t), [], t);
  assert.deepEqual(names('/compact', { first: false }), ['cmd:/compact']); assert.deepEqual(names('/comp', { alone: false }), []);
});
test('a command in the middle of a text is marked', () => {
  for (const [t, L] of [['use /compact', ['/compact']], ['first /review then /compact, please', ['/review', '/compact']], ['please (/review).', ['/review']], ['- use /review here', ['/review']], ['ask @claude about it', ['@claude']], ['see /usr/bin and/or 1/2', []], ['mail me@claude.ai or a@claude', []], ['type `/review` here', []], ['try /nothing', []], ['https://x.y/review', []]]) assert.deepEqual(names(t, { first: false, alone: false }).filter(x => x.startsWith('cmd')), L.map(x => 'cmd:' + x), t);
});
test('the command at the caret', () => {
  const T = (t, at = t.length) => { const x = C.token(t, at); return x && [x.mark, x.q, x.from, x.to]; };
  assert.deepEqual(T('please /rev'), ['/', 'rev', 7, 11]); assert.deepEqual(T('a /rev now', 4), ['/', 'r', 2, 6]); assert.deepEqual(T('x @cl'), ['@', 'cl', 2, 5]); assert.deepEqual(T('/'), ['/', '', 0, 1]); assert.deepEqual(T('one\ntwo /'), ['/', '', 8, 9]); assert.deepEqual(T('(/re'), ['/', 're', 1, 4]);
  for (const t of ['and/or', 'see /usr/bin', 'a@b', 'use `/re', '```\n/re', 'plain', '']) assert.equal(T(t), null, t);
});
test('links are web addresses, without the punctuation of the sentence', () => {
  for (const [t, u] of [['see https://a.com/x?y=1&z=2.', 'https://a.com/x?y=1&z=2'], ['(https://en.wikipedia.org/wiki/A_(b))', 'https://en.wikipedia.org/wiki/A_(b)'], ['go to www.plait.dev, now', 'www.plait.dev'], ['HTTP://A.COM', 'HTTP://A.COM'], ['"https://a.com"', 'https://a.com']]) assert.deepEqual(names(t), ['url:' + u], t);
  for (const t of ['javascript:alert(1)', 'file:///c:/x', 'http://', 'ahttps://x.y', 'a.com', '`https://a.com`']) assert.deepEqual(names(t).filter(x => x.startsWith('url')), [], t);
  assert.equal(C.address('www.a.com'), 'https://www.a.com/'); assert.equal(C.address('javascript:alert(1)'), '');
});
test('code: pairs of backticks, and blocks', () => {
  assert.deepEqual(names('a `b` c ``d ` e`` `f'), ['pill:`b`', 'pill:``d ` e``']); assert.deepEqual(names("don't `` ` ok"), []);
  assert.deepEqual(C.fences(['a', '```js', 'x', '', '```', 'b', '````', '```', '````']), ['', 'open', 'code', 'code', 'close', '', 'open', 'code', 'close']); assert.deepEqual(C.fences(['```js`', 'x']), ['', '']); assert.deepEqual(C.fences(['  ```', '1. a']), ['open', 'code']);
});
test('the pieces of any line are that line', () => {
  const bits = ['`', '``', '```', ' ', '/compact', '@claude', 'https://a.b/c)', 'www.', '1. ', 'iv. ', '- ', '\t', '😀', 'שלום', 'é', 'e\u0301', '.', '(', ')', 'x', '\u00a0'], pick = () => bits[Math.floor(Math.random() * bits.length)];
  for (let i = 0; i < 20000; i++) { const l = Array.from({ length: Math.random() * 12 }, pick).join(''), k = C.fences([l])[0]; assert.equal(C.pieces(l, k, { first: true, alone: true, known }).map(p => p[1]).join(''), l); assert.ok(C.pieces(l, k, { first: true, known }).every(p => p[1])); }
});

test('lists carry on', () => {
  for (const [a, b] of [['1. a|', '1. a\n2. |'], ['- a|', '- a\n- |'], ['* a|', '* a\n* |'], ['• a|', '• a\n• |'], ['1) a|', '1) a\n2) |'], ['9. a|', '9. a\n10. |'], ['a. apples|', 'a. apples\nb. |'], ['a) x|', 'a) x\nb) |'], ['i. apples|', 'i. apples\nii. |'], ['i) x|', 'i) x\nii) |'],
    ['i. x\nii. y\niii. z|', 'i. x\nii. y\niii. z\niv. |'], ['I. Intro\nII. Method|', 'I. Intro\nII. Method\nIII. |'], ['A. x\nB. y|', 'A. x\nB. y\nC. |'], ['I) x|', 'I) x\nII) |'], ['Plan:\ni. buy milk|', 'Plan:\ni. buy milk\nii. |'],
    ['g. x\nh. y|', 'g. x\nh. y\n|'], ['a. 1\nb. 2\nc. 3\nd. 4\ne. 5\nf. 6\ng. 7\nh. 8\ni. 9|', 'a. 1\nb. 2\nc. 3\nd. 4\ne. 5\nf. 6\ng. 7\nh. 8\ni. 9\nj. |'],
    ['1. one| two', '1. one\n2. |two'], ['  - a|', '  - a\n  - |'], ['1. a|\n2. b\n3. c', '1. a\n2. |\n3. b\n4. c'], ['i. a|\nii. b\niii. c', 'i. a\nii. |\niii. b\niv. c'], ['a. x\n\nb. y|', 'a. x\n\nb. y\nc. |']]) assert.equal(enter(a), b, a);
});
test('an empty item ends the list, or goes out one level', () => {
  assert.equal(enter('1. a\n2. |'), '1. a\n|'); assert.equal(enter('- a\n- |'), '- a\n|'); assert.equal(enter('i. a\nii. |'), 'i. a\n|'); assert.equal(enter('1. a\n   1. b\n   2. |'), '1. a\n   1. b\n2. |'); assert.equal(enter('1. a\n2. |\n3. b\n4. c'), '1. a\n|\n2. b\n3. c');
});
test('ordinary writing never becomes a list', () => {
  for (const t of ['I read chapter iv.', 'It was me and i.', 'see section i.', 'I. Newton wrote', 'I. Newton wrote the Principia.', 'A. Einstein', 'A. Smith said so', 'I. think so', 'i. think so', 'i. am late', 'i. dont know', 'i. e. the first', 'i.e. the first', 'a. m. or p. m.', 'a. lot of work', 'I. ', 'i.', 'a.', 'i. ', 'iv. he said', 'v. good', 'II. World War', 'IV. Henry', 'C. Darwin', 'c. 1850', 'x. y', 'mix. it', 'I am here. I. am', 'did. it', 'civil. war', '1.5 kg', '2026. That was', '100. foo', '1.a', '-5 degrees', '--- ', '---', '- - -', '* * *', '**bold** text', '*emph* x', '. x', 'a.b c', 'A.B. Yehoshua', 'Hello.\nI. Newton wrote', 'B. x\nC. y', 'I. Newton\nI. Kant',
    'This is a long wrapped sentence that somebody pasted, about the third part of\ni. the act of 1968', '1. ', '- ']) { assert.equal(enter(t + '|'), t + '\n|', t); assert.equal(C.holds(t, t.length), false, t); }
  assert.equal(enter('|1. a'), '\n|1. a'); assert.equal(enter('```\n1. a|\n```'), '```\n1. a\n|\n```');
});
test('plain Enter carries on a list or code, and sends the rest', () => {
  for (const t of ['1. a', '- a', 'i. apples', '1. a\n2. ', '7. a\n8. b', '```js', '```\nx']) assert.equal(C.holds(t, t.length), true, t);
  for (const t of ['hello', '7. What is the capital of France?', '1. a\n', '```\nx\n```', '', '/compact']) assert.equal(C.holds(t, t.length), false, t);
});
test('numbers follow when items come and go', () => {
  const cut = t => { const [v, s, e] = at(t); return C.change(v, s, e, ''); };
  assert.equal(cut('1. a\n|2. b\n|3. c\n4. d'), '1. a\n2. c\n3. d'); assert.equal(cut('1. a|\n2. b|\n3. c'), '1. a\n2. c'); assert.equal(cut('|1. a\n|2. b\n3. c'), '1. b\n2. c'); assert.equal(cut('i. a\n|ii. b\n|iii. c'), 'i. a\nii. c'); assert.equal(cut('A. a\n|B. b\n|C. c\nD. d'), 'A. a\nB. c\nC. d');
  assert.equal(cut('1. a\n   1. x\n|   2. y\n|   3. z\n2. b'), '1. a\n   1. x\n   2. z\n2. b'); assert.equal(cut('1. a\n|\n|1. x\n2. y'), '1. a\n1. x\n2. y'); assert.equal(cut('1. a\n1. b\n|1. c\n|1. d'), '1. a\n1. b\n1. d'); assert.equal(cut('x\n|y\n|z'), 'x\nz');
  assert.equal(C.change('1. a\n2. b', 4, 4, '\n2. n\n3. m'), '1. a\n2. n\n3. m\n4. b'); assert.equal(C.change('9. a\n10. b', 4, 4, '\n10. n'), '9. a\n10. n\n11. b');
});
test('a marker typed again by hand is not doubled', () => {
  const twice = t => show(C.twice(...at(t))); assert.equal(twice('1. a\n2. 2.|'), '1. a\n2. |'); assert.equal(twice('- a\n- -|'), '- a\n- |'); assert.equal(twice('1. a\n2. 3.|'), null); assert.equal(twice('2.|'), null);
});
test('Tab and Shift+Tab move an item with what hangs under it', () => {
  const tab = (t, out) => show(C.tab(...at(t), out));
  assert.equal(tab('1. a\n2. b|\n3. c'), '1. a\n   1. b|\n2. c'); assert.equal(tab('1. a\n   1. b\n2. c|'), '1. a\n   1. b\n   2. c|'); assert.equal(tab('- a\n- |b\n  - c'), '- a\n  - |b\n    - c'); assert.equal(tab('1. a|'), null); assert.equal(tab('plain|'), null);
  assert.equal(tab('1. a\n   1. x\n   2. y|\n   3. z\n2. b', true), '1. a\n   1. x\n2. y|\n   1. z\n3. b'); assert.equal(tab('1. a|', true), null); assert.equal(tab('1. a\n2. |b\n3. c|\n4. d'), '1. a\n   1. |b\n   2. c|\n2. d');
  assert.equal(tab('```\na|\n```'), '```\na  |\n```'); assert.equal(tab('```\n|a\nb|\n```'), '```\n  |a\n  b|\n```'); assert.equal(tab('```\n  a|\n```', true), '```\na|\n```');
});
test('Backspace after the marker takes it away', () => {
  const back = t => show(C.back(...at(t))); assert.equal(back('1. a\n2. |b\n3. c'), '1. a\n|b\n2. c'); assert.equal(back('1. a\n   1. |b'), '1. a\n2. |b'); assert.equal(back('1. a|'), null); assert.equal(back('I. |Newton'), null);
});
test('code blocks: closing, indentation and the way out', () => {
  assert.equal(enter('```js|'), '```js\n|\n```'); assert.equal(enter('```js|\ntext'), '```js\n|\n```\ntext'); assert.equal(enter('```\n  if (x) {|\n```'), '```\n  if (x) {\n  |\n```'); assert.equal(enter('```\nx\n\n|\n```'), '```\nx\n```\n|'); assert.equal(enter('```\nx\n|\n```'), '```\nx\n\n|\n```'); assert.equal(enter('```\nx\n\n|'), '```\nx\n```\n|');
  assert.equal(show(C.leave('```\nx\n```', 5)), '```\nx\n```\n|'); assert.equal(show(C.leave('```\nx', 5)), '```\nx\n```\n|'); assert.equal(show(C.leave('```\nx\n```\nafter', 5)), '```\nx\n```\n|after');
});
test('roman numerals go there and back', () => { for (let n = 1; n < 400; n++) assert.equal(C.fromRoman(C.roman(n)), n); for (const x of ['iiii', 'vx', 'mix', 'did', '']) assert.equal(C.fromRoman(x), 0); });
test('edits at any place keep every other letter', () => {
  const L = ['1. a', '2. b', '  - c', '', 'I. N', '```', 'x', '```', 'ii. q', '- d']; const bare = s => s.replace(/^[ \t]*(?:\d+|[a-z]+)[.)] /gim, '');
  for (let i = 0; i < 5000; i++) { const v = Array.from({ length: 1 + Math.random() * 9 }, () => L[Math.floor(Math.random() * L.length)]).join('\n'), a = Math.floor(Math.random() * (v.length + 1)), b = a + Math.floor(Math.random() * (v.length - a + 1)), out = C.change(v, a, b, '\n'); assert.equal(out.split('\n').length, (v.slice(0, a) + '\n' + v.slice(b)).split('\n').length); assert.equal(bare(out).length <= v.length + 1, true); const d = C.differ(v, out); assert.equal(v.slice(0, d.at) + d.ins + v.slice(d.at + d.del.length), out); for (const f of [C.enter, C.back, C.tab, C.leave]) { const x = f(v, a, a); if (x) assert.ok(x.s >= 0 && x.s <= x.v.length); } }
});

test('what counts as long', () => { assert.equal(C.isLong('x\n'.repeat(23)), false); assert.equal(C.isLong('x\n'.repeat(24)), true); assert.equal(C.isLong('x'.repeat(1999)), false); assert.equal(C.isLong('x'.repeat(2000)), true); });
test('a pasted text gets a fitting name and kind', () => {
  const kinds = { '.json': '{"a": [1, 2]}', '.py': 'import os\n\ndef run(x):\n    return x\n\nclass A:\n    pass', '.js': "const a = require('x');\nfunction b() {\n  console.log(a);\n}", '.ts': 'interface A {\n  b: string;\n}\nexport const c = 1;\ntype D = A | null', '.csv': 'name,age,city\nAnn,20,Rome\nBo,30,Oslo', '.tsv': 'a\tb\n1\t2\n3\t4', '.html': '<!DOCTYPE html>\n<p>x', '.sql': 'SELECT a\nFROM b\nWHERE c = 1\nORDER BY a', '.css': '.a {\n  color: red;\n}\n.b {\n  top: 0;\n}', '.cpp': '#include <iostream>\nint main() {\n  std::cout << 1;\n}', '.java': 'import java.util.*;\npublic class A {\n  public static void main(String[] a) {\n    System.out.println(1);\n  }\n}', '.md': '# Title\n\nSome **bold** words\n\n## Next\nmore', '.txt': 'Dear team,\n\nI went to the store, and then I selected from the list.\nIt was good.\n- one\n- two', '.diff': 'diff --git a/x b/x\n--- a/x' };
  for (const [e, t] of Object.entries(kinds)) assert.equal(extension(t), e, t); assert.equal(extension('# Notes\n```js\nconst a = 1;\nfunction b() {}\n```\nend'), '.md');
  assert.equal(title('## Meeting notes for Monday, with everyone in the whole company\nx'), 'Meeting notes for Monday, with everyone'); assert.equal(title('{\n  "name": "plait"\n}'), 'name plait'); assert.equal(title('../../etc/passwd'), 'etc passwd'); assert.equal(title('CON'), 'Pasted text'); assert.equal(title('***\n\n'), 'Pasted text'); assert.equal(title('--rf x'), 'rf x'); assert.equal(title('报告：第一章'), '报告 第一章');
});
test('pasted files: saved, read back, kept while needed, and nothing outside the folder is read', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-p-')), dir = path.join(root, 'pastes'), P = createPastes(dir), a = P.save('Hello there\nsecond 😀\n'), b = P.save('Hello there\nother'), pic = P.save({ type: 'image/png', bytes: new Uint8Array([1, 2, 3]) });
  assert.equal(path.basename(a), 'Hello there.txt'); assert.equal(path.basename(b), 'Hello there 2.txt'); assert.equal(P.read(a), 'Hello there\nsecond 😀\n'); assert.deepEqual(P.peek(a), { head: 'Hello there\nsecond 😀', lines: 2 }); assert.equal(P.peek(pic).image, 'data:image/png;base64,AQID'); assert.throws(() => P.save({ type: 'image/svg+xml', bytes: new Uint8Array([1]) }));
  const other = path.join(root, 'secret.txt'); fs.writeFileSync(other, 'x'); for (const p of [other, path.join(dir, '..', 'secret.txt'), dir, 'nope']) { assert.equal(P.peek(p), null); assert.throws(() => P.read(p)); }
  assert.equal(P.clean([]), 0); const old = Date.now() / 1000 - 9 * 86400; for (const f of [a, b]) fs.utimesSync(f, old, old); assert.equal(P.clean([a.toUpperCase()]), 1); assert.ok(fs.existsSync(a) && !fs.existsSync(b) && fs.existsSync(pic)); assert.equal(createPastes(path.join(root, 'none')).clean(), 0);
});
