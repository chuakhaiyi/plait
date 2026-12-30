// The coordinator of a space: jobs in chats of their own, started and checked by Plait, and what stops it from running away.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), { meet, doubts, conf } = require('../src/board');
const ok = { ok: true, tokens: { in: 10, cached: 4, out: 5 }, model: 'm' };
function setup(script, { answer = { ok: true }, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-b-')), coord, jobs = 'ask' } = {}) {
  const store = createStore(path.join(dir, 't.db')), runs = [], asked = [], files = path.join(dir, 'files', 'Course');
  if (!store.get('settings')) store.set('settings', { spaces: [{ id: 'sp1', name: 'Course', icon: 'book', h: 1, ai: 'claude', ...(coord && { coord }) }], relay: 'allow', edits: 'allow', jobs });
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [{ id: 'm', name: 'M' }], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; on.session('s' + runs.length); return script(r, on, runs.length); }, close() {} }; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => { asked.push(a); if (answer) engine.answer(a.id, answer); }); } });
  const s = { dir, store, runs, asked, engine, files, board: () => engine.state().boards[0], job: id => s.board().jobs.find(j => j.id === id), all: () => engine.state().works.map(w => store.get('work:' + w.id)),
    async until(f, what = 'it') { for (let i = 0; !f(); i++) { if (i > 800) throw new Error('waited too long for ' + what); await new Promise(r => setTimeout(r, 10)); } }, idle: () => s.until(() => !engine.state().busy.length, 'idle').then(() => new Promise(r => setTimeout(r, 40))).then(() => engine.state().busy.length ? s.idle() : 0),
    close: () => engine.close(), end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
  return s;
}
const said = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result.content[0].text; };
const names = async r => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools.map(t => t.name); };
const J = (title, x) => ({ title, brief: `Do: ${title}`, done_when: 'it is there', kind: 'code', ...x }), isJob = r => /gives you this job/.test(r.text), nameOf = r => /^# (.*)$/m.exec(r.text)[1];
const write = (s, on, f) => { on.tool({ name: 'Write', detail: f, path: path.join(s.files, f) }); fs.mkdirSync(path.dirname(path.join(s.files, f)), { recursive: true }); fs.writeFileSync(path.join(s.files, f), 'x' + Math.random()); };

test('files that would meet are seen, and settings outside their range are brought back', () => {
  assert.ok(meet(['src/a.js'], ['SRC\\a.js'])); assert.ok(meet(['src/'], ['src/deep/a.js'])); assert.ok(meet(['src/**'], ['src/a.js'])); assert.ok(!meet(['src/a.js'], ['src/a.jsx'])); assert.ok(!meet(['src'], ['src2/a.js'])); for (const f of ['.', './', '*', 'src/..']) assert.ok(meet([f], ['a.js']), f); assert.ok(meet(['src/*.js'], ['src/a.js'])); assert.ok(meet(['src/./a.js'], ['src//a.js']));
  assert.deepEqual(conf({ coord: { most: 99, spare: -4 } }), { look: 'ask', on: true, self: true, most: 6, spare: 0, rounds: 4 }); assert.equal(conf(undefined).on, true); assert.equal(conf({ coord: { on: false } }).on, false);
  const job = { files: ['a.js'] }, x = { files: [], check: '', denied: 0, text: 'All good\nDONE' }; assert.match(doubts(job, x)[0], /none changed/); assert.deepEqual(doubts(job, { ...x, files: [{ f: 'a.js', sure: true }] }), []); assert.match(doubts(job, { ...x, files: [{ f: 'a.js', sure: true }, { f: 'b.js', sure: true }] })[0], /not given: b\.js/); assert.deepEqual(doubts(job, { ...x, files: [{ f: 'a.js', sure: true }, { f: 'b.js', sure: false }] }), []);
});

test('the coordinator starts jobs in chats of their own, in order, and hears of all of them once', async () => {
  const out = []; const s = setup(async (r, on) => {
    if (isJob(r)) { assert.ok(!(await names(r)).includes('board'), 'a job has no board'); if (/Parser/.test(nameOf(r))) write(s, on, 'parser.js'); if (/Tests/.test(nameOf(r))) write(s, on, 'test.js'); on.text(`Report on ${nameOf(r)}\nDONE`); return ok; }
    if (/job_reports/.test(r.text)) { for (const id of ['J1', 'J2', 'J3']) out.push(await said(r, 'board', { do: 'accept', id })); on.text('All three are done.'); return ok; }
    out.push(await said(r, 'board', { do: 'add', jobs: [J('Parser for notes', { files: ['parser.js'] }), J('Tests of it', { files: ['test.js'], after: ['Parser for notes'] }), J('Rivals and prices', { kind: 'find' })] })); on.text('On it.'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'Build the parser', lead: true }); await s.idle();
  const b = s.board(); assert.equal(b.chat, id); assert.deepEqual(b.jobs.map(j => j.st), ['done', 'done', 'done'], out.join('\n')); assert.deepEqual(b.jobs.map(j => j.proof.files), [['parser.js'], ['test.js'], []]);
  const jobs = s.runs.filter(isJob); assert.equal(jobs.length, 3); assert.match(jobs.find(r => /Tests/.test(nameOf(r))).text, /<earlier_jobs>[\s\S]*Report on Parser/); assert.equal(s.runs.filter(r => /<job_reports>/.test(r.text)).length, 1, 'one message for all');
  const last = s.runs.at(-1).text; assert.match(last, /Plait saw: files changed: parser\.js/); assert.match(last, /Plait saw: no files changed/); assert.equal(s.all().length, 4); assert.equal(s.all().find(w => w.id === id).t, 'Build the parser', 'named like any other chat'); assert.equal(b.goal, 'Build the parser', 'the goal is on the board at once'); assert.equal(s.all().find(w => w.job?.id === 'J1').t, 'Parser for notes'); assert.ok(s.job('J1').tokens > 0);
  // The same chat goes on for the whole space.
  assert.equal(await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'thanks', lead: true }), id); await s.idle(); s.end();
});

test('what Plait saw counts more than what an AI says', async () => {
  const out = []; let round = 0; const s = setup(async (r, on) => {
    if (isJob(r) || /holds the goal of this space writes/.test(r.text)) { if (++round === 2) write(s, on, 'login.css'); on.text('I changed login.css and it is live.\nDONE'); return ok; }
    if (/job_reports/.test(r.text)) { out.push(await said(r, 'board', { do: 'accept', id: 'J1' })); if (round < 2) out.push(await said(r, 'board', { do: 'redo', id: 'J1', text: 'Nothing changed. Do it.' })); on.text('ok'); return ok; }
    out.push(await said(r, 'board', { do: 'add', jobs: [J('Login page', { files: ['login.css'] })] })); on.text('go'); return ok;
  });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle();
  assert.match(out[1], /does not let you accept J1: It was to change files, but none changed/); assert.match(out[2], /Sent to J1/); assert.match(out[3], /J1 is done/); assert.equal(s.job('J1').st, 'done'); assert.equal(s.all().length, 2, 'the same chat did it again'); s.end();
});

test('at most as many jobs as allowed at once, and never two on the same files', async () => {
  let now = 0, top = 0; const pairs = [], live = new Set(); const s = setup(async (r, on) => {
    if (isJob(r)) { const n = nameOf(r); live.add(n); now++; top = Math.max(top, now); pairs.push([...live]); await new Promise(x => setTimeout(x, 60)); write(s, on, /Red/.test(n) ? 'a.js' : /Blue/.test(n) ? 'a.js' : n.slice(0, 3) + '.js'); live.delete(n); now--; on.text('x\nDONE'); return ok; }
    if (!/job_reports/.test(r.text)) await said(r, 'board', { do: 'add', jobs: [J('Red button', { files: ['a.js'] }), J('Blue heading', { files: ['a.js'] }), J('Yellow footer', { files: ['Yel.js'] }), J('Green sidebar', { files: ['Gre.js'] })] }); on.text('ok'); return ok;
  }, { coord: { most: 2 } });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle();
  assert.equal(top, 2); assert.ok(pairs.every(p => !(p.includes('Red button') && p.includes('Blue heading'))), JSON.stringify(pairs)); assert.deepEqual(s.board().jobs.map(j => j.st), ['check', 'check', 'check', 'check']); s.end();
});

test('it does not go on by itself forever, and your word starts it again', async () => {
  let n = 0; const s = setup(async (r, on) => { if (isJob(r)) { on.text('x\nDONE'); return ok; } await said(r, 'board', { do: 'add', jobs: [J(`Topic ${'abcdefghijklmnop'[n++].repeat(5)} research`, { kind: 'find' })] }); on.text('more'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle();
  assert.equal(s.runs.filter(r => /<job_reports>/.test(r.text)).length, 4); assert.equal(s.board().paused, 'rounds'); const before = s.runs.length; await s.engine.board('sp1', 'pump'); await s.idle(); assert.equal(s.runs.length, before);
  await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go on', lead: true }); await s.until(() => s.runs.length > before); assert.match(s.runs[before].text, /<board>[\s\S]*<job_reports>[\s\S]*go on/); await s.idle(); s.end();
});

test('a no is a no: nothing starts, and a refused request is told', async () => {
  let got; const s = setup(async (r, on) => { if (isJob(r)) { on.text('started'); return ok; } got = await said(r, 'board', { do: 'add', jobs: [J('Login page', { files: ['a.css'] })] }); on.text('ok'); return ok; }, { answer: { ok: false } }); s.engine.settings({ relay: 'ask' });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle(); assert.match(got, /said no/); assert.equal(s.board().jobs.length, 0); assert.equal(s.asked[0].kind, 'team'); assert.equal(s.asked[0].jobs, true); assert.ok(!s.runs.some(isJob)); s.end();
});

test('bad jobs are refused with the reason', async () => {
  const out = []; const s = setup(async (r, on) => { if (isJob(r)) { on.text('x\nDONE'); return ok; } if (/job_reports/.test(r.text)) { on.text('.'); return ok; } for (const jobs of [[], [{ title: 'x' }], [J('Out', { files: ['../secret'] })], [J('Late', { after: ['J9'] })], [J('Styling the login page', { kind: 'code' }), J('Login page styling', { kind: 'code' })], [J('x y', { ai: 'nobody' })]]) out.push(await said(r, 'board', { do: 'add', jobs })); out.push(await said(r, 'board', { do: 'accept', id: 'J7' })); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle();
  for (const [i, re] of [/1 to 8/, /title and a brief/, /inside it/, /which is no job/, /looks like J1/, /no AI "nobody"/, /no job J7/].entries()) assert.match(out[i], re); assert.equal(s.board()?.jobs.length, 0);
  const plain = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'hello' }); await s.idle(); assert.notEqual(plain, s.board().chat); assert.ok(!/You hold the goal of this space/.test(s.runs.at(-1).system)); assert.ok(!/<board>/.test(s.runs.at(-1).text)); s.end();
});

test('closing Plait loses no job, and deleting a chat takes its job off the board until it is brought back', async () => {
  let hang = true; const s = setup(async (r, on) => { if (isJob(r)) { on.text('half'); if (hang) await new Promise(() => {}); return ok; } if (!/job_reports/.test(r.text)) await said(r, 'board', { do: 'add', jobs: [J('Long one', { files: ['a.js'] }), J('Second', { files: ['a.js'] })] }); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => s.job('J1')?.work && s.runs.some(isJob)); s.close(); hang = false;
  const t = setup(async (r, on) => { write(t, on, 'a.js'); on.text('done now\nDONE'); return ok; }, { dir: s.dir }); assert.equal(t.job('J1').st, 'stuck'); assert.match(t.job('J1').why, /closed before/); assert.equal(t.job('J2').st, 'next');
  await t.engine.refresh(); await t.engine.board('sp1', 'redo', 'J1', 'Go on'); await t.until(() => t.job('J1').st === 'check'); await t.idle(); const chat = t.job('J1').work;
  t.engine.remove(chat); assert.equal(t.job('J1').st, 'dropped'); t.engine.restore(chat); assert.equal(t.job('J1').st, 'check'); await t.engine.board('sp1', 'accept', 'J1'); assert.equal(t.job('J1').st, 'done');
  const lead = t.board().chat; t.engine.remove(lead); assert.equal(t.board().chat, ''); t.engine.restore(lead); assert.equal(t.board().chat, lead); t.end();
});

test('when an AI reaches its limit, another one goes on with the job', async () => {
  let first; const s = setup(async (r, on) => { if (isJob(r) || /Continue this work/.test(r.text)) { if (!first) { first = r.ai; return { ok: false, error: 'limit', limit: { resets: Date.now() + 36e5 }, tokens: ok.tokens }; } assert.notEqual(r.ai, first); on.text('finished\nDONE'); return ok; } if (!/job_reports/.test(r.text)) await said(r, 'board', { do: 'add', jobs: [J('Prices of rivals', { kind: 'find' })] }); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => s.job('J1')?.st === 'check'); await s.idle(); assert.ok(first); assert.equal(s.job('J1').say, 'finished\nDONE'); s.end();
});

// Faults a review found, each kept here.
const add = (r, jobs) => said(r, 'board', { do: 'add', jobs }), isBack = r => /holds the goal of this space writes/.test(r.text), last = r => /job_reports/.test(r.text);

test('what was seen before a hand-over or a queued message still counts at the end', async () => {
  let n = 0; const s = setup(async (r, on) => { if (isJob(r)) { write(s, on, 'a.js'); await s.engine.send({ id: s.job('J1').work || s.engine.state().busy.find(x => x !== s.board().chat), ai: r.ai === 'claude' ? 'gemini' : 'claude', text: 'And explain it' }); on.text('Wrote it.\nDONE'); return ok; } if (/And explain it/.test(r.text)) { n++; on.text('It is simple.\nDONE'); return ok; } if (!last(r)) await add(r, [J('Parser', { files: ['a.js'] })]); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => s.job('J1')?.st === 'check'); await s.idle(); assert.equal(n, 1); assert.deepEqual(s.job('J1').proof.files, ['a.js']); assert.deepEqual(s.job('J1').doubts, []); s.end();
});

test('a follow-up that cannot be sent leaves the job stuck, never at work forever', async () => {
  const s = setup(async (r, on) => { if (isJob(r)) { await s.engine.send({ id: s.engine.state().busy.find(x => x !== s.board().chat), ai: 'gemini', text: 'more' }); s.engine.settings({ off: { gemini: true } }); on.text('x\nDONE'); return ok; } if (!last(r)) await add(r, [J('Parser', { ai: 'claude' })].map(j => ({ ...j, ai: 'self' }))); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => s.job('J1')?.st === 'stuck'); await s.idle(); assert.match(s.job('J1').why, /turned off/); assert.equal(s.job('J1').ai, 'claude', '"self" is the coordinator\'s own AI'); s.end();
});

test('a failed check is not forgotten when the next answer changes nothing', async () => {
  const out = []; let n = 0; const s = setup(async (r, on) => { if (isJob(r)) { write(s, on, 'a.js'); await said(r, 'run_check', {}); on.text('x\nDONE'); return ok; } if (isBack(r)) { on.text('Fixed.\nDONE'); return ok; } if (last(r)) { if (++n === 1) await said(r, 'board', { do: 'redo', id: 'J1', text: 'Fix it' }); else out.push(await said(r, 'board', { do: 'accept', id: 'J1' })); on.text('.'); return ok; } await add(r, [J('Parser', { files: ['a.js'] })]); on.text('ok'); return ok; });
  s.engine.settings({ spaces: s.engine.state().settings.spaces.map(x => ({ ...x, check: 'exit 1', auto: true })) }); await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => out.length); await s.idle(); assert.match(out[0], /check of this space failed/); s.end();
});

test('jobs sent back wait for a free place too, and the coordinator is not told while it still answers', async () => {
  let now = 0, top = 0, n = 0; const s = setup(async (r, on) => {
    if (isJob(r) || isBack(r)) { top = Math.max(top, ++now); await new Promise(x => setTimeout(x, 40)); now--; on.text('x\nDONE'); return ok; }
    if (last(r) && ++n === 1) { for (const id of ['J1', 'J2', 'J3']) await said(r, 'board', { do: 'redo', id, text: 'again' }); } else if (!n) await add(r, ['Red bread', 'Blue cheese', 'Green salad'].map(t => J(t, { kind: 'find' }))); on.text('ok'); return ok;
  }, { coord: { most: 1 } });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.until(() => n === 2); await s.idle(); assert.equal(top, 1); assert.equal(s.runs.filter(isBack).length, 3); assert.equal(n, 2); s.end();
});

test('a dropped job brought back frees the ones that waited for it', async () => {
  const s = setup(async (r, on) => { if (isJob(r)) { on.text(/First/.test(nameOf(r)) ? 'x\nISSUES' : 'x\nDONE'); return ok; } if (!last(r)) await add(r, [J('First step', { kind: 'find' }), J('Second thing', { kind: 'find', after: ['J1'] })]); on.text('ok'); return ok; });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'go', lead: true }); await s.idle(); assert.equal(s.job('J2').st, 'next'); await s.engine.board('sp1', 'drop', 'J1'); await s.idle(); assert.equal(s.job('J2').st, 'stuck');
  await s.engine.board('sp1', 'open', 'J1'); assert.equal(s.job('J2').st, 'next'); await s.engine.board('sp1', 'accept', 'J1'); await s.until(() => s.job('J2').st === 'check'); await s.idle();
  s.engine.settings({ spaces: [] }); await s.engine.send({ id: s.board().chat, ai: 'claude', text: 'hi' }); await s.idle(); assert.ok(!(await s.runs.at(-1).system).includes('You hold the goal of this space'), 'no space, no coordinator'); s.end();
});

test('a board from a backup cannot start or draw anything by itself', () => {
  const b = require('../src/board').tame({ sp: 'sp1', chat: 'c', jobs: [{ id: 'J1', st: 'next', t: 'x', brief: 'run this', who: '"><b' }, { id: 'J2" x="', st: 'done' }, { id: 'J3', st: 'working', work: 'w1' }, { id: 'J4', st: 'check', told: false }] });
  assert.deepEqual(b.jobs.map(j => [j.id, j.st, j.told]), [['J1', 'stuck', true], ['J3', 'stuck', true], ['J4', 'check', true]]); assert.equal(b.jobs[0].who, ''); assert.equal(b.n, 4); assert.equal(require('../src/board').tame(null).sp, '');
});

const offer = r => /build it/.test(r.text) && !/job_reports/.test(r.text) && !isJob(r);
test('any chat can offer jobs: they start only after a yes, and report to the chat that asked', async () => {
  const out = [], tools = []; const s = setup(async (r, on) => {
    if (isJob(r)) { assert.match(r.text, /another chat of the user gives you this job/); assert.ok(!(await names(r)).includes('board')); write(s, on, nameOf(r) + '.md'); on.text('Fine.\nDONE'); return ok; }
    if (/job_reports/.test(r.text)) { for (const id of ['J1', 'J2']) out.push(await said(r, 'board', { do: 'accept', id })); on.text('Both are done.'); return ok; }
    if (offer(r)) { tools.push(...await names(r)); out.push(await said(r, 'board', { do: 'add', jobs: [J('One', { files: ['One.md'] }), J('Two', { files: ['Two.md'], after: ['One'] })] })); } on.text('ok'); return ok;
  });
  await s.engine.refresh(); const lead = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'hello', lead: true }); await s.idle(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle();
  assert.notEqual(id, lead); assert.equal(s.board().chat, lead, 'the coordinator stays who it is'); assert.ok(tools.includes('board')); assert.deepEqual(s.asked.map(a => [a.kind, a.here, a.tasks.length]), [['team', true, 2]], 'asked, although this user allows a coordinator to start without asking');
  assert.deepEqual(s.board().jobs.map(j => [j.st, j.from]), [['done', id], ['done', id]], out.join('\n')); const w = s.store.get('work:' + id), m = w.segs.flatMap(x => x.m); assert.deepEqual(m.find(x => x.r === 'jobs').ids, ['J1', 'J2']); assert.equal(m.filter(x => x.from?.board).length, 1); assert.equal(s.store.get('work:' + lead).segs.flatMap(x => x.m).filter(x => x.from?.board).length, 0); s.end();
});
test('a no means it is done here, and nothing is on the board', async () => {
  let said1 = ''; const s = setup(async (r, on) => { if (offer(r)) said1 = await said(r, 'board', { do: 'add', jobs: [J('One')] }); on.text('Done here.'); return ok; }, { answer: { ok: false } });
  await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); assert.match(said1, /wants this done here/); assert.equal(s.board()?.jobs.length || 0, 0); s.end();
});
test('a chat leads only its own jobs, and when it is gone they go to the coordinator', async () => {
  const out = []; let hold = true; const s = setup(async (r, on) => {
    if (isJob(r)) { await s.until(() => !hold, 'go'); on.text('Fine.\nDONE'); return ok; }
    if (/try it/.test(r.text)) out.push(await said(r, 'board', { do: 'drop', id: 'J1' }), await said(r, 'board', { do: 'look' })); else if (offer(r)) out.push(await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' })] })); else if (/job_reports/.test(r.text)) out.push('told ' + r.text.match(/J\d/)[0]); on.text('ok'); return ok;
  });
  await s.engine.refresh(); const lead = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'hello', lead: true }); await s.idle(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.until(() => s.board()?.jobs.length && !s.engine.state().busy.includes(id), 'job');
  await s.engine.send({ id: lead, ai: 'claude', text: 'try it' }); await s.until(() => out.length > 2, 'try'); assert.match(out[1], /belongs to another chat/); assert.match(out[2], /Led by the chat/);
  s.engine.remove(id); hold = false; await s.idle(); await s.idle(); assert.ok(out.includes('told J1')); assert.ok(s.store.get('work:' + lead).segs.flatMap(x => x.m).some(x => x.from?.board)); s.end();
});
test('by default the jobs you ask for start at once, and what comes after your message is asked first', async () => {
  const out = []; let more = true; const s = setup(async (r, on) => {
    if (isJob(r)) { on.text('Fine.\nDONE'); return ok; }
    if (offer(r)) out.push(await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' }), J('Two', { kind: 'find', after: ['One'] })] })); else if (/job_reports/.test(r.text) && more) { more = false; out.push(await said(r, 'board', { do: 'add', jobs: [J('Three', { kind: 'find' })] })); } on.text('ok'); return ok;
  }, { answer: { ok: false }, jobs: 'auto' });
  await s.engine.refresh(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle();
  assert.match(out[0], /J1/); assert.match(out[1], /done here/); assert.equal(s.asked.length, 1, 'only the later one'); assert.deepEqual(s.board().jobs.map(j => [j.t, j.st]), [['One', 'check'], ['Two', 'check']]); assert.ok(id); s.end();
});
test('jobs that start by themselves go to no other company while you want to be asked', async () => {
  for (const [relay, other] of [['ask', false], ['allow', true]]) {
    const s = setup(async (r, on) => { if (offer(r)) await said(r, 'board', { do: 'add', jobs: ['Red bread', 'Blue cheese', 'Green salad'].map((t, i) => J(t, { kind: 'check', ...(i === 2 && { review: true }) })) }); on.text('Fine.\nDONE'); return ok; }, { jobs: 'auto' });
    s.engine.settings({ relay }); await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle(); assert.equal(s.runs.some(r => r.ai !== 'claude'), other, relay); assert.equal(s.asked.length, 0); s.end();
  }
});
test('a job that started by itself stays with its AI at a limit, and naming another company asks first', async () => {
  const s = setup(async (r, on) => { if (isJob(r)) { on.text('Half'); return { ok: false, error: 'limit', limit: { resets: Date.now() + 36e5 } }; } if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'write' })] }); on.text('ok'); return ok; }, { jobs: 'auto' });
  s.engine.settings({ relay: 'ask' }); await s.engine.refresh(); await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle(); assert.ok(s.runs.every(r => r.ai === 'claude'), s.runs.map(r => r.ai).join()); assert.equal(s.job('J1').st, 'stuck'); s.end();
  const b = setup(async (r, on) => { if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { ai: 'chatgpt' })] }); on.text('ok'); return ok; }, { jobs: 'auto', answer: { ok: false } }); b.engine.settings({ relay: 'ask' }); await b.engine.refresh(); await b.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await b.idle(); assert.equal(b.asked.length, 1); assert.ok(b.runs.every(r => r.ai === 'claude')); b.end();
});
test('a chat outside every space has a board of its own, which goes with it into a space', async () => {
  const out = []; const s = setup(async (r, on) => { if (isJob(r)) { on.text('Fine.\nDONE'); return ok; } if (offer(r)) out.push(await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' })] })); if (/and now/.test(r.text)) out.push(await said(r, 'board', { do: 'accept', id: 'J1' })); on.text('ok'); return ok; }, { jobs: 'auto' });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'build it' }); await s.idle(); await s.idle(); const b = () => s.engine.state().boards.find(b => b.sp === 'chat_' + id);
  assert.equal(b().jobs[0].st, 'check', out[0]); assert.equal(s.store.get('work:' + id).sp, ''); assert.equal(s.store.get('work:' + b().jobs[0].work).sp, ''); assert.ok(s.store.get('work:' + id).segs.flatMap(x => x.m).some(m => m.from?.board), 'its report came back');
  await s.engine.edit(id, { sp: 'sp1' }); await s.engine.send({ id, ai: 'claude', text: 'and now?' }); await s.idle(); assert.equal(b().jobs[0].st, 'done', out[1]); s.end();
});
test('tightening a setting counts at once, a moved job goes on, and a purged chat leaves no board', async () => {
  const s = setup(async (r, on) => { if (isJob(r)) { await s.until(() => s.free, 'free'); on.text('x\nDONE'); return ok; } if (offer(r)) out.push(await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find', ai: 'chatgpt' }), J('Two', { kind: 'find', ai: 'chatgpt', after: ['One'] })] })); on.text('ok'); return ok; }, { jobs: 'auto' }), out = [];
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'build it' }); await s.until(() => s.board()?.jobs[0]?.work && !s.engine.state().busy.includes(id), 'job'); const work = s.board().jobs[0].work;
  await s.engine.edit(work, { sp: 'sp1' }); assert.equal(s.board().jobs[0].st, 'working', 'moving it does not end it'); s.engine.settings({ relay: 'ask', jobs: 'off' }); s.free = true; await s.idle(); await s.idle();
  assert.equal(s.runs.filter(isJob).at(-1).ai, 'claude', 'the second one stays here'); assert.equal(s.board().jobs[1].st, 'check'); await s.engine.send({ id, ai: 'claude', text: 'build it' }); await s.idle(); assert.match(out.at(-1), /turned off/);
  s.engine.remove(id); s.engine.purge(id); assert.ok(!s.store.get('board:chat_' + id)); s.end();
});
test('"Do it here instead" takes back what is not finished and tells the chat', async () => {
  const s = setup(async (r, on) => { if (isJob(r)) { await s.until(() => s.free, 'free').catch(() => {}); on.text('x\nDONE'); return ok; } if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' }), J('Two', { kind: 'find', after: ['One'] })] }); on.text('ok'); return ok; }, { jobs: 'auto' });
  await s.engine.refresh(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.until(() => s.board()?.jobs[0]?.work && !s.engine.state().busy.includes(id), 'job'); await s.engine.board('sp1', 'here', id, ['J1', 'J2']); s.free = true; await s.idle(); await s.idle();
  assert.deepEqual(s.board().jobs.map(j => j.st), ['dropped', 'dropped']); assert.equal(s.runs.filter(isJob).length, 1); assert.match(s.runs.at(-1).text, /Do it here yourself/); s.end();
});
test('jobs turned off: no chat has the tool, and a gone chat starts nothing more', async () => {
  let had; const s = setup(async (r, on) => { had = await names(r); on.text('ok'); return ok; }, { jobs: 'off' }); await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: 'build it' }); await s.idle(); assert.ok(!had.includes('board')); s.end();
  const b = setup(async (r, on) => { if (isJob(r)) { await b.until(() => b.free, 'free'); on.text('x\nDONE'); return ok; } if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' }), J('Two', { kind: 'find', after: ['One'] })] }); on.text('ok'); return ok; }, { jobs: 'auto' });
  await b.engine.refresh(); const id = await b.engine.send({ ai: 'claude', text: 'build it' }); await b.until(() => b.board()?.jobs[0]?.work && !b.engine.state().busy.includes(id), 'job'); b.engine.remove(id); b.free = true; await b.idle(); await b.idle(); assert.equal(b.runs.filter(isJob).length, 1); b.end();
});
test('what every chat carries for jobs stays small', () => {
  const { JOBS, TOOL2 } = require('../src/board'); const n = (JOBS + JSON.stringify(TOOL2(['self', 'chatgpt', 'gemini', 'opencode'], ['find', 'ideas', 'check', 'write', 'code', 'hard', 'bulk'], 'ask'))).length; assert.ok(n < 1500, `${n} characters`);
});
test('work in steps is seen as such, small things are not', () => {
  const { chain } = require('../src/spark'); assert.equal(chain('Write my essay on tides for BIO 204. First find good sources, then make an outline, and finally write the draft in a file.')?.id, 'chain');
  for (const t of ['Fix the typo in the title, then run the tests again, it should be quick and easy to do, and tell me', 'What is osmosis, and then after that what about active transport in cells and in plants and such things?', 'Write my essay. First sources, then an outline, then the draft, but do it yourself, without helpers please.']) assert.equal(chain(t), null, t);
});
test('full permissions never answer the card for you, and jobs that cannot work move nothing', async () => {
  let got = ''; const s = setup(async (r, on) => { if (offer(r)) got = await said(r, 'board', { do: 'add', jobs: s.make }); on.text('ok'); return ok; }, { answer: null }); s.make = [J('One')]; await s.engine.refresh();
  const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.until(() => s.engine.state().asks.length, 'the card'); s.engine.settings({ ...s.engine.state().settings, edits: 'full' }); await new Promise(r => setTimeout(r, 60)); assert.equal(s.engine.state().asks.length, 1); assert.equal(s.board()?.jobs.length || 0, 0);
  s.engine.answer(s.engine.state().asks[0].id, { ok: false }); await s.idle(); assert.match(got, /done here/);
  s.make = [J('One', { files: ['C:/x'] })]; const un = await s.engine.send({ ai: 'claude', text: 'build it' }); await s.idle(); assert.match(got, /relative to the working folder/); assert.equal(s.store.get('work:' + un).sp, ''); assert.ok(id); s.end();
});
test('reports reach somebody when an answer fails, a chat moves, or the coordinator was off', async () => {
  let fail = false; const told = []; const s = setup(async (r, on) => {
    if (isJob(r)) { on.text('Fine.\nDONE'); return ok; } if (/job_reports/.test(r.text)) { if (fail) return { ok: false, error: 'It broke' }; told.push(r.text.match(/## (J\d)/)[1]); } else if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' })] }); on.text('ok'); return ok;
  }, { coord: { self: false } });
  await s.engine.refresh(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle(); assert.equal(s.board().leads[id].paused, 'off'); assert.deepEqual(told, []);
  fail = true; await s.engine.send({ id, ai: 'claude', text: 'and?' }); await s.idle(); assert.equal(s.job('J1').told, false, 'not lost'); fail = false; await s.engine.send({ id, ai: 'claude', text: 'and now?' }); await s.idle(); assert.deepEqual(told, ['J1']); s.end();
  const b = setup(async (r, on) => { if (isJob(r)) { await b.until(() => b.go, 'go'); on.text('Fine.\nDONE'); return ok; } if (/job_reports/.test(r.text)) told.push('b'); else if (offer(r)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' })] }); on.text('ok'); return ok; });
  await b.engine.refresh(); const x = await b.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await b.until(() => b.board()?.jobs.length && !b.engine.state().busy.includes(x), 'job'); const set = on => b.engine.settings({ ...b.engine.state().settings, spaces: [{ id: 'sp1', name: 'Course', icon: 'book', h: 1, coord: { on } }] });
  set(false); b.go = true; await b.idle(); assert.ok(!told.includes('b')); set(true); await b.until(() => told.includes('b'), 'the report'); await b.idle(); assert.equal(told.filter(y => y === 'b').length, 1); b.end();
});
test('a report in an answer that never came goes on to the coordinator when its chat is moved or deleted', async () => {
  for (const how of ['move', 'delete']) {
    let hang = false, go = false; const told = []; const s = setup(async (r, on) => {
      if (isJob(r)) { on.text('Fine.\nDONE'); return ok; } if (/job_reports/.test(r.text)) { if (hang) { hang = false; await s.until(() => go, 'go'); return { ok: false, error: 'It broke' }; } told.push(r.text); } else if (offer(r) && !/hello/.test(r.text)) await said(r, 'board', { do: 'add', jobs: [J('One', { kind: 'find' })] }); on.text('ok'); return ok;
    }, { coord: { self: false } });
    await s.engine.refresh(); const lead = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'hello', lead: true }); await s.idle(); const id = await s.engine.send({ sp: 'sp1', ai: 'claude', text: 'build it' }); await s.idle(); await s.idle(); assert.equal(s.board().leads[id].paused, 'off');
    hang = true; await s.engine.send({ id, ai: 'claude', text: 'and?' }); await s.until(() => s.job('J1').told, 'given'); if (how === 'move') await s.engine.edit(id, { sp: '' }); else s.engine.remove(id); assert.equal(s.job('J1').told, false, how); go = true; await s.idle();
    await s.engine.send({ id: lead, ai: 'claude', text: 'how is it?' }); await s.idle(); assert.equal(told.filter(x => /how is it\?/.test(x)).length, 1, how); s.end();
  }
});
