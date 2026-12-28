// Pages, and what the viewer may open and how it reads it. The closed room itself needs Electron: see the report of the hostile page in the notes of the change.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const pages = require('../src/pages'), view = require('../src/viewer'), x = require('../src/export');

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'plait-view-test-'))), work = path.join(tmp, 'work'); fs.mkdirSync(path.join(work, 'sub'), { recursive: true });
test.after(async () => { fs.rmSync(tmp, { recursive: true, force: true }); await new Promise(r => setTimeout(r, 300)); }); // Node on Windows crashes when it is made to exit while a finished fetch is still closing
const put = (f, data) => { fs.writeFileSync(path.join(work, f), data); return f; }, open = f => { const { real, st } = view.allowed(work, [], f); return view.read(real, st); };
// A zip with stored or packed parts, as Word and Excel write them.
function zip(parts) {
  const out = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(parts)) {
    const n = Buffer.from(name), raw = Buffer.from(text), b = zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    out.push(h, n, b); dir.push(c, n); at += 30 + n.length + b.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...out, d, e]);
}

test('a page is made, changed in part and as a whole, and keeps every version', () => {
  const all = [], go = (a, by = 'claude') => { const r = pages.change(all, a, by); if (r.m) all.push(r.m); return r; };
  const a = go({ title: 'Essay', text: '# Essay\n\nOne.\r\nTwo.\n\nTwo again.' }).m; assert.equal(a.t, 'One.\nTwo.\n\nTwo again.'); assert.equal(a.r, 'page');
  assert.equal(go({ id: a.id, find: 'One.', replace: 'First: $& $1.' }, 'chatgpt').m.t, 'First: $& $1.\nTwo.\n\nTwo again.', 'the new text is taken as it is');
  assert.throws(() => go({ id: a.id, find: 'Two', replace: 'x' }), /2 times/); assert.throws(() => go({ id: a.id, find: 'gone', replace: 'x' }), /not in the page/);
  assert.throws(() => go({ id: 'nope', text: 'x' }), /Essay/, 'names the pages there are'); assert.throws(() => go({ title: 'Empty', text: '  ' }), /needs text/); assert.throws(() => go({ text: 'x'.repeat(400001) }), /too long/);
  assert.equal(go({ id: a.id, text: all[1].t }).m, undefined, 'the same text is no new version'); assert.match(go({ id: a.id }).say, /version 2[\s\S]*First/);
  go({ id: a.id, text: 'Mine now.' }, 'you'); assert.match(go({ id: a.id }).say, /last changed by the user/); assert.deepEqual(pages.versions(all, a.id).map(m => m.by), ['claude', 'chatgpt', 'you']); assert.equal(pages.newest(all).length, 1);
  const long = pages.change([], { title: 'Long', text: 'a'.repeat(30000) + 'END' }, 'claude').m, part = pages.change([long], { id: long.id }, 'claude').say; assert.match(part, /start 30000/); assert.match(pages.change([long], { id: long.id, start: 30000 }, 'claude').say, /END$/);
});

test('an AI gets the whole page once, and later only what changed', () => {
  const t = Array.from({ length: 60 }, (_, i) => `Line number ${i} of the text.`).join('\n'), a = { r: 'page', id: 'p1', title: 'Plan', t, at: 1, by: 'claude' }, b = { ...a, t: t.replace('number 30', 'NUMBER THIRTY'), at: 2, by: 'you' }, all = [a, { r: 'you', t: 'x' }, b];
  assert.match(pages.line(a, all, 0, 'Claude'), /newer version follows/); assert.ok(pages.line(b, all, 0, 'The user').includes(b.t));
  const less = pages.line(b, all, 2, 'The user'); assert.match(less, /\+ Line NUMBER THIRTY/); assert.ok(less.length < t.length / 2);
});

test('a page becomes a file with a safe name', async () => {
  assert.equal(pages.fileName('..\\..\\a/b: c?.pdf', 'pdf'), 'b c.pdf'); assert.equal(pages.fileName('CON', 'md'), 'CON page.md'); assert.equal(pages.fileName('', 'txt'), 'Page.txt');
  assert.throws(() => pages.real([], { as: 'exe', text: 'x' }), /Choose one/); assert.equal(pages.real([], { as: 'docx', text: '# My plan\n\nx' }).file, 'My plan.docx');
  assert.equal(await pages.save({ title: 'T', t: '## A\n\n**b** [c](https://d.e)\n\n1. x\n2. y\n   - z' }, 'txt'), 'T\n\nA\n\nb c (https://d.e)\n\n1. x\n2. y\n   - z\n');
});
test('a page keeps its headings in Word, web page and Markdown, and nothing in it runs', { skip: x.markdown([{ t: 'x', created: 0, page: 'zq', segs: [] }]).includes('zq') ? false : 'export.js does not know pages yet' }, async () => {
  const p = { title: 'Report', t: '## Part\n\nText <script>alert(1)</script> [bad](javascript:alert(1))' }, html = await pages.save(p, 'html', null), word = view.wordHtml(await pages.save(p, 'docx'));
  assert.equal(await pages.save(p, 'md'), `# Report\n\n${p.t}\n`); assert.match(html, /<h1>Report<\/h1>/); assert.doesNotMatch(html, /<script|href="javascript/i); assert.match(word, /^<h1>Report<\/h1><h2>Part<\/h2>/); assert.doesNotMatch(word, /<script|javascript:alert\(1\)"/);
  assert.equal(await pages.save(p, 'pdf', h => h === html && 'pdf'), 'pdf');
});

test('only files of the work open', t => {
  put('a.txt', 'yes'); fs.writeFileSync(path.join(tmp, 'secret.txt'), 'no'); fs.mkdirSync(path.join(tmp, 'work2')); fs.writeFileSync(path.join(tmp, 'work2', 'b.txt'), 'no');
  assert.equal(open('a.txt').text, 'yes'); assert.equal(open('sub/../a.txt').text, 'yes'); assert.equal(open(path.join(work, 'a.txt')).text, 'yes');
  for (const f of ['../secret.txt', 'sub/../../secret.txt', path.join(tmp, 'secret.txt'), path.join(tmp, 'work2', 'b.txt'), '../work2/b.txt', 'a.txt:stream', '\\\\127.0.0.1\\share\\x.txt', '//127.0.0.1/share/x.txt', '\\\\?\\C:\\Windows\\win.ini', '', '.', 'sub', 'missing.txt', 'a\0.txt', null]) assert.throws(() => open(f), `${f} must be refused`);
  assert.equal(view.allowed(work, [path.join(tmp, 'secret.txt')], path.join(tmp, 'secret.txt')).real, path.join(tmp, 'secret.txt'), 'a file the work lists opens from anywhere'); assert.throws(() => view.allowed(work, ['\\\\127.0.0.1\\share\\x.txt'], '\\\\127.0.0.1\\share\\x.txt'), /Only files/);
  try { fs.symlinkSync(path.join(tmp, 'work2'), path.join(work, 'way-out'), 'junction'); } catch { return t.diagnostic('no links on this computer'); } assert.throws(() => open('way-out/b.txt'));
});

test('each kind is read for what it is, within its limit', () => {
  assert.equal(open(put('t.csv', 'a,b\n1,2')).kind, 'table'); assert.equal(open(put('n.MD', '# x')).kind, 'md'); assert.equal(open(put('Makefile', 'all:')).kind, 'text'); assert.equal(open(put('b.dat', Buffer.from([1, 0, 2]))).kind, 'other'); assert.equal(open(put('u.txt', Buffer.from('\ufeffhé', 'utf16le'))).text, 'hé');
  assert.match(open(put('p.svg', '<svg><script>1</script></svg>')).src, /^data:image\/svg\+xml;base64,/, 'a picture is only ever used as an image'); const big = open(put('big.log', 'x'.repeat(3e6))); assert.equal(big.text.length, 2e6); assert.equal(big.cut, '2 MB');
  assert.equal(open(put('bad.docx', 'PK nothing')).kind, 'other'); assert.equal(open(put('cut.docx', x.docx([{ t: 'x', created: 0, segs: [] }]).subarray(0, 900))).kind, 'other');
  const bomb = open(put('bomb.docx', zip({ 'word/document.xml': 'x'.repeat(101e6) }))); assert.equal(bomb.kind, 'other'); assert.match(bomb.why, /too large/);
});

test('Word files become plain HTML of our own', () => {
  const doc = (body, rels = '') => view.wordHtml(zip({ 'word/document.xml': `<?xml version="1.0"?><!DOCTYPE d [<!ENTITY e SYSTEM "file:///c:/windows/win.ini">]><w:document><w:body>${body}</w:body></w:document>`, 'word/_rels/document.xml.rels': `<Relationships>${rels}</Relationships>` }));
  assert.equal(doc('<w:p><w:r><w:rPr><w:b/><w:i w:val="0"/></w:rPr><w:t>&lt;img src=x onerror=alert(1)&gt; &e;</w:t></w:r></w:p>'), '<p><b>&#60;img src=x onerror=alert(1)&#62; &#38;e;</b></p>');
  const rels = '<Relationship Id="r1" Target="javascript:alert(1)" TargetMode="External"/><Relationship Id="r2" Target="https://a.b/&quot;onclick=&quot;x" TargetMode="External"/><Relationship Id="r3" Target="file://evil/x.png" TargetMode="External"/>';
  assert.equal(doc('<w:p><w:hyperlink r:id="r1"><w:r><w:t>a</w:t></w:r></w:hyperlink><w:hyperlink r:id="r2"><w:r><w:t>b</w:t></w:r></w:hyperlink><w:r><w:drawing><wp:docPr descr="Map"/><a:blip r:embed="r3"/></w:drawing></w:r></w:p>', rels), '<p>a<a href="https://a.b/&#34;onclick=&#34;x">b</a><i>[Map]</i></p>');
});

test('Excel files become rows', () => {
  const [a, b] = view.sheets(zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Marks &amp; more" sheetId="1" r:id="r1"/><sheet name="Two" sheetId="2" r:id="r2"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si><r><t>A</t></r><r><t>nn</t></r></si></sst>', 'xl/styles.xml': '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="10"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>0.1</v></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" s="1"><v>46023</v></c><c r="C3" s="2"><v>0.125</v></c><c r="D3" t="b"><v>1</v></c><c r="E3" t="inlineStr"><is><t>&lt;b&gt;</t></is></c></row></sheetData></worksheet>', 'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>',
  }));
  assert.equal(a.name, 'Marks & more'); assert.deepEqual(a.rows, [['Name', '', '0.1'], [], ['Ann', '2026-01-01', '12.5%', 'TRUE', '<b>']]); assert.deepEqual(b.rows, []);
});

test('a web page is sealed by its rules', () => {
  for (const r of ["default-src 'none'", 'sandbox allow-scripts', "frame-src 'none'", "form-action 'none'", 'connect-src data: blob:']) assert.ok(view.PAGE_RULES.includes(r)); assert.doesNotMatch(view.PAGE_RULES, /allow-same-origin|allow-popups|allow-top|https?:|file:|\*/);
});

const { tools, createHub } = require('../src/hub'), ready = tools([]).some(t => t.name === 'page');
test('an AI writes a page through Plait, the next one gets it, and the user can edit it', { skip: !ready && 'the page tool is not connected yet' }, async () => {
  const { createEngine } = require('../src/engine'), { createStore } = require('../src/store'), dir = path.join(tmp, 'engine'); fs.mkdirSync(dir); const store = createStore(path.join(dir, 't.db')), runs = [], asked = [], ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; let yes = true, step;
  const call = async (hub, args) => { const r = await fetch(hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + hub.token }, body: JSON.stringify({ id: 1, method: 'tools/call', params: { name: 'page', arguments: args } }) }), t = await r.text(), j = JSON.parse(t.startsWith('{') ? t : t.match(/data: (.*)/)[1]).result; return { bad: !!j.isError, t: j.content[0].text }; };
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, async turn(text, on) { runs.push(text); await null; on.session('s' + runs.length); await step(o.hub); on.text('Done.'); return ok; }, close() {} }) };
  const engine = createEngine({ store, ais, custom: require('../src/custom'), createHub, keys: { get() {}, set() {} }, data: dir, web: { pdf: async h => Buffer.from('%PDF ' + h.length) }, emit: (t, d) => { if (t === 'asks') d.forEach(a => { asked.push(a.name); engine.answer(a.id, { ok: yes }); }); }, root: path.join(dir, 'files') });
  const send = async (ai, text, id, fn) => { step = fn; id = await engine.send({ id, ai, text }); for (let i = 0; engine.state().busy.length; i++) { assert.ok(i < 400, 'stuck'); await new Promise(r => setTimeout(r, 10)); } return id; };
  try {
    let made, bad; const id = await send('claude', 'write an essay', undefined, async hub => { made = await call(hub, { title: 'Essay', text: 'One line.\n\nTwo lines.' }); }), all = () => store.get('work:' + id).segs.flatMap(s => s.m), pid = /page id (\w+)/.exec(made.t)[1];
    assert.deepEqual(all().map(m => m.r), ['you', 'page', 'ai']); assert.equal(asked.length, 0, 'a page asks nothing'); assert.ok(engine.find('Two lines').length, 'the search finds it');
    await send('chatgpt', 'improve it', id, async hub => { bad = await call(hub, { id: pid, find: 'Three', replace: 'x' }); await call(hub, { id: pid, find: 'Two lines.', replace: 'Two better lines.' }); }); assert.ok(bad.bad); assert.match(runs.at(-1), /<page>\nOne line\.\n\nTwo lines\.\n<\/page>/);
    assert.ok(engine.pageEdit(id, pid, { t: engine.page(id, pid).t + '\n\nMine.', title: 'Essay' })); assert.equal(engine.pageEdit(id, pid, { t: engine.page(id, pid).t, title: 'Essay' }), null); assert.equal(engine.page(id, pid).by, 'you'); assert.equal(engine.page(id, pid, 1).t, 'One line.\n\nTwo lines.'); assert.ok(engine.pageDiff(id, pid, 2).length);
    const cwd = engine.folder(id); fs.mkdirSync(cwd, { recursive: true }); fs.writeFileSync(path.join(cwd, 'Essay.pdf'), 'mine'); let file, no;
    await send('claude', 'as a pdf please', id, async hub => { file = await call(hub, { id: pid, as: 'pdf' }); yes = false; no = await call(hub, { id: pid, as: 'docx', file: '..\\..\\out.docx' }); }); assert.match(runs.at(-1), /Mine\./, 'the edit of the user reaches the AI');
    assert.match(file.t, /Essay \(2\)\.pdf/); assert.equal(fs.readFileSync(path.join(cwd, 'Essay.pdf'), 'utf8'), 'mine', 'a file of the user is not replaced'); assert.match(fs.readFileSync(path.join(cwd, 'Essay (2).pdf'), 'utf8'), /^%PDF/); assert.ok(no.bad); assert.equal(fs.readdirSync(cwd).some(f => f.endsWith('.docx')), false);
  } finally { engine.close(); }
});
