// Pages that hold more than their text tells: which ones, who looks at them with whatever AIs are connected, and what the user is told when nobody can.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const S = require('../src/sights'), O = require('../src/office'), V = require('../src/vault-read'), old = require('../src/old-pictures'), R = require('../src/readers'), custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');
const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
test.after(() => new Promise(r => setTimeout(r, 300)));

// A PowerPoint file with only what matters here. inked: slides with pen marks.
function deck(file, of, inked, words = 3) {
  const files = {}; for (let n = 1; n <= of; n++) files[`ppt/slides/slide${n}.xml`] = `<p:sld><a:p><a:r><a:t>Topic ${n}</a:t></a:r></a:p><a:p><a:r><a:t>${`typed${n} `.repeat(words)}</a:t></a:r></a:p>${inked.includes(n) ? '<p:contentPart r:id="rId2"/>' : ''}</p:sld>`;
  return pack(file, files);
}
function pack(file, files) {
  const of = Object.keys(files).length, parts = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) { const b = Buffer.from(text), n = Buffer.from(name), h = Buffer.alloc(30), c = Buffer.alloc(46); h.writeUInt32LE(0x04034b50, 0); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26); c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42); parts.push(h, n, b); dir.push(c, n); at += 30 + n.length + b.length; }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(of, 8); e.writeUInt16LE(of, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16); fs.writeFileSync(file, Buffer.concat([...parts, d, e])); return file;
}
// ready: the built-in AIs that are connected. mine: AIs the user added, as { id: { sees } }.
async function setup({ ready = ['claude'], mine = {}, settings = {}, draw, script, page } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-s-')), store = createStore(path.join(dir, 't.db')), runs = [], drew = [];
  if (Object.keys(mine).length) store.set('settings', { custom: Object.keys(mine).map(id => ({ id, name: id, url: 'https://example.com/v1/' + id, hue: 1 })) });
  const names = t => [...t.matchAll(/<text_\w+ name="([^"]+)"/g)].map(m => m[1]), answer = async (r, on) => { runs.push(r); await null; if (script) { const x = await script(r, on); if (x) return x; } on.text(r.consult ? names(r.text).map(n => `## File: ${n}\n- **In the pictures:** notes of ${r.ai}`).join('\n') + `\nDONE ${/^Mark: (\w+)$/m.exec(r.text)?.[1]}` : 'Answer'); return ok; };
  const ais = { info: async a => ({ state: ready.includes(a) ? 'ready' : 'missing', windows: [], commands: [], models: ready.includes(a) ? [{ id: a + '-small', name: a }] : [], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, turn: (text, on, pics) => answer({ ai, ...o, text, pics: pics || [] }, on), close() {} }) };
  const fake = { ...custom, isLocal: () => false, info: async p => ({ state: 'ready', windows: [], commands: [], models: [{ id: 'model-' + p.id, name: p.id, room: 128000, tools: true, ...(mine[p.id].sees && { sees: true }) }], best: 'model-' + p.id, mcp: [], plugins: [] }), run: (o, on) => ({ done: answer({ ai: o.provider.id, ...o, pics: o.pics || [] }, on), stop() {}, steer() {}, unsteer() {} }) };
  const web = { isLocal: async () => false, ...(page && { page }), draw: draw || (async (f, P) => { drew.push(P); return P.map(n => ({ n, w: 10, h: 10, data: Buffer.from('p' + n).toString('base64'), mimeType: 'image/jpeg' })); }) };
  const engine = createEngine({ store, ais, custom: fake, createHub, keys: { get: () => 'k', set() {} }, data: dir, root: path.join(dir, 'files'), web, emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } }); engine.settings(settings); await engine.refresh();
  const one = () => store.get('work:' + engine.state().works[0].id);
  return { dir, runs, drew, engine, one, deck: (of, inked, words) => deck(path.join(dir, `d${of}-${inked.length}.pptx`), of, inked, words), async ask(ai, text, files) { await engine.send({ ai, text, files }); for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } return runs.at(-1); }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
// A Word file: body in the XML of Word, media: names of pictures.
const box = (id, w, h, in_, x) => `<w:r><w:drawing><wp:${x == null ? 'inline' : 'anchor'}>${x == null ? '' : `<wp:positionH><wp:posOffset>${x}</wp:posOffset></wp:positionH><wp:positionV><wp:posOffset>0</wp:posOffset></wp:positionV>`}<wp:extent cx="${w}" cy="${h}"/><wp:docPr id="1" descr="${id}"/><a:graphic><a:graphicData>${in_}</a:graphicData></a:graphic></wp:${x == null ? 'inline' : 'anchor'}></w:drawing></w:r>`;
const photo = (id, w = 3e6, h = 2e6, x) => box('', w, h, `<pic:pic><pic:blipFill><a:blip r:embed="${id}"/></pic:blipFill></pic:pic>`, x), shape = (prst, x, t = '') => box('', 8e5, 8e5, `<wps:wsp><wps:spPr><a:prstGeom prst="${prst}"/></wps:spPr>${t && `<wps:txbx><w:txbxContent><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:txbxContent></wps:txbx>`}</wps:wsp>`, x), P = (t, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${t.startsWith('<') ? t : `<w:r><w:t>${t}</w:t></w:r>`}</w:p>`;
const wordFile = (file, body, extra = {}) => pack(file, { 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>`, 'word/_rels/document.xml.rels': `<Relationships>${upTo(9).map(n => `<Relationship Id="r${n}" Target="media/i${n}.png"/>`).join('')}<Relationship Id="c1" Target="charts/chart1.xml"/></Relationships>`, ...extra });
const CHART = '<c:chartSpace><c:chart><c:plotArea><c:barChart><c:ser><c:cat><c:strCache><c:pt idx="0"><c:v>A</c:v></c:pt></c:strCache></c:cat><c:val><c:numCache><c:pt idx="0"><c:v>66</c:v></c:pt></c:numCache></c:val></c:ser></c:barChart></c:plotArea></c:chart></c:chartSpace>';
const SMART = draw => `<dgm:dataModel><dgm:ptLst><dgm:pt modelId="0" type="doc"><dgm:prSet loTypeId="urn:microsoft.com/office/officeart/2005/8/layout/cycle2"/></dgm:pt>${['Glucose', 'Pyruvate', 'ATP'].map((t, i) => `<dgm:pt modelId="${i + 1}"><dgm:t><a:p><a:r><a:t>${t}</a:t></a:r></a:p></dgm:t></dgm:pt>`).join('')}</dgm:ptLst><dgm:cxnLst><dgm:cxn srcId="0" destId="2" srcOrd="1"/><dgm:cxn srcId="0" destId="1" srcOrd="0"/><dgm:cxn srcId="1" destId="3" srcOrd="0"/><dgm:cxn type="presOf" srcId="2" destId="3"/></dgm:cxnLst><a:ext><dsp:dataModelExt relId="${draw}"/></a:ext></dgm:dataModel>`;
const upTo = n => Array.from({ length: n }, (_, i) => i + 1);

test('a page counts when its text leaves something out, and the design of the slides does not', () => {
  const logo = { key: 'logo', part: .05, same: true }, page = (n, x = {}) => ({ n, text: 300, pics: [logo], strokes: [{ key: 'line', n: 9 }], marks: 0, ...x });
  assert.deepEqual(S.pick(upTo(10).map(n => page(n, { 2: { pics: [logo, { key: 'photo', part: .2 }] }, 4: { strokes: [{ key: 'sketch', n: 6 }] }, 6: { marks: 1 }, 8: { text: 0, pics: [{ key: 'scan8', part: 1 }] } }[n]))), [2, 4, 6, 8]);
  assert.deepEqual(S.pick(upTo(6).map(n => ({ n, text: 0, pics: [{ key: 'full', part: 1, same: false }], strokes: [], marks: 0 }))), upTo(6), 'a scan of every page is never design');
  assert.deepEqual(S.pick(upTo(6).map(n => ({ n, text: 0, pics: [], strokes: [], marks: 0 }))), [], 'empty pages are left alone');
});
test('a table counts, because its text loses which row and column it stood in', () => {
  const OPS = { constructPath: 1, stroke: 2 }, line = (x, y, u, v) => [0, x, y, 1, u, v], see = P => S.pick([{ n: 1, text: 200, marks: 0, ...S.painted({ fnArray: P.map(() => 1), argsArray: P.map(([d, box]) => [2, [d], box]) }, OPS, [0, 0, 600, 800]) }]);
  const row = y => [line(50, y, 400, y), [50, y, 400, y]], col = x => [line(x, 100, x, 500), [x, 100, x, 500]];
  assert.deepEqual(see([row(100), row(300), row(500), [[...line(50, 100, 50, 500), ...line(200, 100, 200, 500)], [50, 100, 200, 500]], col(400)]), [1], 'also when one path holds several lines');
  assert.deepEqual(see([row(100), row(300), row(500), row(600)]), [], 'lines under headings are no table'); assert.deepEqual(see([row(100), row(500), col(50), col(400)]), [], 'nor is a frame');
});
test('slides: pen marks, arrows, diagrams and own pictures count, a logo on every slide does not, charts and tables become text', () => {
  const f = path.join(os.tmpdir(), `plait-${process.pid}.pptx`), rels = L => `<Relationships>${L.map(([id, type, to]) => `<Relationship Id="${id}" Type="x/${type}" Target="${to}"/>`).join('')}</Relationships>`, cell = t => `<a:tc><a:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></a:txBody></a:tc>`;
  const X = { 1: '<a:p><a:r><a:t>Start</a:t></a:r></a:p>', 2: '<p14:contentPart/>', 3: '<c:chart r:id="c1"/>', 4: '<p:cxnSp/>', 5: '', 6: `<a:tbl><a:tr>${cell('Type')}${cell('Vmax')}</a:tr></a:tbl>`, 7: '<dgm:relIds r:dm="d1" r:lo="d9"/>', 8: '<dgm:relIds r:dm="d2"/>' }, files = {};
  for (const n of upTo(8)) { files[`ppt/slides/slide${n}.xml`] = `<p:sld>${X[n]}</p:sld>`; files[`ppt/slides/_rels/slide${n}.xml.rels`] = rels([['r1', 'image', '../media/logo.png'], ...(n === 5 ? [['r2', 'image', '../media/own.png']] : []), ['c1', 'chart', '../charts/chart1.xml'], ['d1', 'diagramData', '../diagrams/data1.xml'], ['d2', 'diagramData', '../diagrams/data2.xml'], ['dr', 'diagramDrawing', '../diagrams/drawing1.xml']]); }
  Object.assign(files, { 'ppt/presentation.xml': `<p:presentation><p:sldIdLst>${[2, 1, 3, 4, 5, 6, 7, 8].map(n => `<p:sldId id="${n}" r:id="s${n}"/>`).join('')}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>`, 'ppt/_rels/presentation.xml.rels': rels(upTo(8).map(n => ['s' + n, 'slide', `slides/slide${n}.xml`])), 'ppt/charts/chart1.xml': CHART, 'ppt/diagrams/data1.xml': SMART('dr'), 'ppt/diagrams/data2.xml': SMART('none').replace('<dsp:dataModelExt relId="none"/>', '<dsp:dataModelExt relId="gone"/>'), 'ppt/diagrams/drawing1.xml': '<dsp:drawing><dsp:spTree><dsp:sp><dsp:spPr/></dsp:sp></dsp:spTree></dsp:drawing>' });
  const x = O.slides(fs.readFileSync(pack(f, files))); assert.deepEqual([x.of, x.size], [8, [9144000, 6858000]]); assert.deepEqual(x.pages, [1, 4, 5, 7, 8]); assert.match(x.text, /^# Slide 1\n\n# Slide 2: Start/, 'the order is the one of the presentation');
  assert.match(x.text, /\(Chart, barChart\. Values: A = 66\)/); assert.match(x.text, /\| Type \| Vmax \|/); assert.match(x.text, /\(Diagram, cycle2: Glucose \[ATP\]; Pyruvate\)/);
  const d = O.scenes(f, fs.readFileSync(f))(7).parts; assert.match(d.d1.xml, /spTree/); assert.equal(O.scenes(f, fs.readFileSync(f))(3).parts.c1.text, '(Chart, barChart. Values: A = 66)'); fs.rmSync(f);
});
test('speaker notes are read with their slide, without the page number, and need no picture', () => {
  const f = pack(path.join(os.tmpdir(), `plait-n${process.pid}.pptx`), { 'ppt/slides/slide1.xml': '<p:sld><a:p><a:r><a:t>Enzymes</a:t></a:r></a:p></p:sld>', 'ppt/slides/_rels/slide1.xml.rels': '<Relationships><Relationship Id="n" Type="x/notesSlide" Target="../notesSlides/notesSlide4.xml"/></Relationships>', 'ppt/slides/slide2.xml': '<p:sld><a:p><a:r><a:t>Next</a:t></a:r></a:p></p:sld>',
    'ppt/notesSlides/notesSlide4.xml': '<p:notes><p:sp><p:nvPr><p:ph type="sldNum"/></p:nvPr><p:txBody><a:p><a:fld><a:t>1</a:t></a:fld></a:p></p:txBody></p:sp><p:sp><p:nvPr><p:ph type="body" idx="1"/></p:nvPr><p:txBody><a:p><a:r><a:t>Ask about </a:t></a:r><a:r><a:t>lutase</a:t></a:r></a:p><a:p><a:r><a:t>Exam!</a:t></a:r></a:p></p:txBody></p:sp></p:notes>' }), x = O.slides(fs.readFileSync(f)); fs.rmSync(f);
  assert.equal(x.text, '# Slide 1: Enzymes\n(Speaker notes: Ask about lutase / Exam!)\n# Slide 2: Next\n'); assert.deepEqual(x.pages, []);
});
test('SmartArt in a Word file is drawn and told in words, and without its drawing only told', () => {
  const f = path.join(os.tmpdir(), `plait-s${process.pid}.docx`), make = extra => O.word(fs.readFileSync(wordFile(f, P('Before') + P(box('', 3e6, 2e6, '<dgm:relIds r:dm="d1"/>')), { 'word/_rels/document.xml.rels': '<Relationships><Relationship Id="d1" Type="x/diagramData" Target="diagrams/data1.xml"/><Relationship Id="dr" Type="x/diagramDrawing" Target="diagrams/drawing1.xml"/></Relationships>', 'word/diagrams/data1.xml': SMART('dr'), ...extra })));
  const x = make({ 'word/diagrams/drawing1.xml': '<dsp:drawing><dsp:spTree><dsp:sp><dsp:spPr/></dsp:sp></dsp:spTree></dsp:drawing>' }); assert.equal(x.text, 'Before\n(Diagram, cycle2: Glucose [ATP]; Pyruvate)\n# Picture 1'); assert.match(O.scenes(f, fs.readFileSync(f))(1).items[0].xml, /^<spTree>/);
  const y = make({}); assert.deepEqual([y.text, y.of], ['Before\n(Diagram, cycle2: Glucose [ATP]; Pyruvate)', 0]); fs.rmSync(f);
});
test('the memory finds the words of charts and diagrams, without the numbers of pictures', async () => {
  const f = wordFile(path.join(os.tmpdir(), `plait-m${process.pid}.docx`), P(photo('r1')) + P(box('', 3e6, 2e6, '<c:chart r:id="c1"/>')), { 'word/charts/chart1.xml': CHART }), r = await V.read(f, fs.statSync(f)); fs.rmSync(f);
  assert.deepEqual([r.text, r.unit], ['(Chart, barChart. Values: A = 66)', 'paragraph']); assert.ok(!V.stale('a.docx', r.hash)); assert.ok(V.stale('a.docx', 'abcd1234'), 'read in the old way, so once more'); assert.ok(!V.stale('a.md', 'abcd1234'));
});
test('pictures of older types are drawn by Windows, and a broken one stops nothing', { skip: process.platform !== 'win32' }, async () => {
  const wmf = Buffer.alloc(22 + 18 + 14 + 6); wmf.writeUInt32LE(0x9ac6cdd7, 0); wmf.writeInt16LE(1000, 10); wmf.writeInt16LE(500, 12); wmf.writeUInt16LE(1000, 14); let sum = 0; for (let i = 0; i < 20; i += 2) sum ^= wmf.readUInt16LE(i); wmf.writeUInt16LE(sum, 20);
  [1, 9, 0x300, 19, 0, 0, 7, 0, 0].forEach((v, i) => wmf.writeUInt16LE(v, 22 + i * 2)); [7, 0, 0x041b, 400, 900, 100, 100].forEach((v, i) => wmf.writeUInt16LE(v, 40 + i * 2)); [3, 0, 0].forEach((v, i) => wmf.writeUInt16LE(v, 54 + i * 2));
  const f = pack(path.join(os.tmpdir(), `plait-w${process.pid}.docx`), { 'word/media/a.wmf': wmf, 'word/media/b.emf': 'broken', 'word/media/c.wmz': require('node:zlib').gzipSync(wmf) }), buf = fs.readFileSync(f); fs.rmSync(f);
  const got = await old.convert(buf); assert.deepEqual([...got.keys()], ['word/media/a.wmf', 'word/media/c.wmz']); assert.ok([...got.values()].every(b => b.subarray(1, 4).toString() === 'PNG'));
  const scene = { parts: { a: { old: 'word/media/a.wmf' }, b: { old: 'word/media/b.emf' } } }; await old.fill(buf, [scene]); assert.match(scene.parts.a.src, /^data:image\/png/); assert.deepEqual(scene.parts.b, {});
});
test('an AI that goes on after a failure gets the pages of the message that got no answer', async () => {
  let n = 0; const s = await setup({ ready: ['claude', 'chatgpt'], script: async r => r.ai === 'claude' && !n++ ? { ok: false, error: 'broke' } : null }); await s.ask('claude', 'Make study notes', [s.deck(7, [2, 5])]); const id = s.one().id;
  const go = async (ai, text) => { await s.engine.send({ id, ai, text }); while (s.engine.state().busy.length) await new Promise(r => setTimeout(r, 10)); return s.runs.at(-1); };
  const r = await go('chatgpt', 'Continue this work.'); assert.equal(r.ai, 'chatgpt'); assert.deepEqual(r.pics.map(p => p.n), [2, 5]); assert.match(r.text, /got no answer yet/);
  const q = await go('claude', 'Thanks'); assert.equal(q.pics.length, 0, 'once it is answered, it is done'); s.end();
});
test('compare: every AI gets the attached pages, and one that cannot see is told so', async () => {
  const s = await setup({ ready: ['claude'], mine: { blind: {} }, settings: { relay: 'allow' } }); await s.ask('claude', '/compare @claude @blind What is on slide 2?', [s.deck(7, [2])]); const C = s.runs.filter(r => r.consult);
  assert.deepEqual(C.map(r => [r.ai, r.pics.length]).sort(), [['blind', 0], ['claude', 1]]); assert.ok(C.every(r => /typed5/.test(r.text))); assert.match(C.find(r => r.ai === 'blind').text, /You cannot see pictures either/); assert.ok(s.one().segs.flatMap(x => x.m).filter(m => m.r === 'aside').every(m => m.q === 'What is on slide 2?'), 'the chat keeps the question, not the files'); s.end();
});
test('readers off: pages can still be asked for, as text and as pictures', async () => {
  const out = []; let file; const s = await setup({ settings: { readers: false }, script: async r => { const call = async (method, params) => JSON.parse(/\{.*\}/.exec(await (await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).text())[0]).result; const L = (await call('tools/list', {})).tools; out.push(L.find(t => t.name === 'read_files'), (await call('tools/call', { name: 'read_files', arguments: { files: [file], pages: '2' } })).content); } });
  file = path.basename(s.deck(40, upTo(35))); await s.ask('claude', 'Make study notes', [path.join(s.dir, file)]); assert.ok(!out[0].inputSchema.properties.question); assert.ok(!/cheap readers/.test(out[0].description)); assert.deepEqual(out[1].map(c => c.type), ['text', 'image']); s.end();
});
test('a PDF behind a link is read like an own one: pages with drawings come as pictures, and nothing stays on the disk', async () => {
  const draw = '10 10 m 90 200 l 180 40 l 260 300 l 300 20 l 380 280 l 400 30 l S', c = `BT /F1 12 Tf 50 700 Td (Typed words on this page) Tj ET ${draw}`, pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj\n4 0 obj<</Length ${c.length}>>stream\n${c}\nendstream endobj\ntrailer<</Root 1 0 R>>`);
  let got, at; const s = await setup({ page: async () => ({ url: 'https://example.com/a.pdf', status: 200, title: 'a.pdf', text: '', links: [], pdf }), draw: async (f, P) => { at = f; assert.ok(fs.existsSync(f)); return P.map(n => ({ n, data: 'eA==', mimeType: 'image/jpeg' })); }, script: async r => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_page', arguments: { url: 'https://example.com/a.pdf' } } }) }); got = JSON.parse(/\{.*\}/.exec(await x.text())[0]).result.content; } });
  await s.ask('claude', 'Read https://example.com/a.pdf'); assert.deepEqual(got.map(c => c.type), ['text', 'image']); assert.match(got[0].text, /^a\.pdf[\s\S]*Typed words on this page/); assert.ok(!fs.existsSync(at)); s.end();
});
test('a file is read once, until it changes', async () => {
  const s = await setup(), f = s.deck(7, [2]), a = await R.open(f, undefined, true), b = await R.open(f, 'other name', true); assert.equal(a.sights, b.sights); assert.equal(b.name, 'other name'); await new Promise(r => setTimeout(r, 20)); deck(f, 7, [3, 4]); assert.deepEqual((await R.open(f, undefined, true)).sights, [3, 4]); s.end();
});
test('no reader gets more pictures than it can look at with care, and no page is lost', async () => {
  const s = await setup(), f = await R.open(s.deck(62, upTo(62).filter(n => n % 2)), undefined, true); assert.equal(f.sights.length, 31); assert.equal(f.unit, 'slide');
  const P = R.split([f]).flat(); assert.ok(P.length >= 4 && P.every(p => p.pics.length <= S.EACH)); assert.deepEqual(P.flatMap(p => p.pics), f.sights); assert.equal(P.map(p => p.t).join(''), f.text); s.end();
});
test('a few such pages go to the AI of the chat, typed text and picture together', async () => {
  const s = await setup(), r = await s.ask('claude', 'Make study notes', [s.deck(7, [2, 5])]);
  assert.equal(s.runs.length, 1, 'nobody else is asked'); assert.deepEqual(s.drew, [[2, 5]]); assert.deepEqual(r.pics.map(p => p.n), [2, 5]); assert.match(r.text, /typed5/); assert.match(r.text, /do not open it again/); s.end();
});
test('typed slides only: nothing is drawn and nothing is said', async () => {
  const s = await setup(), r = await s.ask('claude', 'Make study notes', [s.deck(7, [])]); assert.equal(s.drew.length, 0); assert.equal(r.pics.length, 0); assert.ok(!/Plait: /.test(r.text)); s.end();
});
test('many such pages: readers look at them, also with a single AI connected', async () => {
  const s = await setup(), r = await s.ask('claude', 'Make study notes', [s.deck(40, upTo(35))]), C = s.runs.filter(x => x.consult);
  assert.ok(C.length >= 4 && C.every(x => x.ai === 'claude' && x.pics.length <= S.EACH)); assert.deepEqual(C.flatMap(x => x.pics.map(p => p.n)).sort((a, b) => a - b), upTo(35)); assert.equal(r.pics.length, 0); assert.match(r.text, /Read from pictures: d40-35\.pptx, slide/); s.end();
});
test('an AI with a key whose model sees is shown the pages like any other', async () => {
  const s = await setup({ ready: [], mine: { eyeful: { sees: true } } }), r = await s.ask('eyeful', 'Make study notes', [s.deck(7, [3])]); assert.equal(r.ai, 'eyeful'); assert.equal(s.runs.length, 1); assert.deepEqual(r.pics.map(p => p.n), [3]); s.end();
});
test('a model that cannot see gets help from any connected one that can, whatever it is', async () => {
  const s = await setup({ ready: [], mine: { blind: {}, eyeful: { sees: true } }, settings: { relay: 'allow' } }), r = await s.ask('blind', 'Make study notes', [s.deck(7, [3])]), C = s.runs.filter(x => x.consult);
  assert.deepEqual(C.map(x => [x.ai, x.pics.map(p => p.n)]), [['eyeful', [3]]]); assert.equal(r.ai, 'blind'); assert.equal(r.pics.length, 0); assert.match(r.text, /notes of eyeful/); s.end();
});
test('nobody who sees, or AIs may not work together: the user is told, and no page goes elsewhere', async () => {
  for (const o of [{ mine: { blind: {} }, settings: { relay: 'allow' } }, { mine: { blind: {}, eyeful: { sees: true } }, settings: { relay: 'off' } }]) {
    const s = await setup({ ready: [], ...o }), r = await s.ask('blind', 'Make study notes', [s.deck(7, [3])]); assert.ok(s.runs.every(x => x.ai === 'blind' && !x.pics.length)); assert.match(r.text, /slide 3[\s\S]*(left out|cannot see)/); s.end();
  }
});
test('after readers have looked, only so many pages are opened again in one answer', async () => {
  const out = [], call = async (r, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'read_files', arguments: a } }) }); const c = JSON.parse((await x.text()).match(/data: (.*)/)[1]).result.content; out.push({ n: c.filter(y => y.type === 'image').length, t: c[0].text }); };
  let file = ''; const s = await setup({ script: async r => { if (!r.consult) for (const pages of /^Again/m.test(r.text) ? ['1-9'] : ['1-30', '1-6', '7-12', '7-10', '11']) await call(r, { files: [file], pages }); } });
  file = path.basename(s.deck(40, upTo(35))); const main = await s.ask('claude', 'Make study notes', [path.join(s.dir, file)]);
  assert.match(main.text, /open up to 10 of those pages again/); assert.deepEqual(out.map(x => x.n), [0, 6, 0, 4, 0]); assert.match(out[0].t, /typed30[\s\S]*still open 10 pages/); assert.match(out[2].t, /still open 4 pages/); assert.match(out[4].t, /typed11[\s\S]*as many as one answer allows/); s.end();
});
test('ten picture pages still come with their typed text', async () => {
  const s = await setup(), r = await s.ask('claude', 'Make study notes', [s.deck(12, upTo(10))]); assert.equal(r.pics.length, 10); assert.match(r.text, /typed12/); s.end();
});
test('Word: pictures are numbered where they stand, and charts and tables become text', () => {
  const f = path.join(os.tmpdir(), `plait-${process.pid}.docx`), cell = t => `<w:tc>${P(t)}</w:tc>`, pen = `<w:r><mc:AlternateContent><mc:Choice><w:drawing><wp:anchor><a:graphic><a:graphicData><w14:contentPart/></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice><mc:Fallback>${photo('r5', 2e5, 1e5, 9)}</mc:Fallback></mc:AlternateContent></w:r>`;
  wordFile(f, [P('Enzymes', 'Heading1'), P('Picture 7 is a heading', 'Heading1'), P(photo('r1')), P('Figure 1'), P(photo('r2', 3e5, 3e5)), ...upTo(4).map(() => P(photo('r3'))), P(shape('ellipse', 0, 'P') + shape('straightConnector1', 9e5) + shape('ellipse', 2e6, 'R')), P(shape('rect', 0, 'only words')), P(pen), P(box('', 3e6, 2e6, '<c:chart r:id="c1"/>')),
    `<w:tbl><w:tr>${cell('Type')}${cell('Where')}${cell('Vmax')}</w:tr><w:sdt><w:sdtContent><w:tr>${cell('Other')}${cell('')}${cell('lower')}</w:tr></w:sdtContent></w:sdt></w:tbl>`].join(''),
  { 'word/charts/chart1.xml': CHART });
  const x = O.word(fs.readFileSync(f)); fs.rmSync(f); assert.deepEqual(x.text.split('\n'), ['# Enzymes', '## Picture 7 is a heading', '# Picture 1', 'Figure 1', 'P', 'R', '# Picture 2', 'only words', '# Picture 3', '(Chart, barChart. Values: A = 66)', '| Type | Where | Vmax |', '| Other |  | lower |']);
  assert.deepEqual(x.items.map(i => i.length), [1, 3, 1], 'shapes that belong together are one picture, icons and a repeated logo are none, pen marks always count');
});
test('Word pictures reach the AI with the text, and are numbered where they stand', async () => {
  const s = await setup(), f = wordFile(path.join(s.dir, 'notes.docx'), P('Before it') + P(photo('r1')) + P('After it') + P(photo('r2'))), r = await s.ask('claude', 'Make study notes', [f]);
  assert.deepEqual(r.pics.map(p => p.n), [1, 2]); assert.match(r.text, /Before it\n# Picture 1\nAfter it\n# Picture 2/); assert.match(r.text, /notes\.docx, picture 2/);
  const o = await R.open(f, undefined, true); assert.equal(R.pagesOf(o, '1'), 'Before it\n# Picture 1\nAfter it'); assert.match(R.find([o], 'After it'), /after picture 1/);
  const plain = await R.open(wordFile(path.join(s.dir, 'p.docx'), P('Just words')), undefined, true); assert.deepEqual([plain.unit, plain.sights, plain.pages], ['paragraph', [], 0]); s.end();
});
test('readers off or exact work: still shown, and pages that could not be drawn are named', async () => {
  const s = await setup({ settings: { readers: false } }), r = await s.ask('claude', 'Make study notes', [s.deck(40, upTo(15))]); assert.equal(s.runs.length, 1); assert.equal(r.pics.length, 15); s.end();
  const e = await setup(), x = await e.ask('claude', 'Transcribe my handwriting', [e.deck(20, upTo(12))]); assert.equal(e.runs.length, 1); assert.equal(x.pics.length, 12); e.end();
  const b = await setup({ draw: async () => { throw new Error('no window'); } }), y = await b.ask('claude', 'Make study notes', [b.deck(7, [2])]); assert.match(y.text, /could not be drawn: d7-1\.pptx, slide 2\. Tell the user/); b.end();
});
test('what a reader saw in a picture is not taken for a made-up quote', () => {
  assert.deepEqual(R.wrong('- **In the pictures:** p. 2: "EXAM! the constant of lutase is 4.7"\n- **Exact quotes:** "this was never in the typed text"', ['nothing']), ['this was never in the typed text']);
});

/* ---------- threads ---------- */
const rpc = async (hub, method, params) => { const x = await fetch(hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), t = await x.text(); return JSON.parse(t.includes('data: ') ? t.match(/data: (.*)/)[1] : t).result; }, use = (hub, name, a) => rpc(hub, 'tools/call', { name, arguments: a });
test('a thread of any AI opens PDF, Word and PowerPoint files itself, and starts no readers for it', async () => {
  const seen = {}; const s = await setup({ ready: ['claude', 'chatgpt'], settings: { relay: 'allow' }, async script(r, on) {
    if (r.consult) { const files = ['slides.pptx']; seen.names = (await rpc(r.hub, 'tools/list', {})).tools.map(t => t.name); seen.system = r.system;
      seen.pages = await use(r.hub, 'read_files', { files, pages: '2-3' }); seen.find = await use(r.hub, 'read_files', { files, find: 'typed4' }); seen.long = await use(r.hub, 'read_files', { files: ['long.pptx'] }); seen.out = await use(r.hub, 'read_files', { files: ['../t.db'] }); on.text('Report\nDONE'); return ok; }
    on.session('s'); if (/go/.test(r.text) && !seen.names) { const { folder } = seen; deck(path.join(folder, 'slides.pptx'), 5, [3]); deck(path.join(folder, 'long.pptx'), 40, [], 900); await use(r.hub, 'run_agents', { tasks: [{ title: 'Exercises', brief: 'Read the slides', kind: 'find', ai: 'chatgpt' }] }); } on.text('Lead'); return ok; } });
  seen.folder = path.join(s.dir, 'files', 'course'); fs.mkdirSync(seen.folder, { recursive: true }); s.engine.settings({ spaces: [{ id: 'k', name: 'Course', folder: seen.folder }] });
  await s.engine.send({ ai: 'claude', sp: 'k', text: 'go' }); for (let i = 0; s.engine.state().busy.length || i < 20; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); }
  assert.deepEqual(seen.names, ['read_files']); assert.match(seen.system, /read_files tool of Plait/);
  assert.match(seen.pages.content[0].text, /typed2[\s\S]*typed3/); assert.equal(seen.pages.content.filter(x => x.type === 'image').length, 2); assert.match(seen.find.content[0].text, /slide 4/i);
  assert.ok(seen.long.isError); assert.match(seen.long.content[0].text, /with pages/); assert.ok(seen.out.isError); assert.match(seen.out.content[0].text, /outside/);
  assert.ok(!s.one().segs.flatMap(x => x.m).some(m => m.kind === 'read' || /read_files/.test(m.name || ''))); s.end();
});
test('a thread that cannot see pictures is told so, and a reader gets no tools', async () => {
  const seen = []; const s = await setup({ ready: ['claude'], mine: { blind: {} }, settings: { relay: 'allow' }, async script(r, on) {
    if (r.consult) { if (r.ai === 'blind') { seen.push(r.tools.map(t => t.function.name)); seen.push(await r.tool('read_files', { files: ['slides.pptx'], pages: '3' })); } on.text('Report\nDONE'); return ok; }
    on.session('s'); if (/go/.test(r.text) && !seen.length) { deck(path.join(folder, 'slides.pptx'), 5, [3]); await use(r.hub, 'run_agents', { tasks: [{ title: 'Exercises', brief: 'Read the slides', kind: 'find', ai: 'blind' }] }); } on.text('Lead'); return ok; } });
  const folder = path.join(s.dir, 'files', 'course'); fs.mkdirSync(folder, { recursive: true }); s.engine.settings({ spaces: [{ id: 'k', name: 'Course', folder }] });
  await s.engine.send({ ai: 'claude', sp: 'k', text: 'go' }); for (let i = 0; s.engine.state().busy.length || i < 20; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); }
  assert.ok(seen[0].includes('read_files')); assert.match(String(seen[1]), /slide 3[\s\S]*cannot see/i); s.end();
  const b = await setup(); await b.ask('claude', 'Make study notes', [b.deck(30, upTo(25))]); assert.ok(b.runs.filter(r => r.consult).length); assert.ok(b.runs.filter(r => r.consult).every(r => !r.hub)); b.end();
});
