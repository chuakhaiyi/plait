// Export files from the websites: Gemini from Takeout, odd archives, hostile files, and finding an export in Downloads.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const { readExport, readExports, markdown } = require('../src/import'), { createBring, sniff } = require('../src/bring'), { cpu, yard } = require('./speed');

const temp = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-imp-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })); return (name, data) => { const f = path.join(dir, name); if (data !== undefined) fs.writeFileSync(f, data); return f; }; };
const wait = n => new Promise(r => setTimeout(r, n)), json = x => JSON.stringify(x);
// A small zip. big: the numbers are kept the way archives over 4 GB keep them.
function zip(files, big) {
  const parts = [], dir = []; let at = 0;
  for (const [n, text] of Object.entries(files)) {
    const name = Buffer.from(n), raw = Buffer.from(text), z = zlib.deflateRawSync(raw), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    const d = Buffer.alloc(46), x = Buffer.alloc(big ? 28 : 0); d.writeUInt32LE(0x02014b50); d.writeUInt16LE(8, 10); d.writeUInt32LE(big ? 0xffffffff : z.length, 20); d.writeUInt32LE(big ? 0xffffffff : raw.length, 24); d.writeUInt16LE(name.length, 28); d.writeUInt16LE(x.length, 30); d.writeUInt32LE(big ? 0xffffffff : at, 42);
    if (big) { x.writeUInt16LE(1, 0); x.writeUInt16LE(24, 2); x.writeBigUInt64LE(BigInt(raw.length), 4); x.writeBigUInt64LE(BigInt(z.length), 12); x.writeBigUInt64LE(BigInt(at), 20); }
    parts.push(h, name, z); dir.push(d, name, x); at += 30 + name.length + z.length;
  }
  const len = dir.reduce((n, b) => n + b.length, 0), n = Object.keys(files).length, e = Buffer.alloc(22), more = []; e.writeUInt32LE(0x06054b50); e.writeUInt16LE(big ? 0xffff : n, 8); e.writeUInt16LE(big ? 0xffff : n, 10); e.writeUInt32LE(big ? 0xffffffff : len, 12); e.writeUInt32LE(big ? 0xffffffff : at, 16);
  if (big) { const r = Buffer.alloc(56), l = Buffer.alloc(20); r.writeUInt32LE(0x06064b50); r.writeBigUInt64LE(44n, 4); r.writeBigUInt64LE(BigInt(n), 24); r.writeBigUInt64LE(BigInt(n), 32); r.writeBigUInt64LE(BigInt(len), 40); r.writeBigUInt64LE(BigInt(at), 48); l.writeUInt32LE(0x07064b50); l.writeBigUInt64LE(BigInt(at + len), 8); l.writeUInt32LE(1, 16); more.push(r, l); }
  return Buffer.concat([...parts, ...dir, ...more, e]);
}
function tgz(files) {
  const all = []; for (const [name, text] of Object.entries(files)) { const raw = Buffer.from(text), h = Buffer.alloc(512); h.write(name, 0); h.write(raw.length.toString(8).padStart(11, '0'), 124); h.write('0', 156); h.write('ustar', 257); h.write('00', 263); all.push(h, raw, Buffer.alloc((512 - raw.length % 512) % 512)); }
  return zlib.gzipSync(Buffer.concat([...all, Buffer.alloc(1024)]));
}
const claude = (uuid, day, ...said) => ({ uuid, name: `Chat ${uuid}`, created_at: '2026-01-01T00:00:00Z', updated_at: `2026-01-0${day}T00:00:00Z`, chat_messages: said.map((text, i) => ({ sender: i % 2 ? 'assistant' : 'human', text, created_at: '2026-01-01T00:00:00Z' })) });
const asked = (title, time, html, id) => ({ header: 'Gemini Apps', title, time, products: ['Gemini Apps'], ...(html && { safeHtmlItem: [{ html }] }), ...(id && { titleUrl: `https://gemini.google.com/app/${id}` }) });
const cell = (ask, date, say, id, app = 'Gemini Apps') => `<div class="outer-cell mdl-cell mdl-cell--12-col mdl-shadow--2dp"><div class="mdl-grid"><div class="header-cell mdl-cell mdl-cell--12-col"><p class="mdl-typography--title">${app}<br></p></div><div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">${ask}<br>${date}<br>${say}</div><div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1 mdl-typography--text-right"></div><div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption"><b>Products:</b><br>&emsp;${app}<br>${id ? `<b>Details:</b><br>&emsp;<a href="https://gemini.google.com/app/${id}">Link</a><br>` : ''}</div></div></div>`;
const web = (...cells) => `<html><head><title>My Activity</title><style>.outer-cell{margin:0}</style></head><body><div class="mdl-grid">${cells.join('')}</div></body></html>`;
const says = c => c.m.map(m => [m.r, m.t]), GEMINI = 'Takeout/Meine Aktivitäten/Gemini-Apps/MeineAktivitäten';

test('Gemini as JSON: turns are grouped by the id in their link, oldest first', t => {
  const file = temp(t), L = readExport(file('a.json', json([
    asked('Prompted And for the wet track?', '2026-12-10T09:05:00.000Z', '<p>Use <b>intermediate</b> tyres.</p>', 'a1b2c3d4e5f60718'), asked('Prompted Other', '2026-12-10T09:03:00.000Z', '<p>Yes</p>', 'ffff'), asked('Gave feedback: Good response', '2026-12-10T09:02:00.000Z'), asked('Used Gemini Apps', '2026-12-10T09:01:00.000Z'),
    { ...asked('Prompted\u00a0Which tyres?', '2026-12-10T09:00:00.000Z', '', 'a1b2c3d4e5f60718'), attachedFiles: ['x/track.png', { name: 'laps.csv' }] }, { header: 'Search', title: 'Searched for tyres', time: '2026-12-10T08:00:00.000Z', products: ['Search'] }])));
  assert.deepEqual(L.map(c => [c.id, c.ai, c.t]), [['web:gemini:a1b2c3d4e5f60718', 'gemini', 'Which tyres?'], ['web:gemini:ffff', 'gemini', 'Other']]); assert.equal(L.skipped, 2);
  assert.deepEqual(says(L[0]), [['you', 'Which tyres?\n\nAttached: track.png, laps.csv'], ['you', 'And for the wet track?'], ['ai', 'Use **intermediate** tyres.']]);
  assert.equal(L[0].created, Date.parse('2026-12-10T09:00:00Z')); assert.equal(L[0].at, Date.parse('2026-12-10T09:05:00Z'));
});
test('Gemini as HTML, in a zip whose folder names are translated, next to files that are not chats', t => {
  const file = temp(t), id = 'a1b2c3d4e5f60718', page = web(cell('Prompted&nbsp;And by date?', 'Nov 9, 2026, 9:20:00\u202fPM PST', '', id), cell('Prompted&nbsp;How do I list files?<br>By size &amp; name', 'Nov 9, 2026, 9:15:42 PM PST', '<p>Use <code>ls -lS</code>. See https://gemini.google.com/app/wrong</p>', id), cell('Searched for x', 'Nov 9, 2026, 9:00:00 PM PST', '', '', 'Search'));
  const f = file('takeout.zip', zip({ 'Takeout/Gemini/gemini_gems_data.html': '<p>Gems</p>', [GEMINI + '.html']: page, 'Takeout/Meine Aktivitäten/Gemini-Apps/upload.json': '{broken', 'Takeout/Fit/a.json': '{"a":1}' })), L = readExport(f);
  assert.deepEqual(L.map(c => c.id), ['web:gemini:' + id]); assert.equal(L[0].created, Date.UTC(2026, 10, 10, 5, 15, 42));
  assert.deepEqual(says(L[0]), [['you', 'How do I list files?\nBy size & name'], ['ai', 'Use `ls -lS`. See https://gemini.google.com/app/wrong'], ['you', 'And by date?']]);
});
test('without a link a pause starts a new chat, and its id is the same every time, in both formats', t => {
  const file = temp(t), J = [asked('Prompted three', '2026-11-10T07:00:00.500Z', '<p>c</p>'), asked('Prompted two', '2026-11-10T05:40:00.200Z', '<p>b</p>'), asked('Prompted one', '2026-11-10T05:15:42.900Z', '<p>a</p>')];
  const a = readExport(file('a.json', json(J))), b = readExport(file('b.json', json([asked('Prompted four', '2026-11-11T07:00:00Z', '<p>d</p>'), ...J])));
  assert.deepEqual(a.map(c => c.m.map(m => m.t)), [['one', 'a', 'two', 'b'], ['three', 'c']]); assert.match(a[0].id, /^web:gemini:at-[0-9a-f]{24}$/); assert.notEqual(a[0].id, a[1].id); assert.deepEqual(b.slice(0, 2).map(c => c.id), a.map(c => c.id)); assert.equal(b.length, 3);
  const h = readExport(file('c.html', web(cell('Prompted&nbsp;one', 'Nov 9, 2026, 9:15:42 PM PST', '<p>a</p>')))); assert.equal(h[0].id, a[0].id);
});
test('dates and question marks of other languages', t => {
  const file = temp(t), at = Date.UTC(2026, 10, 9, 20, 15, 42);
  for (const [ask, date, q] of [['Eingegebener Prompt: Was nun?', '09.11.2026, 21:15:42 MEZ', 'Was nun?'], ['Prompt saisi&nbsp;: Et alors ?', '9 nov. 2026, 21:15:42 CET', 'Et alors ?'], ['Has enviado la petición Hola', '9 de noviembre de 2026, 21:15:42 CET', 'Hola'], ['Prompt inserito: Ciao', '9 nov 2026, 21:15:42 CET', 'Ciao'], ['Unknown words Hello', '2026/11/10 5:15:42 JST', 'Unknown words Hello'], ['Prompted hello', 'Nov 10, 2026, 4:15:42 AM GMT+08:00', 'hello'], ['Prompted hello', '2026年11月10日 GMT+8 04:15:42', 'hello']]) {
    const [c] = readExport(file('x.html', web(cell(ask, date, '<p>ok</p>')))); assert.deepEqual([c.created, says(c)], [at, [['you', q], ['ai', 'ok']]], date);
  }
  const [c] = readExport(file('y.html', web(cell('Prompted lunch', 'Nov 9, 2026, 9:15:42 PM', '<p>ok</p>')))); assert.equal(c.created, new Date(2026, 10, 9, 21, 15, 42).getTime());
});
test('an answer becomes Markdown', () => {
  for (const [html, md] of [
    ['<p>Do:</p><ul><li>one<ul><li><p>deep</p></li></ul></li><li><b>two </b>x</li></ul><p>End</p>', 'Do:\n\n- one\n  - deep\n- **two** x\n\nEnd'], ['<ol start="3"><li><p>a</p></li><li>b</li></ol>', '3. a\n4. b'], ['<h2>T</h2><p>x<br>y</p><hr><p>z</p>', '## T\n\nx\ny\n\n---\n\nz'],
    ['<pre><code class="language-js">a &lt; b\n  c</code></pre>', '```js\na < b\n  c\n```'], ['<p>see <a href="https://a.b/x(1)">the <i>page</i></a>, <a href="javascript:x()">no</a></p>', 'see [the *page*](https://a.b/x%281%29), no'],
    ['<table><tr><th>A</th><th>B</th></tr><tr><td>1|2</td><td><b>x</b></td></tr></table>', '| A | B |\n| --- | --- |\n| 1\\|2 | **x** |'], ['<blockquote><p>q</p><p>r</p></blockquote>after', '> q\n>\n> r\n\nafter'],
    ['a<script>bad()</script><style>p{}</style><foo onclick="x>y">b</foo> 1 < 2 &lt;img src=x&gt; &#8364;<!-- no -->', 'ab 1 < 2 \\<img src=x> €'], ['', ''],
  ]) assert.equal(markdown(html), md, html);
});
test('hostile files end quickly and never leave their place', t => {
  const file = temp(t); yard(); const before = cpu(yard), ms = cpu(() => {
  for (const x of ['<', '<a "', '<a href="', '<!--', '<script>', '`', '*', '&', '&#', '<ul><li>', '<table><tr><td>', '<blockquote>', '<b><i>', '<br', '<p ', '</li>', ' \n', '[']) assert.equal(typeof markdown('x' + x.repeat(1e5) + 'y'), 'string');
  for (const x of ['<br', '<p ', '<br>2026 1:11', '<div class="content-cell']) assert.ok(Array.isArray(readExport(file('h.html', web(cell('Prompted a', 'Nov 9, 2026, 9:15:42 PM', '<p>b</p>', 'ok'), cell('Prompted ' + x.repeat(5e4), 'never', x.repeat(5e4)))))));
  const many = Array.from({ length: 4000 }, (_, i) => cell(`Prompted q${i}`, 'Nov 9, 2026, 9:15:42 PM PST', '<p>Some <b>words</b> of text.</p><ul><li>a</li></ul>'.repeat(40), 'c' + i % 50)); assert.equal(readExport(file('m.html', web(...many))).length, 50);
  }), times = ms / ((before + cpu(yard)) / 2); console.log(`hostile files read in ${Math.round(ms)} ms, ${times.toFixed(1)} times the yardstick`); assert.ok(times < 12, 'too slow');
  const evil = '{"uuid":"../../<img src=x>","name":"n","__proto__":{"polluted":1},"chat_messages":[null,{"sender":"human","text":"hi","content":"x"}]}', L = readExport(file('e.json', `[null,1,"x",${evil},{"id":"g","mapping":{},"current_node":"__proto__"},{"uuid":"z","chat_messages":[{"text":{}}]}]`));
  assert.equal(L.length, 1); assert.match(L[0].id, /^web:claude:[0-9a-f]{32}$/); assert.equal({}.polluted, undefined); assert.equal(L.skipped, 2);
  assert.throws(() => readExport(file('n.json', '['.repeat(1e5))), /could not be read/); assert.throws(() => readExport(file('n.zip', 'PK\x03\x04 cut off')), /damaged/); assert.throws(() => readExport(file('n.tgz', Buffer.from([0x1f, 0x8b, 8, 0, 1]))), /damaged/); assert.throws(() => readExport(file('g.html', '<p>Hello</p>')), /My Activity with Gemini Apps/);
  const cut = zip({ 'conversations.json': json([claude('a', 1, 'hi')]) }); cut.writeUInt32LE(0x7fffffff, cut.length - 6); assert.throws(() => readExport(file('c.zip', cut)), /damaged/);
});
test('zip64, .tgz, a page of its own, and the split files of Claude', t => {
  const file = temp(t), one = json([claude('a', 1, 'hi', 'yo')]), page = web(cell('Prompted hi', 'Nov 9, 2026, 9:15:42 PM PST', '<p>yo</p>', 'g1'));
  assert.deepEqual(readExport(file('a.zip', zip({ 'conversations.json': one, 'users.json': '[]' }, true))).map(c => c.id), ['web:claude:a']);
  const tar = file('t.tgz', tgz({ 'Takeout/archive_browser.html': '<p>x</p>', 'Takeout/My Activity/Gemini Apps/My Activity.html': page })); assert.deepEqual(readExport(tar).map(c => [c.id, says(c)]), [['web:gemini:g1', [['you', 'hi'], ['ai', 'yo']]]]); assert.equal(sniff(tar), 'gemini');
  assert.deepEqual(readExport(file('p.zip', zip({ 'projects/p1.json': json({ uuid: 'p', name: 'Project', docs: [] }), 'more/c1.json': json(claude('b', 1, 'hi')), 'conversations-001.json': one }))).map(c => c.id), ['web:claude:a', 'web:claude:b']);
});
test('several files together keep the newer copy, and a bad one does not stop the others', t => {
  const file = temp(t), a = file('a.json', json([claude('x', 1, 'old'), claude('y', 1, 'only')])), b = file('b.json', json([claude('x', 2, 'old', 'new')])), bad = file('c.json', '[{"a":1}]'), gone = file('none.zip');
  for (const L of [[a, b, bad, gone], [b, a, bad, gone]]) { const r = readExports(L); assert.deepEqual(r.chats.map(c => [c.id, c.m.length]).sort(), [['web:claude:x', 2], ['web:claude:y', 1]]); assert.equal(r.skipped, 0); assert.deepEqual(r.bad.map(x => x.file), [bad, gone]); assert.match(r.bad[0].error, /No Claude or ChatGPT/); assert.equal(r.bad[1].error, 'That file could not be opened.'); }
});
test('an export is recognised without reading its chats', t => {
  const file = temp(t), page = web(cell('Prompted hi', 'Nov 9, 2026, 9:15:42 PM PST', '<p>yo</p>', 'g1'));
  for (const [name, data, ai] of [['data-2026.zip', zip({ 'conversations.json': '[]', 'users.json': '[]' }), 'claude'], ['0f3c.zip', zip({ 'conversations.json': '[]', 'chat.html': '', 'user.json': '{}' }), 'chatgpt'], ['takeout-1.zip', zip({ [GEMINI + '.html']: 'x' }), 'gemini'], ['gems.zip', zip({ 'Takeout/Gemini/gems.html': 'x' }), ''], ['photos.zip', zip({ 'a.jpg': 'x' }), ''],
    ['c.json', json([claude('a', 1, 'hi')]), 'claude'], ['g.json', json([asked('Prompted a', '2026-11-11T07:00:00Z', '<p>d</p>')]), 'gemini'], ['long.html', page.replace('<style>', '<style>' + 'a{b:c}'.repeat(3e4)), 'gemini'], ['bank.html', '<p>Gemini</p>', ''], ['notes.txt', json([claude('a', 1, 'hi')]), ''], ['cut.zip', zip({ 'conversations.json': '[]', 'users.json': '[]' }).subarray(0, 60), '']]) assert.equal(sniff(file(name, data)), ai, name);
  assert.equal(sniff(file('missing.zip')), '');
});
test('an export in Downloads is found once, when its download is finished', async t => {
  const file = temp(t), got = [], full = zip({ 'conversations.json': json([claude('a', 1, 'hi')]), 'users.json': '[]' }), f = file('data-2026-12-10.zip'), dir = path.dirname(f), until = async is => { for (let i = 0; !is(); i++) { if (i > 300) throw new Error('too slow'); await wait(20); } };
  file('photos.zip', zip({ 'a.jpg': 'x' })); file('old.zip', full); const b = createBring({ dir, steady: 60, found: x => got.push(x) }); t.after(() => b.close());
  await wait(200); assert.equal(got.length, 0); b.watch(true); await until(() => got.length === 1); assert.equal(got[0].name, 'old.zip');
  fs.writeFileSync(f, full.subarray(0, 80)); await wait(90); fs.appendFileSync(f, full.subarray(80)); await until(() => got.length === 2); await wait(300);
  assert.equal(got.length, 2); assert.deepEqual({ ...got[1], at: 0 }, { file: f, name: 'data-2026-12-10.zip', ai: 'claude', at: 0, size: full.length }); assert.ok(got[1].at > 0);
  const p = file('two.zip.crdownload', full); await wait(250); assert.equal(got.length, 2); fs.renameSync(p, file('two.zip')); await until(() => got.length === 3); assert.equal(got[2].name, 'two.zip');
  b.watch(false); file('three.zip', full); await wait(250); assert.equal(got.length, 3); createBring({ dir: path.join(dir, 'none'), found() {} }).watch(true);
});
