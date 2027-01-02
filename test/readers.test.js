// Long reading by small models: who reads what, when it does not happen, and that notes are checked.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const R = require('../src/readers'), custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');
const doc = (name, pages) => R.about({ name, unit: 'page', text: Array.from({ length: pages }, (_, i) => `# Page ${i + 1}\n${`word${i} `.repeat(320)}`).join('\n') });
const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' }, MODELS = { claude: [{ id: 'opus', name: 'Opus 5.6' }, { id: 'haiku', name: 'Haiku 5.5' }], gemini: [{ id: 'gemini-4-hydrogen', name: 'Hydrogen' }], chatgpt: [{ id: 'gpt-6-luna', name: 'GPT-6-Luna' }] };
function setup(script, settings = {}, page) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-r-')), store = createStore(path.join(dir, 't.db')), runs = [], asks = [];
  const ais = { info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; return await script(r, on, runs.length) || ok; }, close() {} }; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), ...(page && { web: { page: async () => page, isLocal: async () => false } }), emit(t, d) { if (t === 'asks') d.forEach(a => { asks.push(a); engine.answer(a.id, { ok: true }); }); } }); engine.settings(settings);
  const file = (n, words, x = '') => { const p = path.join(dir, n); fs.writeFileSync(p, `${x}\n${`${n} says things.\n`.repeat(words)}`); return p; };
  return { dir, runs, asks, engine, file, one: () => store.get('work:' + engine.state().works[0].id), idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
const said = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result.content[0].text; };
test.after(() => new Promise(r => setTimeout(r, 300))); // Node on Windows can crash when it is ended while a request is still closing
const threads = w => w.segs.flatMap(s => s.m).filter(m => m.th), names = t => [...t.matchAll(/<text_\w+ name="([^"]+)"/g)].map(m => m[1]);
const reader = (r, on) => on.text(names(r.text).map(n => `## File: ${n}\n- **What it is:** notes on ${n}`).join('\n') + `\nDONE ${/^Mark: (\w+)$/m.exec(r.text)?.[1]}`);

test('all the text together decides who reads: short files share a reader, a long one has its own', () => {
  const plan = L => R.split(L).map(b => b.map(p => p.f.name));
  assert.deepEqual(plan([...Array(10)].map((_, i) => doc(`s${i}`, 5))).map(b => b.length), [5, 5]);
  assert.deepEqual(plan([doc('A', 90), doc('c', 4), doc('B', 60), doc('d', 5), doc('e', 6)]), [['A'], ['B'], ['c', 'd', 'e']]);
  const huge = doc('H', 390), P = R.split([huge]); assert.ok(P.length > 1); assert.equal(R.title(P[0]).startsWith('H, pages 1 to '), true); assert.equal(P.map(b => b[0].t).join(''), huge.text, 'nothing lost between readers');
  const one = R.about({ name: 'x.txt', unit: 'line', text: 'a'.repeat(900000) }); assert.equal(R.pieces(one).map(p => p.t.replace(/\[line \d+\] /g, '')).join(''), one.text, 'a single endless line too');
  assert.ok(R.most('gemini') < R.most('claude')); assert.ok(R.split([huge], R.most('gemini')).every(b => R.weight(b) <= R.most('gemini') * 1.1));
  for (const n of [1, 3, 8, 30]) assert.ok(R.room(n) >= 2500 && R.room(n) <= 9000);
});
test('the message decides whether notes are enough', () => {
  for (const t of ['Summarise these', 'Compare them and say where they disagree', 'What do these papers say about sleep?', 'Ringkaskan fail ini', '总结这些文件']) assert.equal(R.wish(t, ['a.pdf']), 'read', t);
  for (const t of ['Proofread this', 'Translate it into Malay', 'Rewrite chapter 2', 'Read them yourself and summarise', '翻译这个文件', 'Terjemahkan fail ini']) assert.equal(R.wish(t, ['a.pdf']), 'exact', t);
  for (const t of ['What does figure 3 show?', 'Use my handwritten notes too', '解释图表']) assert.equal(R.wish(t, ['a.pdf']), 'sight', t); assert.equal(R.wish('Which of these mentions Napoleon?', ['a.pdf']), 'find'); assert.equal(R.wish('Fix the bug', ['a.js']), 'exact'); assert.equal(R.wish('Explain what this does', ['a.js']), 'read');
  for (const f of ['a.csv', 'a.png', 'a.exe', 'my passwords.txt', 'api-key.txt']) assert.equal(R.fits(f), false, f);
});
test('made-up quotes are found, real ones pass across line ends, words and pages are found without an AI', () => {
  const f = R.about({ name: 'a.pdf', unit: 'page', text: '# Page 1\nSleep helps the brain keep\nnew memo-\nries for a long time.\n# Page 2\n\n# Page 3\nNapoleon slept “very little” they say.' });
  assert.deepEqual(R.wrong('"Sleep helps the brain keep new memories ... for a long time" (p. 1) and "Sleep never helps anyone at all" (p. 2)', [f.text]), ['Sleep never helps anyone at all']);
  assert.match(f.note, /No text on page 2/); assert.match(R.find([f], 'brain keep new'), /page 1/); assert.match(R.find([f], 'napoleon'), /1 place\n- page 3/); assert.match(R.find([f], 'Caesar'), /not in its text/);
  assert.match(R.pagesOf(f, '3'), /^# Page 3\nNapoleon/); assert.match(R.pagesOf(f, '9'), /ends at 3/); assert.throws(() => R.pagesOf(f, 'all'));
});
test('ten short files go to two small readers, and the AI of the chat gets notes', async () => {
  const s = setup((r, on) => { if (r.consult) { reader(r, on); return; } on.text('Answer'); }); await s.engine.refresh(); const F = [...Array(10)].map((_, i) => s.file(`n${i}.txt`, 420));
  await s.engine.send({ ai: 'claude', text: 'Summarise these', files: F }); await s.idle(); const T = threads(s.one()), main = s.runs.at(-1);
  assert.deepEqual(T.map(t => [t.ai, t.kind, t.level, t.reads.length]), [['claude', 'read', 'light', 5], ['claude', 'read', 'light', 5]]); assert.equal(s.asks.length, 0); assert.ok(s.runs[0].model === 'haiku' && s.runs[0].consult === 'ask');
  assert.match(main.text, /<reading_notes>[\s\S]*notes on n9\.txt[\s\S]*<\/reading_notes>/); assert.ok(!/n3\.txt says things/.test(main.text)); assert.ok(T.every(t => t.q === 'Summarise these' && !t.live && !t.wait));
  assert.ok(!/could not confirm/.test(main.text)); assert.ok(T.every(t => !/DONE/.test(t.t)));
  // The same ones again with one more: nobody reads those a second time.
  const before = s.runs.length; await s.engine.send({ id: s.one().id, ai: 'claude', text: 'And with this one?', files: [...F, s.file('n10.txt', 50)] }); await s.idle();
  assert.equal(s.runs.length, before + 1); assert.match(s.runs.at(-1).text, /Noted earlier in this chat[\s\S]*notes on n7\.txt/); assert.match(s.runs.at(-1).text, /yourself: n10\.txt/); s.end();
});
test('Gemini only gets what its program passes on whole', async () => {
  const s = setup((r, on) => { if (r.consult) reader(r, on); else on.text('x'); }, { relay: 'allow' }); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: 'Summarise', files: [1, 2, 3].map(i => s.file(`g${i}.txt`, 16000)) }); await s.idle();
  const G = s.runs.filter(r => r.consult); assert.equal(G.length, 3); assert.ok(G.every(r => r.text.length > 250000 && r.ai !== 'gemini')); s.end();
  const g = setup((r, on) => { if (r.consult) reader(r, on); else on.text('x'); }); await g.engine.refresh(); await g.engine.send({ ai: 'gemini', text: 'Summarise', files: [g.file('g.txt', 16000)] }); await g.idle();
  const P = g.runs.filter(r => r.consult); assert.equal(P.length, 2); assert.ok(P.every(r => r.ai === 'gemini' && r.text.length < 200000)); g.end();
});
test('short together, exact work, a search, or switched off: no reader', async () => {
  const s = setup((r, on) => { on.text('x'); }); await s.engine.refresh(); const small = [1, 2, 3].map(i => s.file(`k${i}.txt`, 100)), long = s.file('long.txt', 6000);
  for (const [text, files] of [['Summarise these', small], ['Proofread this', [long]], ['Does it mention Napoleon?', [long]]]) { await s.engine.send({ ai: 'claude', text, files }); await s.idle(); assert.equal(threads(s.one()).length, 0, text); }
  assert.match(s.runs.at(-1).text, /read_files with find/); s.engine.settings({ readers: false }); await s.engine.send({ ai: 'claude', text: 'Summarise this', files: [long] }); await s.idle(); assert.ok(s.runs.every(r => !r.consult)); assert.ok(!/reading_notes/.test(s.runs.at(-1).text)); s.end();
});
test('other companies read only when AIs may work together, and a failed reader is replaced', async () => {
  const s = setup((r, on) => { if (r.consult && r.ai !== 'claude') return { ok: false, limit: { resets: null }, error: 'limit' }; if (r.consult) reader(r, on); else on.text('x'); }, { relay: 'allow' }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: 'Summarise', files: [s.file('a.txt', 6000), s.file('b.txt', 6000)] }); await s.idle(); const T = threads(s.one());
  assert.ok(s.runs.some(r => r.consult && r.ai !== 'claude'), 'another one was tried'); assert.ok(T.every(t => t.ai === 'claude' && !t.error)); assert.match(s.runs.at(-1).text, /notes on a\.txt[\s\S]*notes on b\.txt/); s.end();
  const x = setup((r, on) => { if (r.consult) return { ok: false, error: 'broken' }; on.text('x'); }); await x.engine.refresh(); await x.engine.send({ ai: 'claude', text: 'Summarise', files: [x.file('a.txt', 6000)] }); await x.idle();
  assert.ok(!x.one().error, 'the answer still comes'); assert.ok(!/reading_notes/.test(x.runs.at(-1).text)); assert.match(x.runs.at(-1).text, /Attached files/); x.end();
});
test('the tool gives notes, words and pages, stays in the folder, and long web pages are read too', async () => {
  const out = {}, text = 'The page says things about whales.\n'.repeat(3000); const s = setup(async (r, on) => {
    if (r.consult) { on.text(`## File: ${names(r.text)[0]}\nNotes with "a quote that nobody ever wrote" here\nDONE`); return; } if (!/go/.test(r.text)) { on.text('x'); return; }
    out.notes = await said(r, 'read_files', { files: ['long.txt'], question: 'What about whales?' }); out.find = await said(r, 'read_files', { files: ['.'], find: 'Moby Dick' }); out.lines = await said(r, 'read_files', { files: ['long.txt'], pages: '1' }); out.away = await said(r, 'read_files', { files: ['../../t.db'], find: 'xx' });
    out.page = await said(r, 'open_page', { url: 'https://example.com/a' }); out.raw = await said(r, 'open_page', { url: 'https://example.com/a', start: 0 }); on.text('done');
  }, {}, { url: 'https://example.com/a', status: 200, title: 'Whales', text, links: [] }); await s.engine.refresh();
  const id = await s.engine.send({ ai: 'claude', text: 'Proofread', files: [s.file('long.txt', 6000, 'Moby Dick')] }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: 'go' }); await s.idle();
  assert.match(out.notes, /Not word for word in the text/); assert.match(out.notes, /could not confirm that this reader got the text to its end/); assert.match(out.find, /1 place\n- line 1/); assert.equal(out.lines, 'Moby Dick'); assert.match(out.away, /outside|no "/i);
  assert.match(out.page, /small models read it/); assert.match(out.raw, /says things about whales/); const T = threads(s.one()); assert.equal(T.length, 2); assert.ok(s.runs.find(r => /What about whales/.test(r.text) && r.consult));
  // Writing to a reader gives it the text again, and it is never handed the user's own messages.
  await s.engine.tell(id, T[0].ref, 'more?'); await s.idle(); assert.match(s.runs.at(-1).text, /The texts you read[\s\S]*Moby Dick/); assert.equal(require('../src/crew').able(s.one()).length, 0); s.end();
});
