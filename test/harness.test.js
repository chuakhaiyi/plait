// What keeps work from being lost: undo, sessions, retries, handoff, checks and teams.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { catchUp } = require('../src/handoff'), custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');

const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
function setup(script, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-h-')), more = {}) {
  const store = createStore(path.join(dir, 't.db')), runs = [], asked = [];
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { const c = { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; return script(r, on, runs.length); }, close() { c.closed = true; } }; return c; } };
  const engine = createEngine({ store, ais, custom, createHub, patience: 60000, ...more, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => { asked.push(a); engine.answer(a.id, { ok: true }); }); } });
  return { dir, store, runs, asked, engine, one: () => store.get('work:' + engine.state().works[0].id), idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
const callHub = async (r, name, a, signal) => { const x = await fetch(r.hub.url, { method: 'POST', signal, headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result; };
const put = (r, on, f, t) => { fs.writeFileSync(path.join(r.cwd, f), t); on.tool({ name: 'Write', path: path.join(r.cwd, f) }); };

test('undo never touches a file that the answer did not write itself', async () => {
  const s = setup((r, on, n) => { on.text('x'); fs.writeFileSync(path.join(r.cwd, 'yours.txt'), 'typed by you ' + n); if (n > 1) on.tool({ name: 'Bash', detail: 'make' }); put(r, on, 'mine.txt', 'v' + n); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'a' }); await s.idle(); const dir = s.engine.folder(id);
  let card = s.one().segs[0].m.find(m => m.r === 'files'); assert.deepEqual(card.files.map(f => f.f), ['mine.txt']);
  await s.engine.send({ id, ai: 'claude', text: 'b' }); await s.idle(); card = s.one().segs[0].m.findLast(m => m.r === 'files');
  assert.deepEqual(card.files.map(f => [f.f, f.sure]), [['mine.txt', true], ['yours.txt', false]]);
  s.engine.undo(id, card.key); assert.equal(fs.readFileSync(path.join(dir, 'mine.txt'), 'utf8'), 'v1'); assert.equal(fs.readFileSync(path.join(dir, 'yours.txt'), 'utf8'), 'typed by you 2');
  await s.engine.send({ id, ai: 'claude', text: 'go on' }); await s.idle(); assert.match(s.runs[2].text, /user took back changes[^)]*mine\.txt/); s.end();
});
test('two conversations in one folder never undo each other', async () => {
  let free; const wait = new Promise(r => { free = r; });
  const s = setup(async (r, on) => { on.text('x'); if (/first/.test(r.text)) { await wait; return ok; } put(r, on, 'b.txt', 'from the second'); return ok; });
  const a = await s.engine.send({ ai: 'claude', text: 'first' }); await s.engine.send({ ai: 'chatgpt', text: 'second' }); await new Promise(r => setTimeout(r, 80)); free(); await s.idle();
  assert.ok(!s.store.get('work:' + a).segs[0].m.some(m => m.r === 'files')); s.end();
});
test('an answer cut off by a closed app is marked, and what it wrote can be taken back', async () => {
  const s = setup((r, on) => { on.text('half'); put(r, on, 'a.txt', 'new'); return new Promise(() => {}); }), id = await s.engine.send({ ai: 'claude', text: 'go' }); await new Promise(r => setTimeout(r, 60)); s.engine.close();
  const t = setup(() => ok, s.dir), w = t.one(), card = w.segs[0].m.at(-1); assert.match(w.error, /closed before/); assert.equal(w.segs[0].m.find(m => m.r === 'ai').cut, true);
  t.engine.undo(id, card.key); assert.ok(!fs.existsSync(path.join(t.engine.folder(id), 'a.txt'))); t.end();
});
test('a passing fault keeps the session, a deleted one is replaced from the record', async () => {
  const errors = { 3: 'Please run /login', 4: 'overloaded', 6: 'No conversation found with session ID: s1' };
  const s = setup((r, on, n) => { if (errors[n]) return { ok: false, error: errors[n] }; on.session('s' + (n > 6 ? 2 : 1)); on.text('answer ' + n); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'remember blue' }); await s.idle(); const go = async () => { await s.engine.send({ id, ai: 'claude', text: 'on' }); await s.idle(); };
  await go(); await go(); assert.equal(s.runs.length, 3); assert.equal(s.one().sessions['claude:light'].id, 's1');
  await go(); assert.equal(s.runs.length, 5); assert.equal(s.runs[4].session, 's1'); assert.equal(s.one().error, undefined);
  await go(); assert.equal(s.runs[6].session, undefined); assert.match(s.runs[6].text, /remember blue/); s.end();
});
test('a handoff keeps the goal, your rules, failures and both ends of a long message', () => {
  const m = [{ r: 'you', t: 'Build a site. Never use red.' }]; for (let i = 0; i < 40; i++) m.push({ r: 'ai', t: `step ${i} ` + 'z'.repeat(900) }, { r: 'you', t: 'rule ' + i });
  m.push({ r: 'tool', name: 'Bash', t: 'npm test', ok: false, out: '3 failing' }, { r: 'ai', t: 'START' + 'y'.repeat(30000) + 'END', cut: true });
  const w = { t: 'Site', files: [], sessions: {}, segs: [{ ai: 'claude', m }] }, c = catchUp(w, 'chatgpt', Infinity, 24000);
  for (const x of [/Never use red/, /npm test\. It failed: 3 failing/, /START/, /END/, /characters left out/, /stopped before it was finished/, /still holds/]) assert.match(c.text, x); assert.ok(c.text.length < 26000);
  const more = { ...w, segs: [{ ai: 'claude', m: [...m, ...Array.from({ length: 30 }, () => ({ r: 'ai', t: 'z'.repeat(900) }))] }] }; assert.match(catchUp(more, 'chatgpt', Infinity, 24000).text, /npm test\. It failed: 3 failing/);
  // The start stays the same from one message to the next, so that the company can reuse it.
  const next = { ...w, segs: [{ ai: 'claude', m: [...m, { r: 'you', t: 'and then' }] }] }, d = catchUp(next, 'chatgpt', Infinity, 24000).text; let same = 0; while (c.text[same] === d[same]) same++; assert.ok(same > c.text.length * .9, String(same));
});
test('messages sent while an AI works wait their turn', async () => {
  let free; const s = setup(async (r, on, n) => { on.session('q'); if (n === 1) await new Promise(x => { free = x; }); on.text('a' + n); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'one' }); await new Promise(r => setTimeout(r, 20)); await s.engine.send({ id, ai: 'claude', text: 'two' }); await s.engine.send({ id, ai: 'claude', text: 'three' });
  assert.equal(s.one().queue.length, 2); await s.engine.edit(id, { queue: [0] }); free(); await new Promise(r => setTimeout(r, 30)); await s.idle();
  assert.deepEqual(s.runs.map(r => r.text), ['one', 'two']); s.end();
});
test('after a change the check runs, and a failure goes back to the AI once', async () => {
  const s = setup((r, on, n) => { on.session('c'); on.text('t' + n); put(r, on, 'n.txt', n === 1 ? 'bad' : 'good'); return ok; });
  s.engine.settings({ spaces: [{ id: 'k', name: 'Code', auto: true, check: `node -e "const t=require('fs').readFileSync('n.txt','utf8');console.log('saw '+t);process.exit(t==='good'?0:1)"` }] });
  await s.engine.send({ ai: 'claude', sp: 'k', text: 'go' }); await s.idle(); assert.equal(s.runs.length, 2); assert.match(s.runs[1].text, /failed after your changes[\s\S]*saw bad/);
  const m = s.one().segs[0].m; assert.deepEqual(m.filter(x => x.r === 'check').map(x => x.ok), [false, true]); assert.equal(m.at(-1).check, 'passed'); s.end();
});
test('without your permission a check asks first, and an unchecked change says so', async () => {
  let out; const s = setup(async (r, on, n) => { on.text('x'); put(r, on, 'a.txt', 'v' + n); if (n === 2) out = await callHub(r, 'run_check', {}); return ok; });
  s.engine.settings({ spaces: [{ id: 'k', name: 'Code', check: 'echo fine' }] }); const id = await s.engine.send({ ai: 'claude', sp: 'k', text: 'go' }); await s.idle(); assert.equal(s.one().segs[0].m.at(-1).check, 'none'); assert.equal(s.asked.length, 0);
  await s.engine.send({ id, ai: 'claude', text: 'go' }); await s.idle(); assert.match(out.content[0].text, /^Passed\.[\s\S]*fine/); assert.equal(s.asked[0].full, 'echo fine'); s.end();
});
test('a team reports every try, refuses too many parts, shortens long reports, and ends when its caller leaves', async () => {
  const got = []; let n = 0; const s = setup(async (r, on) => {
    if (r.consult) { if (/slow/.test(r.text)) return new Promise(() => {}); if (/once/.test(r.text) && !n++) return { ok: false, error: 'broken' }; on.text(/long/.test(r.text) ? 'A' + 'b'.repeat(50000) + 'Z' : 'did it'); return ok; }
    const part = (brief, ai = 'chatgpt') => ({ ai, title: 'P', brief, level: 'standard' });
    got.push(await callHub(r, 'run_agents', { tasks: Array.from({ length: 9 }, () => part('x')) })); got.push(await callHub(r, 'run_agents', { tasks: [part('once')] })); got.push(await callHub(r, 'run_agents', { tasks: [part('long')] }));
    got.push(await callHub(r, 'read_work', { id: got[2].content[0].text.match(/with id (\w+)/)[1], start: 48000 }));
    const stop = new AbortController(), call = callHub(r, 'run_agents', { tasks: [part('slow')] }, stop.signal).catch(() => 'left'); await new Promise(x => setTimeout(x, 150)); stop.abort(); got.push(await call); on.text('x'); return ok;
  });
  await s.engine.refresh(); s.engine.settings({ relay: 'allow' }); await s.engine.send({ ai: 'claude', text: '/swarm x' }); await s.idle(); const t = got.map(g => g.content?.[0].text || g);
  assert.match(t[0], /too many/); assert.match(t[1], /Earlier try by ChatGPT failed: broken[\s\S]*did it/); assert.ok(t[2].length < 13000); assert.match(t[2], /Z/); assert.match(t[3], /Z$/); assert.equal(t[4], 'left'); s.end();
});

/* ---------- AIs you add ---------- */
async function model(script, run) {
  const seen = [], srv = http.createServer((q, a) => { let b = ''; q.on('data', d => { b += d; }).on('end', () => { if (q.url.endsWith('/models')) return a.end('{"data":[{"id":"tiny","context_length":8000}]}'); const j = JSON.parse(b); seen.push(j); const r = script(seen.length, j);
    if (r.status) { a.writeHead(r.status, r.headers || {}); return a.end(JSON.stringify({ error: { message: r.error || 'busy' } })); }
    for (const c of r.calls || []) a.write(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: c.i ?? 0, id: c.id || 'c' + seen.length, function: { name: c.name, arguments: typeof c.args === 'string' ? c.args : JSON.stringify(c.args) } }] } }] })}\n\n`);
    if (r.text) a.write(`data: ${JSON.stringify({ choices: [{ delta: { content: r.text } }] })}\n\n`); if (r.lost) return a.end(); a.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: r.end || 'stop' }] })}\n\ndata: [DONE]\n\n`); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-m-')); let text = '';
  try { const go = (o = {}) => custom.run({ provider: { name: 'Tiny', url: `http://127.0.0.1:${srv.address().port}/v1` }, cwd, text: 'go', ...o }, { text: d => { text += d; }, tool() {}, ask: async () => ({ ok: true }) }).done; await run({ go, cwd, seen, said: () => text }); }
  finally { srv.closeAllConnections(); srv.close(); fs.rmSync(cwd, { recursive: true, force: true }); }
}
const last = j => j.messages.at(-1).content;
test('short server trouble is waited out, and a cut answer is continued or marked', async () => {
  await model(n => n === 1 ? { status: 503 } : n === 2 ? { status: 429, headers: { 'retry-after': '1' } } : n === 3 ? { text: 'first ', end: 'length' } : { text: 'second' }, async m => { const r = await m.go(); assert.ok(r.ok && !r.cut); assert.equal(m.said(), 'first second'); assert.ok(m.seen[2].tools); });
  await model(() => ({ text: 'half', lost: true }), async m => assert.match((await m.go()).cut, /connection was lost/));
});
test('a missing argument or a partly read file never destroys text', async () => {
  const big = 'a'.repeat(70000) + 'tpyo';
  await model((n, j) => [{ calls: [{ name: 'write_file', args: { path: 'big.txt' } }] }, { calls: [{ name: 'read_file', args: { path: 'big.txt' } }] }, { calls: [{ name: 'write_file', args: { path: 'big.txt', content: 'aaa' } }] }, { calls: [{ name: 'edit_file', args: { path: 'big.txt', find: 'tpyo', replace: 'typo' } }] }, { calls: [{ name: 'edit_file', args: '{"path":' }] }][n - 1] || { text: 'done' }, async m => {
    fs.writeFileSync(path.join(m.cwd, 'big.txt'), big); assert.ok((await m.go({ room: 100000 })).ok); assert.match(last(m.seen[1]), /missing: content/); assert.match(last(m.seen[2]), /line cut, 70004 characters/); assert.match(last(m.seen[3]), /only part/); assert.match(last(m.seen[5]), /not valid JSON/);
    assert.equal(fs.readFileSync(path.join(m.cwd, 'big.txt'), 'utf8'), big.replace('tpyo', 'typo'));
  });
});
test('a small model stays inside its room, stops repeating itself, and gets files it cannot open', async () => {
  await model((n, j) => j.tool_choice === 'none' ? { text: 'best I have' } : { calls: [{ name: 'read_file', args: { path: 'f.txt', start: (n % 4) * 7000 } }] }, async m => { fs.writeFileSync(path.join(m.cwd, 'f.txt'), 'q'.repeat(40000)); assert.ok((await m.go({ model: 'tiny' })).ok); assert.equal(m.said(), 'best I have'); assert.ok(Math.max(...m.seen.map(j => JSON.stringify(j.messages).length)) < 8000 * 3.5 * 1.1); });
  await model((n, j) => j.tool_choice === 'none' ? { text: 'x' } : { calls: [{ name: 'list_files', args: {} }] }, async m => { await m.go(); assert.equal(m.seen.length, 6); });
  await model((n, j) => j.tools ? { status: 400, error: 'tools are not supported' } : { text: 'ok' }, async m => { fs.writeFileSync(path.join(m.cwd, 'n.txt'), 'the secret is 42'); await m.go({ files: ['n.txt'] }); assert.match(m.seen.at(-1).messages[1].content, /the secret is 42/); });
});

test('a synced chat put in a space, taken back and put in again is kept once', async () => {
  const sync = { lists: { claude: [{ id: 'c1', title: 'Old chat', at: 5, cwd: '' }], chatgpt: [], gemini: [] }, read: async () => [{ r: 'you', t: 'hi', at: 5 }], use() {}, close() {}, focus() {} };
  const s = setup(async () => ok, undefined, { createSync: () => sync });
  const a = await s.engine.edit('chat:claude:c1', { sp: 'bio' }); assert.equal(s.one().sp, 'bio'); s.engine.remove(a);
  const b = await s.engine.edit('chat:claude:c1', { sp: 'art' }); assert.notEqual(a, b); assert.equal(s.engine.state().works.length, 1); assert.equal(s.one().sp, 'art'); s.end();
});

test('an AI that joins a space is given what the memory knows, can ask it, and gets nothing when it is off', async () => {
  const { createVault } = require('../src/vault'); let found, kept;
  const s = setup(async (r, on, n) => { on.session('s-' + r.ai); on.text('x'); if (n === 2) { found = await callHub(r, 'recall', { query: 'turgor pressure' }); kept = await callHub(r, 'remember', { text: 'The user wants Harvard references.', file: 'plants.md' }); } if (n === 4) found = await callHub(r, 'recall', { query: 'turgor pressure' }); return ok; }, undefined, { createVault });
  const folder = path.join(s.dir, 'bio'); fs.mkdirSync(folder); fs.writeFileSync(path.join(folder, 'plants.md'), '# Water\n\nTurgor pressure holds a leaf upright.\n'); fs.writeFileSync(path.join(folder, '.env'), 'KEY=verysecretvalue\n');
  s.engine.settings({ spaces: [{ id: 'b', name: 'Biology', folder }] }); await s.engine.memory('b', true); for (let i = 0; !(await s.engine.memory('b')).nodes.length; i++) { assert.ok(i < 100); await new Promise(r => setTimeout(r, 50)); }
  const id = await s.engine.send({ sp: 'b', ai: 'claude', text: 'Explain turgor pressure' }); await s.idle(); assert.match(s.runs[0].text, /<space_memory[^]*plants\.md[^]*Explain turgor pressure/); assert.doesNotMatch(s.runs[0].text, /verysecretvalue/);
  await s.engine.send({ id, ai: 'gemini', text: 'And turgor pressure in roots?' }); await s.idle(); assert.match(s.runs[1].text, /<space_memory/, 'another AI gets it without asking');
  assert.match(found.content[0].text, /plants\.md:\d/); assert.ok(!kept.isError); const map = await s.engine.memory('b'), note = map.nodes.find(n => n.kind === 'note'); assert.match(note.label, /Harvard/); assert.equal(s.store.get('notes:b').length, 1);
  await s.engine.dropNote('b', note.ref.note); assert.equal(s.store.get('notes:b').length, 0);
  await s.engine.send({ id, ai: 'gemini', text: 'More about turgor pressure' }); await s.idle(); assert.doesNotMatch(s.runs[2].text, /<space_memory/, 'an AI that knows the space is not told again');
  s.engine.settings({ spaces: [{ id: 'b', name: 'Biology', folder, memory: false }] }); await s.engine.send({ sp: 'b', ai: 'claude', text: 'Explain turgor pressure' }); await s.idle();
  assert.doesNotMatch(s.runs[3].text, /<space_memory/); assert.ok(found.isError); assert.equal(await s.engine.memory('b'), null); s.end();
});
test.after(() => new Promise(r => setTimeout(r, 300))); // see viewer.test.js
test('a command inside a passage you mention is not carried out, and your own command gets the passage', async () => {
  const mention = require('../ui/mention'), s = setup((r, on) => { on.session('s'); on.text('fine'); return ok; });
  const text = mention.join('Explain this', [{ t: 'Use /debate or @chatgpt for that, or ask 3 AIs', by: 'Claude' }]), id = await s.engine.send({ ai: 'claude', text }); await s.idle();
  assert.deepEqual(s.runs.map(r => r.ai), ['claude']); assert.match(s.runs[0].text, /Explain this[\s\S]*Mentioned passage, written by Claude[\s\S]*Use \/debate/); assert.equal(s.one().t, 'Explain this');
  await s.engine.send({ id, ai: 'claude', text: mention.join('@chatgpt is that true?', [{ t: 'The sky is green.' }]) }); await s.idle(); assert.equal(s.runs[1].ai, 'chatgpt'); assert.match(s.runs[1].text, /is that true\?[\s\S]*The sky is green/); s.end();
});
