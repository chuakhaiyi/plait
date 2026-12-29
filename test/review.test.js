// A second AI reads the work of a job before you get it, routes that need no coordinator, and the record of where tokens went.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), { tame, conf } = require('../src/board'), routes = require('../src/routes'), { usageOf } = require('../src/usage');
const ok = { ok: true, tokens: { in: 10, cached: 4, out: 5 }, model: 'm' };
function setup(script, { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-r-')), coord, ready = ['claude', 'chatgpt', 'gemini'] } = {}) {
  const store = createStore(path.join(dir, 't.db')), runs = [], done = [], files = path.join(dir, 'files', 'Course');
  if (!store.get('settings')) store.set('settings', { spaces: [{ id: 'sp1', name: 'Course', icon: 'book', h: 1, ai: 'claude', ...(coord && { coord }) }], relay: 'allow', edits: 'allow' });
  const ais = { info: async a => ({ state: ready.includes(a) ? 'ready' : 'signin', windows: [], commands: [], models: [{ id: 'm', name: 'M' }], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; on.session?.('s' + runs.length); return script(r, on, runs.length); }, close() {} }; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); if (t === 'done') done.push(d); } });
  const s = { dir, store, runs, done, engine, files, board: () => engine.state().boards[0], job: id => s.board().jobs.find(j => j.id === id), line: id => s.job(id).steps.map(k => `${k.do}:${k.res || ''}`).join(' '),
    async until(f, what) { for (let i = 0; !f(); i++) { if (i > 800) throw new Error('waited too long for ' + what); await new Promise(r => setTimeout(r, 10)); } }, still: () => s.until(() => !engine.state().busy.length && s.board()?.jobs.every(j => j.st !== 'working'), 'still').then(() => new Promise(r => setTimeout(r, 60))),
    async add(jobs) { s.make = jobs; await engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true }); await s.until(() => s.board()?.jobs.length, 'jobs'); await s.still(); }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
  return s;
}
const said = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result.content[0].text; };
const isReview = r => /^You review the work of another AI/m.test(r.text), isLead = r => /make jobs|job_reports/.test(r.text) && !isReview(r), isBack = r => /reviewed your work on/.test(r.text);
const write = (s, on, f) => { on.tool({ name: 'Write', detail: f, path: path.join(s.files, f) }); fs.mkdirSync(s.files, { recursive: true }); fs.writeFileSync(path.join(s.files, f), 'x' + Math.random()); };
const job = x => ({ title: 'Essay on tides', brief: 'Write it', done_when: 'it is there', kind: 'write', files: ['essay.md'], review: true, ...x });
const play = (s0, review, more = {}) => async (r, on) => {
  const s = s0(); if (isReview(r)) { const t = await review(r, on); if (typeof t === 'object') return t; on.text(t); return ok; }
  if (isLead(r)) { if (/make jobs/.test(r.text) && s.make) { const m = s.make; s.make = null; s.said = await said(r, 'board', { do: 'add', jobs: m }); } else if (/job_reports/.test(r.text)) { s.report = r.text; s.took = await said(r, 'board', { do: 'accept', id: 'J1' }); } on.text('ok'); return ok; }
  if (more.work) { const x = await more.work(r, on); if (x) return x; } else write(s, on, 'essay.md'); on.text(isBack(r) ? 'Fixed point 1.\nDONE' : 'Wrote the essay.\nDONE'); return ok;
};

test('another AI reviews, its findings go back once, and then it is your call', async () => {
  let n = 0; const s = setup(play(() => s, r => { assert.ok(r.consult, 'it can change nothing'); assert.match(r.text, /these files changed: essay\.md/); return ++n === 1 ? '1. The source from 1999 is not in the list.\nISSUES 1' : 'All settled.\nCLEAR'; }));
  await s.engine.refresh(); await s.add([job()]); const j = s.job('J1'), who = s.runs.filter(isReview).map(r => r.ai);
  assert.equal(s.line('J1'), 'write:done review:issues fix:done review:clear'); assert.equal(j.st, 'check'); assert.deepEqual(j.doubts, []); assert.equal(j.steps[1].n, 1); assert.ok(who.every(a => a !== j.who), `${who} is not ${j.who}`); assert.equal(s.runs.filter(isBack).length, 1); assert.match(s.runs.find(isBack).text, /source from 1999/); assert.equal(s.runs.find(isBack).ai, j.who);
  assert.match(s.runs.filter(isReview)[1].text, /What the last review found[\s\S]*1999/); assert.match(s.took, /accept it themselves/); assert.match(s.report, /Review by .*nothing open/); assert.equal(s.done.filter(d => d.t === 'Essay on tides').length, 1, 'you hear of it once, at the end');
  assert.doesNotMatch(s.runs.find(isBack).text.replace(/\(Plait:[\s\S]*/, ''), /Second look at/, 'the review is not told twice'); await s.engine.board('sp1', 'accept', 'J1'); assert.equal(s.job('J1').st, 'done'); s.end();
});

test('a review that still finds something stops there and says so', async () => {
  const s = setup(play(() => s, () => '1. Wrong year.\n2. No ending.\nISSUES 2')); await s.engine.refresh(); await s.add([job()]);
  assert.equal(s.runs.filter(isReview).length, 2); assert.equal(s.job('J1').st, 'check'); assert.match(s.job('J1').doubts[0], /still finds 2 problems/); s.end();
});

test('without a second AI, with a failing one, or without a verdict nothing is claimed', async () => {
  const a = setup(play(() => a, () => 'CLEAR'), { ready: ['claude'] }); await a.engine.refresh(); await a.add([job()]); assert.equal(a.line('J1'), 'write:done review:none'); assert.match(a.job('J1').doubts[0], /No second AI/); await assert.rejects(a.engine.board('sp1', 'review', 'J1'), /No other AI/); assert.equal(a.job('J1').st, 'check'); a.end();
  const tried = new Set(), b = setup(play(() => b, r => { tried.add(r.ai); return { ok: false, error: 'It broke' }; })); await b.engine.refresh(); await b.add([job()]); assert.equal(tried.size, 2, 'the other one was tried too'); assert.match(b.job('J1').doubts[0], /could not finish the review/); b.end();
  const c = setup(play(() => c, () => 'Looks fine to me.')); await c.engine.refresh(); await c.add([job()]); assert.match(c.job('J1').doubts[0], /no clear answer/); c.end();
});

test('no review unless asked for, by the job, the setting or you', async () => {
  const a = setup(play(() => a, () => 'CLEAR')); await a.engine.refresh(); await a.add([job({ review: undefined })]); assert.equal(a.line('J1'), 'write:done'); assert.match(a.took, /J1 is done/);
  await a.engine.board('sp1', 'review', 'J1'); await a.until(() => a.job('J1').steps.length === 2 && a.job('J1').st === 'check', 'your review'); await a.still(); assert.equal(a.line('J1'), 'write:done review:clear');
  // Talking about it is no new version. A change is.
  await a.engine.send({ id: a.job('J1').work, ai: a.job('J1').who, text: 'change it a bit' }); await a.still(); assert.equal(a.line('J1'), 'write:done review:clear fix:done review:clear'); a.end();
  const b = setup(play(() => b, () => 'CLEAR'), { coord: { look: 'all' } }); await b.engine.refresh(); await b.add([job({ review: undefined })]); assert.equal(b.line('J1'), 'write:done review:clear'); assert.match(b.took, /J1 is done/); b.end();
  assert.equal(conf({ coord: { look: 'x' } }).look, 'ask');
});

test('only talking about a reviewed job starts no new review', async () => {
  const s = setup(play(() => s, () => 'CLEAR', { work: (r, on) => { if (!/why/.test(r.text.slice(-60))) write(s, on, 'essay.md'); } })); await s.engine.refresh(); await s.add([job()]); const n = () => s.runs.filter(isReview).length, had = n();
  await s.engine.send({ id: s.job('J1').work, ai: s.job('J1').who, text: 'why?' }); await s.still(); assert.equal(n(), had); assert.equal(s.job('J1').st, 'check'); assert.equal(s.line('J1'), 'write:done review:clear'); s.end();
});

test('what you write during a review is answered after it, and a stopped review waits for you', async () => {
  let go; const gate = new Promise(r => { go = r; }); const s = setup(play(() => s, async () => { await gate; return 'CLEAR'; }, { work: (r, on) => { if (!/hello there/.test(r.text)) write(s, on, 'essay.md'); } })); await s.engine.refresh(); s.make = [job()]; await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true });
  await s.until(() => s.job('J1')?.phase === 'review' && s.runs.some(isReview), 'the review'); const id = s.job('J1').work, now = s.engine.doingNow().find(x => x.id === id); assert.equal(now.ai, s.job('J1').second, 'the page shows who reviews'); await s.engine.send({ id, ai: s.job('J1').who, text: 'hello there' }); go(); await s.still();
  assert.ok(s.runs.some(r => /hello there/.test(r.text) && !isReview(r))); assert.equal(s.job('J1').st, 'check'); assert.equal(s.line('J1'), 'write:done review:clear'); s.end();
  const t = setup(play(() => t, () => new Promise(r => { t.halt = () => r({ ok: false, error: 'x' }); }))); await t.engine.refresh(); t.make = [job()]; await t.engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true }); await t.until(() => t.halt, 'the review'); await t.engine.board('sp1', 'stop', 'J1'); t.halt(); await t.still(); assert.equal(t.job('J1').st, 'stuck'); assert.match(t.job('J1').why, /stopped the review/); t.end();
});

test('a review cut off by closing Plait waits for you, and a backup brings only what is known', async () => {
  const s = setup(play(() => s, () => new Promise(() => {}))); await s.engine.refresh(); s.make = [job()]; await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'make jobs', lead: true }); await s.until(() => s.runs.some(isReview), 'the review'); s.engine.close();
  const t = setup(play(() => t, () => 'CLEAR'), { dir: s.dir }); assert.equal(t.job('J1').st, 'stuck'); assert.match(t.job('J1').why, /during the review/); assert.equal(t.line('J1'), 'write:done review:cut'); await t.engine.refresh(); await t.engine.board('sp1', 'review', 'J1'); await t.until(() => t.job('J1').st === 'check', 'the second try'); assert.equal(t.line('J1'), 'write:done review:cut review:clear'); 
  const x = tame({ sp: 'sp1', jobs: [{ ...t.job('J1'), phase: 'review', evil: 1, steps: [{ do: 'rm', ai: 'x' }, { do: 'review', ai: '<b>', res: 'clear', n: 'x' }] }] }).jobs[0]; assert.equal(x.phase, undefined); assert.equal(x.evil, undefined); assert.deepEqual(x.steps.map(k => [k.do, k.ai, k.n]), [['review', '', 0]]); assert.equal(x.review, true); t.end();
});

test('a route puts its jobs on the board in order, and yours can be kept and used again', async () => {
  const s = setup(play(() => s, () => 'CLEAR', { work: (r, on) => { const f = /^Change only these files or folders: ([^.\n]*\.md)/m.exec(r.text)?.[1]; if (f) write(s, on, f); } })); await s.engine.refresh();
  await assert.rejects(s.engine.board('sp1', 'route', '', { id: 'essay', about: ' ' }), /what it is about/); await s.engine.board('sp1', 'route', '', { id: 'essay', about: 'Why do tides differ: 1,200 words / BIO' }); await s.still(); const L = s.board().jobs;
  assert.deepEqual(L.map(j => j.st), ['check', 'check', 'check'], JSON.stringify(L.map(j => [j.st, j.why, j.doubts]))); assert.deepEqual(L.map(j => j.after), [[], ['J1'], ['J1', 'J2']]); assert.deepEqual(L[2].files, ['Why do tides differ 1 200 words BIO.md']); assert.equal(s.line('J3'), 'write:done review:clear'); assert.equal(s.runs.filter(isLead).length, 0, 'no turn of a coordinator'); assert.match(s.board().goal, /tides/);
  await s.engine.board('sp1', 'keep', '', 'My essays'); const own = s.engine.state().settings.paths[0]; assert.equal(own.name, 'My essays'); assert.deepEqual(own.steps.map(x => x.t), ['Sources', 'Outline', 'Draft']); assert.deepEqual(own.steps[2].after, [0, 1]);
  await s.engine.board('sp1', 'route', '', { id: own.id, about: 'Volcanoes' }); await s.still(); assert.equal(s.board().jobs.length, 6); assert.match(s.job('J6').brief, /the file Volcanoes\.md[\s\S]*Volcanoes/); assert.deepEqual(s.job('J6').after, ['J4', 'J5']); s.end();
  for (const r of routes.BUILT) { const f = routes.fill(r, 'x'.repeat(200)); assert.equal(new Set(f.map(j => j.title)).size, f.length, r.id); assert.ok(f.every(j => j.title.length <= 80 && !/\{(about|file)\}/.test(j.brief + j.files))); } assert.deepEqual(routes.own([null, { id: 1 }, { id: 'a', steps: [] }]), []); assert.equal(routes.fileOf('../..\\x: y?'), 'x y');
});

test('tokens are told by day, space and chat', () => {
  const now = new Date(2026, 11, 29, 15).getTime(), t = n => ({ in: n + 5, cached: 5, out: 0 }), W = { a: { id: 'a', sp: 's1', at: now, segs: [{ ai: 'claude', m: [{ r: 'ai', at: now, tokens: t(100) }, { r: 'aside', ai: 'gemini', at: now, tokens: t(40) }, { r: 'ai', at: now - 40 * 864e5, tokens: t(999) }] }] }, b: { id: 'b', at: now, segs: [{ ai: 'claude', m: [{ r: 'ai', at: now, tokens: t(10) }] }] }, old: { id: 'old', at: now - 99 * 864e5 } };
  const u = usageOf({ store: { get: (k, d) => k === 'tokens:2026-12-29' ? { claude: t(110), gemini: t(40) } : k === 'tokens:2026-12-20' ? { claude: t(7) } : d }, heads: Object.values(W), get: id => W[id], days: 14, now });
  assert.equal(u.days.length, 14); assert.equal(u.days.at(-1).d, '2026-12-29'); assert.equal(u.total, 157); assert.deepEqual(u.ais, { claude: 117, gemini: 40 }); assert.deepEqual(u.spaces.map(x => [x.sp, x.n]), [['s1', 140], ['', 10]]); assert.deepEqual([u.helpers, u.main], [40, 110]); assert.equal(u.chats[0].id, 'a');
});

test('the verdict is the last word, not any word in capitals', async () => {
  for (const [say, res] of [['No ISSUES found.\nCLEAR', 'clear'], ['Fine.\n**ISSUES 0**', 'clear'], ['1. A\n2. B\n**ISSUES: 2**', 'issues'], ['All good I think', 'unsure']]) {
    let s; s = setup(play(() => s, async () => say)); await s.engine.refresh(); await s.add([job()]); assert.equal(s.job('J1').steps.find(k => k.do === 'review').res, res, say); s.end();
  }
});
test('a kept route forgets its old topic, keeps its order when run twice, and survives a backup', async () => {
  let s; s = setup(async (r, on) => { on.text('Report. DONE'); return ok; }); await s.engine.refresh(); for (const about of ['Tides', 'Volcanoes']) { await s.engine.board('sp1', 'route', '', { id: 'essay', about }); await s.still(); }
  await s.engine.board('sp1', 'keep', '', 'Twice'); const own = s.engine.state().settings.paths[0]; assert.doesNotMatch(JSON.stringify(own.steps), /Tides|Volcanoes/);
  const jobs = routes.fill(own, 'Rivers'); assert.match(jobs[0].brief, /Rivers/); await s.engine.board('sp1', 'route', '', { id: own.id, about: 'Rivers' }); await s.still(); assert.deepEqual(s.job('J11').after, ['J10'], 'the second outline waits for the second sources'); s.end();
  const back = require('../src/restore').settingsFrom({ paths: [own, { id: 'bad' }] }, { paths: [], labels: [], order: [] }); assert.deepEqual(back.paths.map(r => r.name), ['Twice']); assert.deepEqual(routes.own([{ id: 'x', steps: [{ t: 'A', brief: 'b', files: 'no', after: 'no' }] }])[0].steps[0], { t: 'A', brief: 'b', want: '', files: [], after: [], review: false });
});

test('with every job reviewed, the coordinator still cannot accept one that was not', async () => {
  let s; s = setup(async (r, on) => { if (isLead(r)) return play(() => s, () => 'CLEAR')(r, on); if (!isReview(r)) { write(s, on, 'essay.md'); on.text('The list is short.\nISSUES'); return ok; } on.text('CLEAR'); return ok; }, { coord: { look: 'all' } });
  await s.engine.refresh(); await s.add([job({ review: undefined })]); assert.equal(s.job('J1').st, 'check'); assert.equal(s.runs.filter(isReview).length, 0); assert.match(s.took, /was not reviewed yet/); s.end();
});
