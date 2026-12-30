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

/* ---------- answers in a normal chat, reviewed by themselves ---------- */
const LOOK = /^Review the work below/m, long = 'A claim with its source. '.repeat(40);
const chat = (work, review, more) => { const s = setup(async (r, on) => { if (LOOK.test(r.text) && r.consult) { const t = review(r); if (t === null) return { ok: false, error: 'It broke' }; on.text(t); return ok; } if (/Other AIs reviewed the work/.test(r.text)) { on.text('**Verdict:** one point holds.'); return ok; } await work(r, on, s); return ok; }, more);
  s.quiet = () => s.until(() => !s.engine.state().busy.length, 'quiet').then(() => new Promise(r => setTimeout(r, 60))).then(() => s.until(() => !s.engine.state().busy.length, 'quiet')); s.looks = () => s.runs.filter(r => LOOK.test(r.text) && r.consult); return s; };
const edits = (r, on, s) => { write(s, on, 'essay.md'); on.text('Changed the essay.'); };

test('answers are not reviewed by themselves unless you turn it on', async () => {
  const s = chat(edits, () => 'CLEAR'); await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await s.quiet(); assert.equal(s.looks().length, 0); assert.equal(s.done.length, 1); s.end();
});

test('with it on, two other AIs review changed files, and a clean review costs the main AI nothing', async () => {
  const s = chat(edits, r => { assert.match(r.text, /Files that belong to it: essay\.md/); assert.match(r.text, /Request:\nfix it/); assert.match(r.text, /command/i, 'told not to run any'); return 'No problems found.\nCLEAR'; }); await s.engine.refresh(); s.engine.settings({ review: 'files' });
  const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await s.quiet(); assert.deepEqual(s.looks().map(r => r.ai).sort(), ['chatgpt', 'gemini']); assert.equal(s.runs.length, 3, 'the main AI is not asked again'); assert.equal(s.done.length, 1, 'you hear of it once');
  const A = s.store.get('work:' + id)?.segs.flatMap(x => x.m).filter(m => m.look); assert.deepEqual(A.map(m => m.look), ['clear', 'clear']);
  // The next message is an ordinary one again, and only talking starts no review.
  s.engine.settings({ review: 'research' }); await s.engine.send({ id, ai: 'claude', text: '/btw hello' }); await s.quiet(); assert.equal(s.looks().length, 2); s.end();
});

test('findings are checked by the AI of the chat, once, and that check is not reviewed again', async () => {
  const s = chat(edits, r => r.ai === 'gemini' ? '1. Wrong year.\nISSUES 1' : 'No problems found.\nCLEAR'); await s.engine.refresh(); s.engine.settings({ review: 'files' }); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await s.quiet();
  assert.equal(s.looks().length, 2); const last = s.runs.at(-1); assert.equal(last.ai, 'claude'); assert.match(last.text, /Wrong year/); assert.match(last.text, /started this review by itself/); assert.equal(s.runs.length, 4); assert.equal(s.done.length, 1); s.end();
});

test('research counts only when asked for, and a quick lookup never does', async () => {
  let text = long, n = 2; const s = chat((r, on) => { for (let i = 0; i < n; i++) on.tool({ name: 'WebSearch', detail: 'tides ' + i }); on.text(text); }, () => 'CLEAR'); await s.engine.refresh();
  const ask = async (review, t, k) => { s.engine.settings({ review }); text = t; n = k; const had = s.looks().length; await s.engine.send({ ai: 'claude', text: 'why tides?' }); await s.quiet(); return s.looks().length - had; };
  assert.equal(await ask('files', long, 2), 0); assert.equal(await ask('research', long, 2), 2); assert.equal(await ask('research', 'It is the moon.', 2), 0); assert.equal(await ask('research', long, 0), 0); s.end();
});

test('a failing review, no second AI, or asking turned off leaves the answer as it is', async () => {
  const a = chat(edits, () => null); await a.engine.refresh(); a.engine.settings({ review: 'files' }); await a.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await a.quiet(); assert.equal(a.looks().length, 2); assert.equal(a.done.at(-1).ok, true, 'no error in the chat'); a.end();
  const one = chat(edits, () => 'CLEAR', { ready: ['claude', 'gemini'] }); await one.engine.refresh(); one.engine.settings({ review: 'files' }); await one.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await one.quiet(); assert.equal(one.looks().length, 1, 'one is enough when there is no second'); one.end();
  for (const [more, set] of [[{ ready: ['claude'] }, {}], [{}, { relay: 'off' }]]) { const s = chat(edits, () => 'CLEAR', more); await s.engine.refresh(); s.engine.settings({ review: 'files', ...set }); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'fix it' }); await s.quiet(); assert.equal(s.looks().length, 0); assert.equal(s.done.length, 1); s.end(); }
});

test('the window takes in what came of a review, also when nothing else of the message changed', () => {
  const app = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8'), same = new Function(app.match(/^const sameMsg = .*$/m)[0] + ';return sameMsg')(), m = { r: 'aside', at: 1, t: 'x', look: 'now' };
  assert.ok(same(m, { ...m })); assert.ok(!same(m, { ...m, look: 'clear' }));
});

test('a chat that was called Coordinator gets the name of what it was asked', async () => {
  let s = setup(async (r, on) => { on.text('ok'); return ok; }); await s.engine.refresh(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'Finish the essay by Friday', lead: true }); await s.until(() => !s.engine.state().busy.length, 'quiet'); s.engine.close();
  const store = createStore(path.join(s.dir, 't.db')), w = store.get('work:' + id); w.t = 'Coordinator'; store.save(w); store.close?.(); const s2 = setup(async () => ok, { dir: s.dir }); assert.equal(s2.engine.state().works.find(w => w.id === id).t, 'Finish the essay by Friday'); s2.end();
});

/* ---------- skills without the slash ---------- */
const { meant, nudge } = require('../src/meant'), { command, counted } = require('../src/lib'), { builtIn } = require('../src/skills');
test('the usual ways to ask for a skill are seen in three languages, and ordinary messages are left alone', () => {
  const can = [...builtIn, { name: 'meeting-notes', about: 'x' }];
  for (const [t, n] of [['Quiz me on chapter 3', 'quiz'], ['Can you test my knowledge of the French revolution?', 'quiz'], ['help me study for my biology exam', 'quiz'], ['Teach me how recursion works', 'explain'], ["I still don't understand why the sky is blue", 'explain'], ['Explain osmosis to me step by step', 'explain'], ['Can another AI check your answer?', 'review'], ['double-check your last answer', 'review'], ['Let the other AIs review this', 'review'],
    ['Compare the answers of all my AIs to this: is tea healthy?', 'compare'], ['What do the other models say about this?', 'compare'], ['Have several AIs research whether coffee is healthy', 'council'], ['Split this work between my AIs', 'swarm'], ['Let two AIs debate whether homework should be banned', 'debate'], ['Can you debate this: phones in class', 'debate'], ['Have ChatGPT and Gemini argue about tabs or spaces', 'debate'], ['Argue both sides of nuclear power', 'debate'], ['Suruh dua AI berdebat tentang tenaga nuklear', 'debate'], ['让两个 AI 辩论一下要不要读研', 'debate'], ['Every morning, send me the science news', 'automation'], ['Remind me to hand in the essay on Friday', 'automation'], ['Make meeting notes of this text', 'meeting-notes'],
    ['Uji saya tentang bab 3', 'quiz'], ['Boleh tanya saya soalan satu demi satu tentang kitaran air?', 'quiz'], ['Ajar saya cara fotosintesis berfungsi', 'explain'], ['Minta AI lain semak jawapan ini', 'review'], ['Setiap pagi, beri saya ringkasan berita', 'automation'], ['考考我第三章的内容', 'quiz'], ['请一步一步地给我讲解光合作用', 'explain'], ['让其他 AI 检查一下这个回答', 'review'], ['每天早上给我发新闻摘要', 'automation']]) assert.equal(meant(t, can, true), n, t);
  for (const t of ['Explain photosynthesis', 'What is a mitochondrion?', 'Write a test for this function', 'Run the tests', 'Fix the login page', 'I run every day and my knee hurts', 'Which AI model is best for students?', 'Review this essay for grammar', 'Thanks, that works', 'Write an essay about how AI models work', 'Add a quiz page to the app', 'Continue', '/quiz chapter 3', '解释光合作用', 'Terangkan fotosintesis', 'Compare tea and coffee', 'Write a debate speech about school uniforms', 'Who won the presidential debate?', 'Summarise the debate about free will', 'My parents argue a lot', 'What does this essay argue?']) assert.equal(meant(t, can, true), '', t);
  assert.equal(meant('Can another AI check your answer?', can, false), '', 'nothing to review yet'); assert.equal(meant('Quiz me', [], true), '');
});

test('the AI takes up a skill by itself, gets its instructions, and only where that makes sense', async () => {
  const tools = async r => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools; };
  let got, list, again; const play = async (r, on) => { if (!r.hub) { on.text('x'); return ok; } list = (await tools(r)).find(t => t.name === 'use_skill'); if (list) { const n = /skill "([\w-]+)"/.exec(r.text)?.[1]; if (n) { on.tool({ name: 'mcp__plait__use_skill', detail: '' }); got = await said(r, 'use_skill', { name: n }); again = await said(r, 'use_skill', { name: n }); } } on.text('Question 1'); return ok; };
  const s = setup(play); await s.engine.refresh(); const still = () => s.until(() => !s.engine.state().busy.length, 'quiet'); const id = await s.engine.send({ ai: 'claude', text: 'Quiz me on the French revolution' }); await still();
  assert.match(got, /One question per message/); assert.match(again, /already follow/); assert.match(list.description, /- quiz: /); assert.equal(s.store.get('work:' + id).segs[0].m.find(m => m.r === 'tool').t, '/quiz', 'you see which one');
  await s.engine.send({ id, ai: 'claude', text: 'Can another AI check your answer?' }); await still(); assert.match(got, /Other AIs reviewed the work/); assert.match(got, /Review by ChatGPT:/); assert.match(got, /Review by Gemini:/);
  got = ''; await s.engine.send({ id, ai: 'claude', text: 'What is the capital of France?' }); await still(); assert.equal(got, ''); assert.doesNotMatch(s.runs.at(-1).text, /use_skill/);
  s.engine.settings({ relay: 'off' }); await s.engine.send({ id, ai: 'claude', text: 'and Spain?' }); await still(); assert.ok(!list.inputSchema.properties.name.enum.includes('review'), 'none that needs other AIs'); assert.ok(list.inputSchema.properties.name.enum.includes('quiz'));
  s.engine.settings({ skillself: false }); await s.engine.send({ id, ai: 'claude', text: 'Quiz me again' }); await still(); assert.equal(list, undefined); assert.doesNotMatch(s.runs.at(-1).text, /use_skill/); s.end();
});

test('other words for a skill count too, but only with the context that makes them a request', () => {
  const Y = {debate:['Let them fight about tabs vs spaces','Make Claude and Gemini fight over this','Let 3 AIs battle it out: Mac or Windows','Pit Claude against ChatGPT on nuclear power','AI fight: cats or dogs','I want two AIs to duke it out over this','Start a fight between ChatGPT and Gemini about pineapple pizza','Get the AIs to take opposite sides on this','Suruh dua AI bergaduh tentang nasi lemak','让 Claude 和 Gemini 吵一架','Let the AIs fight it out'],
    review:['Get someone else to proofread this','Find mistakes in your answer','Have 3 AIs check your answer','Poke holes in your reasoning','I want a fresh pair of eyes on this','Let another AI critique it','Can a different AI fact-check this?','cross-check your last answer'],
    compare:['Poll all the AIs: is tea healthy?','Give me 3 different takes from different AIs','Let the AIs vote on the best name','How would each AI answer this?','Which AI answers this best?','听听其他 AI 的看法'],
    council:['Have 4 AIs dig into whether coffee is healthy','Ask a panel of AIs about this','Get three models to verify if this claim is true','Research this with several AIs'],
    swarm:['Delegate this to my agents','Put all my AIs on this','Use 4 agents to build the app','Have the AIs collaborate on this report'],
    quiz:['Grill me on chapter 4','See if I really understand photosynthesis','Give me some practice questions on calculus','drill me on verbs'],
    explain:['Break recursion down for me',"I'm lost on eigenvectors",'Help me wrap my head around monads','Guide me through this proof','ELI5 black holes'],
    automation:['Keep an eye on the price and tell me if it drops','Send me a weekly digest of AI news','Check my build in 2 hours','Schedule this for Friday','Alert me when the site is down'],
    '':['fight','argue','debate','check','Help me fight a cold','I argue that this is wrong in my essay','I had an argument with my friend','How do countries fight inflation?','Write a battle scene for my story','The two armies fight over the river','My cats fight about food','Let them eat cake','Check the code for bugs','Find mistakes in this essay','Can you check the other file too?','What is a jury?','Split this string on commas','Assign the value to x','Use a different model of car in the example','Grill recipes for chicken','Break the function into smaller parts','Make a weekly schedule for my gym','Write my weekly report','Watch out for null','How many questions are in the test?','Compare these two models of phone','Share this file','How do AI models work together in ensembles?','Look at this','Verify the login works','Fix the fight animation in my game','Can you make the two buttons have different colours?','Let me have a look','Get them to have dinner','Run the tests in this folder','Which model of laptop is best?','Who wins in a fight, a bear or a lion?']};
  for (const [n, L] of Object.entries(Y)) for (const t of L) assert.equal(meant(t, builtIn, true), n, t);
  const t0 = Date.now(); for (const w of ['let the AIs have another check your two agents ', 'compare 3 different answers get all models ', 'a'.repeat(1200)]) meant(w.repeat(40), builtIn, true); assert.ok(Date.now() - t0 < 400, `fast on long text: ${Date.now() - t0} ms`);
  assert.match(nudge('debate', 4), /count 4 if they want 4 AIs/); assert.doesNotMatch(nudge('debate'), /count/); assert.doesNotMatch(nudge('quiz', 4), /4/);
});
test('how many AIs: said with a number or by names, and never taken from the question', () => {
  for (const [t, x] of [['/debate 3 AIs: Mac or Linux', { text: 'Mac or Linux', n: 3 }], ['/debate 4: tea', { text: 'tea', n: 4 }], ['/debate tea or coffee with 3 AIs', { text: 'tea or coffee', n: 3 }], ['/debate @claude @claude x', { text: 'x', only: ['claude', 'claude'] }], ['/debate 3 Claudes: x', { text: 'x', only: ['claude', 'claude', 'claude'] }], ['/review 3', { text: '', n: 3 }], ['/debate 12 AIs: x', { text: 'x', n: 8 }], ['/debate 3个AI：读研', { text: '读研', n: 3 }],
    ['/debate 4 day weeks?', { text: '4 day weeks?' }], ['/debate 3, 4 or 5 days', { text: '3, 4 or 5 days' }], ['/compare 5 AI tools for students', { text: '5 AI tools for students' }], ['/compare 3 models of iphone', { text: '3 models of iphone' }], ['/debate should firms use 3 AI models for work', { text: 'should firms use 3 AI models for work' }]]) { const { cmd, ...r } = command(t); assert.deepEqual(r, x, t); }
  for (const [t, n] of [['Let 4 AIs debate this', 4], ['let three Claudes fight over this', 3], ['让三个AI吵一架', 3], ['biar empat AI berdebat', 4], ['I have 2 cats', 0], ['another AI', 0]]) assert.equal(counted(t), n, t);
});

/* ---------- debates ---------- */
const FRAME = 'QUESTION: Tea or coffee for exams?\n**A:** Tea is better\nB: Coffee is better\nMATTERS: focus; sleep\nFACTS: none';
const who = r => /^Prepare a debate/.test(r.text) ? 'frame' : /^You argue one side/.test(r.text) ? 'open' : /^You argued one side/.test(r.text) ? 'reply' : /You judge a debate/.test(r.text) ? 'judge' : '';
const debater = (over = {}) => (r, on) => { const k = who(r), x = over[k]?.(r); if (x && typeof x === 'object') return x; on.text(x || { frame: FRAME, open: 'OPEN-' + r.ai, reply: 'REPLY-' + r.ai, judge: '**Answer:** tea.' }[k] || 'plain'); return ok; };
const quiet = s => s.until(() => !s.engine.state().busy.length, 'quiet');

test('the two sides of a debate are read, or the reason why there are none', () => {
  const { frame } = require('../src/debate'); assert.deepEqual(frame(FRAME), { q: 'Tea or coffee for exams?', sides: ['Tea is better', 'Coffee is better'], matters: 'focus; sleep', facts: '' });
  const x = frame(FRAME + '\nC: Water is better\nDEBATERS: 5'); assert.equal(x.sides.length, 3); assert.equal(x.n, 5); assert.equal(frame(FRAME + '\nDEBATERS: none').n, undefined);
  assert.deepEqual(frame('NONE: it is a plain fact.'), { none: 'it is a plain fact.' }); assert.equal(frame('I think tea.'), null); assert.equal(frame(''), null);
});
test('a debate: blind openings by two other AIs, one reply each, and a judge that sees no names', async () => {
  const s = setup(debater()); await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: '/debate tea or coffee before exams?' }); await quiet(s);
  const by = k => s.runs.filter(r => who(r) === k); assert.deepEqual(['frame', 'open', 'reply', 'judge'].map(k => by(k).length), [1, 2, 2, 1]); assert.deepEqual(by('open').map(r => r.ai).sort(), ['chatgpt', 'gemini']); assert.equal(by('judge')[0].ai, 'claude');
  for (const r of by('open')) { assert.doesNotMatch(r.text, /OPEN-/, 'blind'); assert.ok(r.consult); } assert.notEqual(by('open')[0].text.match(/Your side: (.*)/)[1], by('open')[1].text.match(/Your side: (.*)/)[1]);
  for (const r of by('reply')) { const other = r.ai === 'gemini' ? 'chatgpt' : 'gemini'; assert.match(r.text, new RegExp('<your_opening>\\nOPEN-' + r.ai)); assert.match(r.text, new RegExp('<other_side>\\nOPEN-' + other)); }
  const j = by('judge')[0].text; assert.match(j, /side="Tea is better"/); assert.match(j, /REPLY-gemini/); assert.doesNotMatch(j.replace(/(OPEN|REPLY)-\w+/g, ''), /ChatGPT|Gemini/i, 'no names');
  const M = s.store.get('work:' + id).segs[0].m, D = M.filter(m => m.debate); assert.deepEqual(D.map(m => m.debate.step), [0, 1, 1, 2, 2]); assert.equal(M.at(-1).t, '**Answer:** tea.'); s.end();
});
test('a debate goes on when a side fails, works with two AIs, and says when it cannot', async () => {
  let s = setup(debater({ open: r => r.ai === 'gemini' && { ok: false, error: 'Gemini did not answer.' } })); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: '/debate x or y' }); await quiet(s);
  assert.deepEqual(s.runs.filter(r => who(r) === 'reply').map(r => r.ai).sort(), ['chatgpt', 'claude'], 'the AI of the chat steps in'); assert.equal(s.runs.filter(r => who(r) === 'judge').length, 1); s.end();
  s = setup(debater(), { ready: ['claude', 'chatgpt'] }); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: '/debate x or y' }); await quiet(s); assert.deepEqual(s.runs.filter(r => who(r) === 'open').map(r => r.ai).sort(), ['chatgpt', 'claude']); s.end();
  s = setup(debater(), { ready: ['claude'] }); await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: '/debate x or y' }); await quiet(s); assert.ok(!s.store.get('work:' + id).error); assert.deepEqual(s.runs.filter(r => who(r) === 'open').map(r => r.ai), ['claude', 'claude'], 'one AI can take both sides'); s.end();
});
test('a debate with as many AIs as you say: more sides, shared sides, and the same AI twice', async () => {
  const go = async (text, over = {}, o) => { const s = setup(debater(over), o); await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text }); await quiet(s); const M = s.store.get('work:' + id).segs[0].m, open = s.runs.filter(r => who(r) === 'open'); s.end(); return { M, open, runs: s.runs, sides: open.map(r => r.text.match(/Your side: (.*)/)[1]).sort(), judge: s.runs.find(r => who(r) === 'judge')?.text || '' }; };
  let x = await go('/debate 3 AIs: tea, coffee or water', { frame: () => FRAME + '\nC: Water is better' }); assert.deepEqual(x.open.map(r => r.ai).sort(), ['chatgpt', 'claude', 'gemini']); assert.deepEqual(x.sides, ['Coffee is better', 'Tea is better', 'Water is better']); assert.equal((x.judge.match(/<debater /g) || []).length, 3); assert.match(x.runs.find(r => who(r) === 'frame').text, /asked for 3 debaters/);
  assert.equal((x.runs.find(r => who(r) === 'reply').text.match(/<other_side>/g) || []).length, 2, 'it answers both others');
  x = await go('/debate 4 @chatgpt @gemini tea or coffee'); assert.deepEqual(x.open.map(r => r.ai).sort(), ['chatgpt', 'chatgpt', 'gemini', 'gemini']); assert.deepEqual(x.sides, ['Coffee is better', 'Coffee is better', 'Tea is better', 'Tea is better']); assert.match(x.open[0].text, /argues your side too/);
  for (const a of ['chatgpt', 'gemini']) assert.equal(new Set(x.open.filter(r => r.ai === a).map(r => r.text.match(/Your side: (.*)/)[1])).size, 2, a + ' is on both sides'); assert.equal(new Set(x.M.filter(m => m.debate?.step === 2).map(m => m.debate.seat)).size, 4);
  x = await go('/debate 3 Geminis: tea or coffee'); assert.deepEqual(x.open.map(r => r.ai), ['gemini', 'gemini', 'gemini']);
  x = await go('/debate tea or coffee, and make it five of you', { frame: () => FRAME + '\nDEBATERS: 5' }); assert.equal(x.open.length, 5, 'the number was read from the words');
  x = await go('/debate 3: tea or coffee', { open: r => r.ai === 'gemini' && { ok: false, error: 'no' } }); assert.equal(x.runs.filter(r => who(r) === 'reply').length, 3, 'somebody else sits in');
});
test('the card of a team: seats, how far each came, who judges, and which messages belong together', () => {
  const vm = require('node:vm'), box = { module: { exports: {} }, AI: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' }, t: (x, o) => x, tMsg: x => x, clip: x => x, esc: x => x, document: {}, setInterval() {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../ui/teams.js'), 'utf8'), box); const T = box.module.exports, d = (ai, step, seat, o) => ({ r: 'aside', part: 'Debate', by: 'you', ai, t: 'x', debate: { step, seat, side: seat % 2, says: 'S' + seat, ...(step ? {} : { q: 'Q' }) }, ...o }), names = x => [...x.S].map(s => s.name).join();
  let M = [{ r: 'you', t: 'q' }, d('claude', 0), d('gemini', 1, 0), d('gemini', 1, 1, { t: '', error: 'no' }), d('claude', 1, 1), d('gemini', 2, 0), d('claude', 2, 1, { live: true, t: '' })], x = T.read(M, 1, T.run(M, 1).length, 'claude'); assert.equal(T.run(M, 1).length, 6); assert.equal(T.run(M, 0).length, 0); assert.equal(x.q, 'Q'); assert.equal(names(x), 'Gemini,Claude', 'the one that stepped in has the seat'); assert.equal(x.judge, 'wait'); assert.ok(x.S[1].live);
  M = [d('claude', 0), d('gemini', 1, 0), d('gemini', 1, 1), d('gemini', 2, 0), d('gemini', 2, 1)]; assert.equal(names(T.read(M, 0, 5, 'claude')), 'Gemini 1,Gemini 2'); assert.equal(T.read(M, 0, 5, 'claude').judge, 'live'); assert.equal(T.read([...M, { r: 'ai', t: 'Tea.' }], 0, 5, 'claude').judge, 'done'); assert.equal(T.read([...M, { r: 'ai', t: 'I open the sources.' }], 0, 5, 'claude', true).judge, 'live', 'a remark on the way is no verdict');
  const a = (ai, o) => ({ r: 'aside', by: 'you', ai, t: 'x', ...o }); assert.equal(T.run([a('claude'), a('gemini')], 0).length, 2); assert.equal(T.run([a('claude')], 0).length, 0, 'one alone stays as it was'); assert.equal(T.run([a('claude', { btw: 'x' }), a('gemini', { btw: 'x' })], 0).length, 0); assert.equal(T.run([a('claude', { part: 'Review' }), a('gemini', { part: 'Review' }), a('gemini')], 0).length, 2); assert.equal(T.run([a('claude', { th: true }), a('gemini', { th: true })], 0).length, 0); assert.equal(T.run([a('claude', { look: 'now' }), a('gemini', { look: 'now' })], 0).length, 0);
});
test('compare and review with as many AIs as you say', async () => {
  const go = async (list, ready) => { const s = setup(async (r, on) => { on.text('A-' + r.ai); return ok; }, { ready }); await s.engine.refresh(); let id; for (const text of list) { id = await s.engine.send({ id, ai: 'claude', text }); await quiet(s); } const w = s.store.get('work:' + id), side = w.segs[0].m.filter(m => m.r === 'aside').map(m => m.ai).sort(); s.end(); return { side, error: w.error }; };
  assert.deepEqual((await go(['/compare best?'])).side, ['chatgpt', 'claude', 'gemini']); assert.deepEqual((await go(['/compare 5 AIs: best?'])).side, ['chatgpt', 'chatgpt', 'claude', 'claude', 'gemini']); assert.deepEqual((await go(['/compare 2 AIs: best?'])).side, ['chatgpt', 'claude']); assert.deepEqual((await go(['/compare @gemini best?'])).side, ['claude', 'gemini']);
  assert.deepEqual((await go(['hello', '/review'])).side, ['chatgpt', 'gemini']); assert.deepEqual((await go(['hello', '/review 1'])).side, ['chatgpt']); assert.deepEqual((await go(['hello', '/review 4 AIs'])).side, ['chatgpt', 'chatgpt', 'claude', 'gemini']); assert.deepEqual((await go(['hello', '/review @gemini'])).side, ['gemini']);
  const one = await go(['hello', '/review'], ['claude']); assert.deepEqual(one.side, ['claude']); assert.ok(!one.error); assert.deepEqual((await go(['/compare best?'], ['claude'])).side, ['claude', 'claude']);
});
test('no debate about a plain fact: the AI just answers', async () => {
  const s = setup(debater({ frame: () => 'NONE: it is a plain fact.' })); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: '/debate is Paris in France?' }); await quiet(s);
  assert.equal(s.runs.filter(r => who(r) === 'open').length, 0); assert.match(s.runs.at(-1).text, /no two sides worth arguing: it is a plain fact/); s.end();
});
test('asked in plain words, the debate runs inside the answer', async () => {
  let got; const s = setup(async (r, on) => { if (r.consult || !r.hub) return debater()(r, on); assert.match(r.text, /skill "debate"[\s\S]*count 3/); got = await said(r, 'use_skill', { name: 'debate', task: 'Should homework be banned?', count: 3, ais: ['gemini'] }); on.text('Verdict'); return ok; });
  await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: 'Let three AIs fight about whether homework should be banned' }); await quiet(s); assert.match(got, /You judge a debate/); assert.equal((got.match(/<debater /g) || []).length, 3); assert.match(got, /OPEN-gemini/); assert.match(s.runs.find(r => who(r) === 'frame').text, /Should homework be banned/); s.end();
});
