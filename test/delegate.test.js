// Plait Delegation: everything that hands work on follows the same rules, and learns from what really happened.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const route = require('../src/route'), readers = require('../src/readers'), custom = require('../src/custom'), { createDelegation, TRIES } = require('../src/delegate'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');
const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' }, broken = { ok: false, error: 'broken' }, M = a => [{ id: a + '-opus', name: 'Opus' }, { id: a + '-sonnet', name: 'Sonnet' }, { id: a + '-haiku', name: 'Haiku' }];
function setup(script, settings = {}, left = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-d-')), store = createStore(path.join(dir, 't.db')), runs = [];
  const ais = { info: async a => ({ state: 'ready', windows: a in left ? [{ id: 'w', left: left[a] }] : [], commands: [], models: M(a), mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; return await script(r, on, runs.length) || ok; }, close() {} }; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } }); engine.settings({ relay: 'allow', ...settings });
  const until = async (f, what) => { for (let i = 0; !f(); i++) { if (i > 1500) throw new Error('stuck: ' + what); await new Promise(r => setTimeout(r, 10)); } };
  return { store, runs, engine, until, rows: () => store.get('routes', []), learned: L => store.set('routes', L), file(n, words) { const p = path.join(dir, n); fs.writeFileSync(p, `${n} says things.\n`.repeat(words)); return p; }, one: () => store.get('work:' + engine.state().works[0].id), idle: () => until(() => !engine.state().busy.length, 'busy'), end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
const callHub = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result; };
const threads = w => w.segs.flatMap(s => s.m).filter(m => m.th), bad = (k, a, l = 'standard', m = '') => ({ k, a, l, m, ok: false, why: 'model' }), good = (k, a, l = 'standard') => ({ k, a, l, m: '', ok: true });
const names = t => [...t.matchAll(/<text_\w+ name="([^"]+)"/g)].map(m => m[1]), mark = t => /^Mark: (\w+)$/m.exec(t)?.[1];
test.after(() => new Promise(r => setTimeout(r, 300)));

test('nothing in the engine chooses past Plait Delegation', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'engine.js'), 'utf8'); assert.doesNotMatch(src, /route\.(pick|levelFor|verdict|guess)\(|'routes'/);
});
test('after a failure: another AI first, then the same one once, stronger only when its model was the problem', () => {
  let rows = []; const out = new Set(), d = createDelegation({ store: { get: () => rows, set: (k, v) => { rows = v; } }, pool: L => L.map(ai => ({ ai, web: true, model: l => l })), model: (a, l) => l, ready: a => !out.has(a) });
  const next = (tries, ais = ['a', 'b']) => d.next({ kind: 'code', ais, tries, lead: 'a' });
  assert.equal(next([{ ai: 'a' }]).ai, 'b'); out.add('b'); assert.deepEqual(next([{ ai: 'a' }]), { ai: 'a', level: 'standard' });
  d.learn({ kind: 'code', level: 'standard', ai: 'a' }, { ok: false, why: 'model' }); assert.deepEqual(next([{ ai: 'a' }]), { ai: 'a', level: 'heavy' });
  assert.ok(d.pick({ kind: 'nonsense', ais: ['a'], lead: 'a' }).ai); assert.equal(d.level('', 'a'), 'standard');
  assert.equal(next([{ ai: 'a', limit: true }]), null); assert.equal(next([{ ai: 'a', late: true }]), null); assert.equal(next([{ ai: 'a' }, { ai: 'a' }]), null); out.clear(); assert.equal(next(Array(TRIES).fill({ ai: 'c' })), null);
});
test('reading never climbs to the strongest model, and one bad day does not count for ever', () => {
  const at = L => route.levelFor(L, 'read', 'a', '', () => ''); assert.equal(at([]), 'light'); assert.equal(at([bad('read', 'a', 'light')]), 'standard'); assert.equal(at([bad('read', 'a', 'light'), bad('read', 'a')]), 'standard');
  assert.equal(at([bad('read', 'a', 'light'), ...Array(7).fill(good('read', 'a'))]), 'standard'); assert.equal(at([bad('read', 'a', 'light'), ...Array(8).fill(good('read', 'a'))]), 'light');
  const q = n => `"This sentence number ${n} was simply made up"`; assert.equal(readers.grade(q(1) + q(2), [q(1), q(2)], true).why, 'model'); assert.equal(readers.grade(q(1), [q(1)], true).ok, true); assert.equal(readers.grade('', [], false).why, 'env');
});
test('a reader that makes up its quotes is remembered, and an empty one is replaced by whoever suits', async () => {
  let s = setup((r, on) => { if (!r.consult) return void on.text('x'); on.text(`## File: ${names(r.text)[0]}\n- "The moon is made of green cheese" and "Nobody ever read this text"\nDONE ${mark(r.text)}`); }, { relay: 'off', models: { claude: 'claude-opus' } }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: 'Summarise', files: [s.file('a.txt', 6000)] }); await s.idle(); assert.deepEqual(s.rows().map(r => [r.k, r.l, r.why]), [['read', 'light', 'model']]); assert.match(s.runs.at(-1).text, /Not word for word/);
  await s.engine.send({ ai: 'claude', text: 'Summarise', files: [s.file('b.txt', 6000)] }); await s.idle(); assert.equal(s.runs.at(-2).model, 'claude-sonnet', 'one step up next time'); s.end();
  s = setup((r, on) => { if (!r.consult) return void on.text('x'); if (/haiku/.test(r.model)) return; on.text(`## File: ${names(r.text)[0]}\nfine\nDONE ${mark(r.text)}`); }, { relay: 'off', models: { claude: 'claude-opus' } }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: 'Summarise', files: [s.file('a.txt', 6000)] }); await s.idle(); const [m] = threads(s.one()); assert.equal(m.level, 'standard'); assert.equal(m.tries.length, 1); assert.ok(!m.error); assert.match(s.runs.at(-1).text, /fine/); s.end();
});
test('a failed part goes on with whoever suits, but stays with the AIs that were named', async () => {
  const go = async (task, script) => { let out; const s = setup(async (r, on) => { if (r.consult) return script(r, on); out = await callHub(r, 'run_agents', { tasks: [task] }); on.text('x'); }); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); const m = threads(s.one())[0], ran = s.runs.filter(r => r.consult).map(r => r.ai); s.end(); return { m, ran, out }; };
  let first; const free = await go({ title: 'A', brief: 'a', kind: 'code' }, (r, on) => { first ||= r.ai; if (r.ai === first) return broken; on.text('done\nDONE'); }); assert.equal(new Set(free.ran).size, 2); assert.ok(!free.m.error);
  const own = await go({ title: 'A', brief: 'a', kind: 'code', ai: 'gemini' }, () => broken); assert.deepEqual(own.ran, ['gemini', 'gemini']);
});
test('reviewers are chosen by how such work went, and their results count too', async () => {
  const s = setup((r, on) => { on.text(r.consult ? 'Fine.' : 'Answer'); }); await s.engine.refresh(); s.learned([...Array(6).fill(bad('check', 'chatgpt')), ...Array(6).fill(good('check', 'gemini'))]);
  const id = await s.engine.send({ ai: 'claude', text: 'hi' }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: '/review 1' }); await s.idle();
  assert.deepEqual(s.runs.filter(r => r.consult).map(r => r.ai), ['gemini']); assert.equal(s.rows().length, 13); assert.deepEqual([s.rows().at(-1).k, s.rows().at(-1).a, s.rows().at(-1).ok], ['check', 'gemini', true]); s.end();
});
test('an AI may ask another without naming one, and Plait picks', async () => {
  let out; const s = setup(async (r, on) => { if (r.consult) return void on.text('Yes.'); out = await callHub(r, 'ask_ai', { title: 'Check', question: 'Please verify this claim' }); on.text('x'); }, {}, { chatgpt: 3 }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.equal(s.runs.find(r => r.consult).ai, 'gemini', 'the other one is nearly used up'); assert.match(out.content[0].text, /Yes/); assert.equal(s.rows().at(-1).k, 'check'); s.end();
});
test('a role is taken over by whoever does such work best, not by the next in a list', async () => {
  let ref, out; const s = setup(async (r, on) => { if (r.consult) { if (r.ai === 'gemini' && /next task/.test(r.text)) return { ok: false, limit: { resets: Date.now() + 9e6 }, error: 'limit' }; on.text('done\nDONE'); return; }
    out = await callHub(r, 'run_agents', { tasks: [ref ? { title: 'A', brief: 'more', kind: 'check', thread: ref } : { title: 'A', brief: 'a', kind: 'check', ai: 'gemini' }] }); on.text('x'); });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); ref = threads(s.one())[0].ref; s.learned([...Array(8).fill(bad('check', 'claude')), ...Array(4).fill(good('check', 'chatgpt'))]);
  await s.engine.send({ id, ai: 'claude', text: 'again' }); await s.idle(); assert.equal(threads(s.one())[0].ai, 'chatgpt', out?.content[0].text); const r = s.rows().at(-1), m = threads(s.one())[0]; assert.deepEqual([r.a, r.l, r.m], ['chatgpt', m.level, 'chatgpt-haiku'], 'learned at the level it really worked at'); s.end();
});
test('jobs use the model their kind of work asks for, and what Plait saw of them is learned', async () => {
  const s = setup(async (r, on) => { if (/Look at the board|make jobs/.test(r.text) && !/this job, J\d/.test(r.text)) { await callHub(r, 'board', { do: 'add', jobs: [{ title: 'Find sources', brief: 'Find them', done_when: 'five', kind: 'find' }, { title: 'Write chapter', brief: 'Write it', done_when: 'there', kind: 'code', files: ['a.md'] }] }); on.text('Made.'); return; } on.text('Report.\nDONE'); }, { models: { claude: 'claude-opus', chatgpt: 'chatgpt-opus', gemini: 'gemini-opus' }, edits: 'full', spaces: [{ id: 'sp1', name: 'S', coord: { on: true, self: false } }] });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true }); await s.until(() => s.rows().length >= 2, 'two results'); await s.idle();
  const run = t => s.runs.find(r => /this job, J\d/.test(r.text) && r.text.includes(t)); assert.match(run('# Find sources').model, /sonnet/); assert.match(run('# Write chapter').model, /opus/);
  const of = k => s.rows().find(r => r.k === k); assert.equal(of('find').ok, true); assert.deepEqual([of('code').ok, of('code').why], [false, 'model'], 'it says DONE, but no file changed'); assert.match(of('find').m, /sonnet/);
  // You write to the job yourself: that runs on your usual model, and is learned for that one.
  const j = s.store.get('board:sp1').jobs.find(j => j.kind === 'find'), n = s.rows().length; await s.engine.board('sp1', 'redo', j.id, 'Look once more'); await s.until(() => s.rows().length > n, 'a third result'); assert.match(s.rows().at(-1).m, /opus/); await s.idle(); s.end();
});
test('a job passed on at a limit is learned for the one that finished it, at its own level', async () => {
  let first; const s = setup(async (r, on) => { if (/make jobs/.test(r.text) && !/this job, J\d/.test(r.text)) { await callHub(r, 'board', { do: 'add', jobs: [{ title: 'Sort list', brief: 'Sort it', done_when: 'sorted', kind: 'bulk' }] }); on.text('Made.'); return; } first ||= r.ai; if (r.ai === first) return { ok: false, limit: { resets: Date.now() + 9e6 }, error: 'limit' }; on.text('Report.\nDONE'); }, { edits: 'full', spaces: [{ id: 'sp1', name: 'S', coord: { on: true, self: false } }] });
  await s.engine.refresh(); s.learned(['claude', 'chatgpt', 'gemini'].map(a => bad('bulk', a, 'light', a + '-haiku')).slice(1)); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true }); await s.until(() => s.rows().length > 2, 'a result'); await s.idle();
  const [r] = s.rows().slice(2); assert.equal(first, 'claude'); assert.notEqual(r.a, 'claude'); assert.deepEqual([r.l, r.ok, s.rows().length], ['standard', true, 3]); s.end();
});
test('an automation whose AI is out goes to the one that suits its work', async () => {
  const s = setup((r, on) => { on.text('News.'); }, { off: { claude: true } }); await s.engine.refresh(); s.learned([...Array(8).fill(bad('find', 'chatgpt')), ...Array(8).fill(good('find', 'gemini'))]);
  const id = await s.engine.saveAuto?.({ name: 'News', when: {}, steps: [{ ai: 'claude', text: 'Search for new papers' }] }); if (!id) { s.end(); return assert.fail('saveAuto is not there'); } await s.engine.runAuto(id); await s.idle(); assert.equal(s.runs.at(-1).ai, 'gemini'); s.end();
});
const spent = { ok: false, limit: { resets: Date.now() + 9e6 }, error: 'limit' };
async function threaded(play, settings, more) {
  const s = setup(async (r, on) => { if (r.consult) return play(r, on); await callHub(r, 'run_agents', { tasks: [{ title: 'A', brief: 'Check the plan', kind: 'check', ai: 'gemini', ...more }] }); on.text('x'); }, settings);
  await s.engine.refresh(); s.id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); s.m = () => threads(s.one())[0]; return s;
}
test('what you write in a thread is answered by another AI when its own runs out, with the record and what was begun', async () => {
  const play = (r, on) => { if (/talks to you directly/.test(r.text) && r.ai === 'gemini') { on.text('The first half'); return spent; } on.text(/directly/.test(r.text) ? 'Whole answer' : 'Report one\nDONE'); };
  let s = await threaded(play, { relay: 'ask' }); await s.engine.tell(s.id, s.m().ref, 'And why?'); await s.idle(); let m = s.m(), last = s.runs.at(-1);
  assert.equal(m.ai, 'claude', 'with Ask me, only the AI of the chat'); assert.deepEqual(m.say.map(x => [x.r, x.t, x.error]), [['you', 'And why?', undefined], ['ai', 'Whole answer', undefined]]); assert.equal(m.tries.length, 1);
  assert.match(last.text, /Report one[\s\S]*<begun>\nThe first half\n<\/begun>[\s\S]*And why\?$/); await s.engine.tell(s.id, m.ref, 'More'); await s.idle(); assert.equal(s.m().say.at(-1).t, 'Whole answer'); assert.equal(s.m().tries.length, 1); s.end();
  // Its AI is turned off before you write: the role is taken over at once.
  s = await threaded(play, {}); s.engine.settings({ off: { gemini: true } }); await s.engine.tell(s.id, s.m().ref, 'And why?'); await s.idle(); assert.notEqual(s.m().ai, 'gemini'); assert.equal(s.m().say.at(-1).t, 'Whole answer'); s.end();
  // AIs may not ask each other, but you may still write to this one.
  s = await threaded((r, on) => { on.text('Fine\nDONE'); }, {}); s.engine.settings({ relay: 'off' }); await s.engine.tell(s.id, s.m().ref, 'And why?'); await s.idle(); assert.equal(s.m().ai, 'gemini'); assert.ok(!s.m().tries); s.end();
  // Nobody may take over: it says so, and keeps what there is.
  s = await threaded((r, on) => { if (/directly/.test(r.text)) { on.text('Half'); return spent; } on.text('Report\nDONE'); }, { relay: 'ask' }, { ai: 'self' }); const n = s.runs.length; await s.engine.tell(s.id, s.m().ref, 'And?'); await s.idle(); assert.equal(s.runs.length, n + 1); assert.match(s.m().say.at(-1).error, /limit/); assert.equal(s.m().say.at(-1).t, 'Half'); s.end();
});
test('when a first task stops half way, the next AI goes on from what was done', async () => {
  let first; const s = await threaded((r, on) => { first ||= r.ai; if (r.ai === first) { on.tool?.({ name: 'Read', detail: 'plan.md' }); on.text('Points 1 and 2 are fine.'); return spent; } on.text('All five are fine.\nDONE'); }, {}, { ai: undefined });
  const [a, b] = s.runs.filter(r => r.consult); assert.notEqual(a.ai, b.ai); assert.doesNotMatch(a.text, /earlier_try/); assert.match(b.text, /Check the plan\s+<earlier_try by="\w+">\nIt could not finish: .*limit[\s\S]*Points 1 and 2 are fine\.[\s\S]*<\/earlier_try>\nGo on from there/); assert.equal(s.m().t, 'All five are fine.\nDONE'); s.end();
});
