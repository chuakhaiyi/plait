// Who does what, when a chat is compacted, and that the AIs' programs are found, installed and kept up to date.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const route = require('../src/route'), { spark } = require('../src/spark'), fold = require('../src/fold'), { catchUp, gist, point } = require('../src/handoff'), find = require('../src/find'), { createUpkeep } = require('../src/upkeep'), programs = require('../src/programs'), restore = require('../src/restore');
const custom = require('../src/custom'), { createEngine, DEFAULTS } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');

const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' }, temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plait-l-'));
function setup(script, emit = () => {}) {
  const dir = temp(), store = createStore(path.join(dir, 't.db')), runs = [], asked = [];
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { const c = { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; return script(r, on, runs.length); }, close() {} }; return c; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { emit(t, d); if (t === 'asks') d.forEach(a => { asked.push(a); engine.answer(a.id, { ok: true, always: true }); }); } });
  return { store, runs, asked, engine, one: () => store.get('work:' + engine.state().works[0].id), idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
const callHub = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result; };

test('a message that several heads do better is seen, a small one is left alone', () => {
  const of = t => spark(t)?.id;
  for (const [t, id] of [['Find me five peer reviewed sources on sleep and memory', 'find'], ['Do a literature review about coral bleaching', 'find'], ['Give me some ideas for a science fair project', 'ideas'], ['Can you fact-check this paragraph about the French revolution?', 'check'], ['What are the pros and cons of SQLite for a small shop?', 'choose'], ['Rename this setting across the whole codebase and fix what breaks', 'wide'],
    ['I want the sign in to be easy, please look into why it fails on a clean computer today.\n\nAlso, I want you to add a page that shows how much is left of every plan and make it pretty.\n\nThen can you change how chats are imported, because it does not work for my friend at all.', 'big'],
    ['Make the multi-part thread hint stronger so AIs delegate more reliably\nHave a fresh review thread check all these changes\nAfter all is done, build and publish these changes as 1.17.0', 'big'],
    ['Add a copy button to blockquotes and handoff prompts so they are easy to grab. Also, fix the jump to newest button inside threads so it matches the main chat. Separately, track OpenCode in upkeep and display it under About.', 'big']]) assert.equal(of(t), id, t);
  for (const t of ['hi', 'Thanks, that works', 'What is a mitochondrion?', 'Fix the typo in line 3', 'Just give me one idea for a title', 'Rewrite this paragraph so that it sounds friendlier', 'Find sources on sleep, but do it yourself', 'Explain how photosynthesis works for my exam', '/compare which source is best for this essay', 'Continue where you stopped', 'Why does this function return undefined?',
    'I have no idea about this error message in the terminal.',
    'Current stack overview:\n- React 19 on the frontend with custom CSS\n- Electron 45 desktop runtime for Windows\n- SQLite 3 local storage database\n- Node 22 LTS runtime with native tests\n- Bundled NSIS installer via 7-Zip compression',
    'When I open the settings window and click on the About tab, I think it should\nalso show the version of OpenCode that Plait installed because I want to know\nif it needs an update or if it is pinned to an older version right now.']) assert.equal(of(t), undefined, t);
  assert.equal(spark('Find me five sources on sleep and memory', 'off'), null);
  const two = 'Add a copy button to blockquotes and handoff prompts in reading.js.\n\nAlso, track OpenCode in upkeep.js and list it under About in settings.js.';
  assert.equal(spark(two, 'auto'), null);
  assert.equal(spark(two, 'more')?.id, 'big');
  const big = spark('Extract the shared ACP v1 session core into src/acp.js and migrate opencode.\nTrack opencode pinned to OPENCODE in src/upkeep.js and About.\nRun the unit tests and add tests covering the kill-switch.');
  assert.equal(big?.id, 'big');
  assert.match(big.text, /in parallel with run_agents before you start/);
  assert.match(big.text, /disjoint files/);
});
test('other languages are understood too, and small messages in them stay without a hint', () => {
  // Written by two other AIs that did not know the word lists. The numbers are floors, not aims.
  const { chain } = require('../src/spark'), want = { find: 'find', ideas: 'ideas', compare: 'choose', check: 'check' }, n = {}; for (const f of ['languages', 'languages2']) for (const x of Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, f + '.json'), 'utf8')))) for (const [k, L] of Object.entries(x)) for (const t of L) { const c = n[k] ||= { all: 0, hit: 0 }; c.all++; if (k === 'small' ? chain(t) || spark(t) : k === 'steps' ? chain(t) : spark(t)?.id === want[k]) c.hit++; }
  const part = k => n[k].hit / n[k].all; assert.ok(n.small.hit <= 4, `${n.small.hit} small ones`); for (const [k, least] of [['steps', .75], ['find', .85], ['ideas', .75], ['compare', .8], ['check', .7]]) assert.ok(part(k) >= least, `${k} ${part(k)}`);
  const { gist: short } = require('../src/handoff'), long = 'Ini teks biasa tentang cuaca hari ini. '.repeat(12); assert.match(short(long + 'Jangan ubah fail tajuk. ' + long, 200), /Jangan ubah/); assert.equal(route.guess('请帮我查找参考文献'), 'find');
});
test('parts are spread over the AIs where other heads are the point, and kept with able ones otherwise', () => {
  const can = [{ ai: 'claude', web: true, model: l => 'c-' + l }, { ai: 'chatgpt', web: true, model: l => 'g-' + l }, { ai: 'x', web: false, model: l => 'x-' + l }], batch = (kind, n, c = can, rows = []) => { const taken = {}; return Array.from({ length: n }, () => { const p = route.pick({ kind, can: c, lead: 'claude', taken, rows }); taken[p.ai] = (taken[p.ai] || 0) + 1; return p.ai; }); };
  assert.equal(new Set(batch('ideas', 3)).size, 3); assert.ok(!batch('find', 6).includes('x'), 'it cannot search'); assert.notEqual(batch('check', 1)[0], 'claude', 'someone else checks');
  assert.equal(batch('code', 1)[0], 'claude'); assert.ok(!batch('ideas', 4, can.map(c => c.ai === 'chatgpt' ? { ...c, left: 2 } : c)).slice(0, 3).includes('chatgpt'), 'almost used up');
});
test('a level goes up only when the model was the problem, and down after good results', () => {
  const row = (l, x) => ({ k: 'code', a: 'claude', l, m: 'm-' + l, ...x }), m = l => 'm-' + l, at = (rows, asked) => route.levelFor(rows, 'code', 'claude', asked, m);
  assert.equal(at([]), 'standard'); assert.equal(at([row('standard', { ok: false, why: 'model' })]), 'heavy'); assert.equal(at([row('standard', { ok: false, why: 'env' }), row('standard', { ok: false, why: 'brief' })]), 'standard');
  const good = Array.from({ length: 4 }, () => row('standard', { ok: true })); assert.equal(at(good), 'light'); assert.equal(at([...good, row('light', { ok: false, why: 'model' })]), 'standard'); assert.equal(at(good, 'heavy'), 'heavy'); assert.equal(route.levelFor([], 'hard', 'claude', '', m), 'heavy');
  assert.deepEqual([route.verdict({ report: 'x\nDONE' }).ok, route.verdict({ report: 'x\nBLOCKED: no file' }).why, route.verdict({ error: 'Claude stopped without a report.' }).why, route.verdict({ error: 'x', limit: true }).why], [true, 'brief', 'model', 'env']);
});
test('threads may be left to Plait: it chooses who, and remembers how it went', async () => {
  const s = setup(async (r, on, n) => { if (r.consult) { on.text('Found it.\nDONE'); return ok; } on.session('s'); on.text('Lead'); if (n === 1) { const x = await callHub(r, 'run_agents', { tasks: [{ title: 'A', brief: 'Look for a', kind: 'find' }, { title: 'B', brief: 'Look for b', kind: 'find' }] }); on.text(x.content[0].text); } return ok; });
  await s.engine.refresh(); await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); const T = s.one().segs[0].m.filter(m => m.th); assert.equal(T.length, 2); assert.equal(new Set(T.map(t => t.ai)).size, 2); assert.ok(T.every(t => t.kind === 'find' && t.level === 'standard'));
  assert.equal(s.store.get('routes').length, 2); assert.ok(s.store.get('routes').every(r => r.ok)); assert.equal(s.asked[0].canAlways, true); s.end();
});

test('Plait compacts early enough, per AI, later while warm than after a rest, and below each AI’s own point', () => {
  const big = { size: 1e6, base: 20000 }, claude1M = { ...big, ai: 'claude' };
  // Claude 1M compacts around 330k (or 90% of its own trigger when lower); other AIs and smaller Claude windows keep 50% / max 200k.
  assert.equal(fold.point('auto', claude1M), 330000);
  assert.equal(fold.point('auto', { ...claude1M, auto: 367000 }), 330000);
  assert.equal(fold.point('auto', { ...claude1M, auto: 300000 }), 270000);
  assert.equal(fold.point('auto', { size: 200000, base: 20000, ai: 'claude', auto: 167000 }), 100000);
  assert.equal(fold.point('auto', { ...big, ai: 'chatgpt' }), 200000);
  assert.equal(fold.point('auto', { ...big, ai: 'gemini' }), 200000);
  assert.equal(fold.point('auto', big), 200000);
  // After an hour's rest, every AI (including Claude 1M) compacts at 35%, max 100k.
  assert.equal(fold.point('auto', claude1M, true), 100000);
  assert.equal(fold.point('auto', big, true), 100000);
  assert.equal(fold.point('auto', { size: 200000, base: 20000, ai: 'claude' }, true), 70000);
  // Upper limit: 85% of window, or 95% of the AI's own trigger when known. Older saved numbers clamp to the limit.
  assert.equal(fold.ceiling({ size: 1e6, auto: 367000 }), 348650);
  assert.equal(fold.point(400000, { ...claude1M, auto: 367000 }), 348650);
  assert.equal(fold.ceiling({ size: 1e6, auto: 967000 }), 850000);
  assert.equal(fold.ceiling({ size: 1e6 }), 850000);
  assert.equal(fold.point(900000, { ...big, ai: 'gemini' }), 850000);
  assert.equal(fold.point('off', claude1M), 0);
  assert.equal(fold.point(150000, big), 150000);
  assert.ok(fold.point(150000, { size: 32000, base: 5000 }) <= 27200, 'never above what fits');
  assert.ok(fold.point('auto', { size: 16000, base: 9000 }) >= 13000, 'its instructions alone are not a long chat');
  assert.equal(fold.due('auto', { ...big, used: 150000, at: 1 }, 1e9), true);
  assert.equal(fold.due('auto', { ...big, used: 150000, at: 1e9 }, 1e9), false);
  assert.equal(fold.due('auto', { ...claude1M, auto: 367000, used: 250000, at: 1e9 }, 1e9), false);
  assert.equal(fold.due('auto', { ...claude1M, auto: 367000, used: 330000, at: 1e9 }, 1e9), true);
});
test('effective compact mode respects the main switch, per-AI knots, legacy numbers, provider removal and backups', async () => {
  assert.equal(fold.modeOf({ compact: 'auto', compactOf: { claude: 280000, chatgpt: 'off' } }, 'claude'), 280000);
  assert.equal(fold.modeOf({ compact: 'auto', compactOf: { claude: 280000, chatgpt: 'off' } }, 'chatgpt'), 'off');
  assert.equal(fold.modeOf({ compact: 'auto', compactOf: { claude: 280000, chatgpt: 'off' } }, 'gemini'), 'auto');
  assert.equal(fold.modeOf({ compact: 'off', compactOf: { claude: 280000 } }, 'claude'), 'off');
  assert.equal(fold.modeOf({ compact: 150000, compactOf: { claude: 280000 } }, 'claude'), 280000);
  assert.equal(fold.modeOf({ compact: 150000, compactOf: { claude: 280000 } }, 'chatgpt'), 150000);
  // Backup restore keeps valid compact (including numeric) and compactOf entries, and drops bad ones.
  const kept = restore.settingsFrom({ compact: 180000, compactOf: { claude: 290000, chatgpt: 'off', gemini: 'auto', bad: -5, evil: 'nope', '../x': 100000 } }, DEFAULTS);
  assert.equal(kept.compact, 180000);
  assert.deepEqual(kept.compactOf, { claude: 290000, chatgpt: 'off', gemini: 'auto' });
  // Engine context() and dropProvider() use effective modes, upper limit, and clean up removed custom AIs.
  const s = setup((r, on) => { on.session('s1'); on.context({ used: 50000, size: 1e6, ...(r.ai === 'claude' && { auto: 367000 }) }); on.text('ok'); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'hi' }); await s.idle();
  assert.equal(s.engine.context(id, 'claude').auto, 330000);
  assert.equal(s.engine.context(id, 'claude').top, 348650);
  assert.equal(s.engine.context('', 'gemini').auto, 200000);
  assert.equal(s.engine.context('', 'gemini').top, 0);
  s.store.set('sizes', { gemini: 1e6, claude: 1e6 });
  assert.equal(s.engine.context('', 'claude').auto, 330000);
  assert.equal(s.engine.context('', 'gemini').auto, 200000);
  assert.equal(s.engine.context('', 'gemini').top, 850000);
  // Older saved number above Claude's real trigger clamps to 348650.
  s.engine.settings({ compact: 'auto', compactOf: { claude: 400000, chatgpt: 'off' } });
  assert.equal(s.engine.context(id, 'claude').fold, 348650);
  assert.equal(s.engine.context(id, 'claude').top, 348650);
  assert.equal(s.engine.context(id, 'chatgpt').mode, 'off');
  assert.equal(s.engine.context(id, 'chatgpt').fold, 0);
  // Main switch off turns Claude off without losing its knot in compactOf.
  s.engine.settings({ compact: 'off' });
  assert.equal(s.engine.context(id, 'claude').mode, 'off');
  assert.equal(s.engine.context(id, 'claude').fold, 0);
  s.engine.settings({ compact: 'auto' });
  assert.equal(s.engine.context(id, 'claude').mode, 400000);
  assert.equal(s.engine.context(id, 'claude').fold, 348650);
  // Removing a custom AI drops its entry from compactOf.
  const cid = s.engine.addProvider({ name: 'Local', url: 'http://127.0.0.1:11434/v1', hue: 120 });
  s.engine.settings({ compactOf: { ...s.engine.state().settings.compactOf, [cid]: 120000 } });
  assert.equal(s.engine.state().settings.compactOf[cid], 120000);
  s.engine.dropProvider(cid);
  assert.equal(s.engine.state().settings.compactOf[cid], undefined);
  assert.equal(s.engine.state().settings.compactOf.claude, 400000);
  s.end();
});
test('a long chat goes on from notes in a new session, older messages can be read by number, and compactions are measured', async () => {
  let used = 5000; const news = [], s = setup(async (r, on, n) => { on.session(r.session || 's' + n); on.context({ used, size: 200000 }); if (/^look up/m.test(r.text)) on.text((await callHub(r, 'read_work', { id: '#1' })).content[0].text); else on.text('Answer ' + n); return { ok: true, tokens: { in: 100 * n, cached: 0, out: 10 * n }, model: 'claude-test' }; }, (t, d) => { if (t === 'context') news.push(d); });
  const id = await s.engine.send({ ai: 'claude', text: 'Always write in British English.' }), go = async text => { await s.engine.send({ id, ai: 'claude', text }); await s.idle(); }; await s.idle();
  assert.equal(s.engine.context(id, 'claude').used, 5000); used = 130000; await go('more'); assert.equal(s.runs[1].session, 's1'); assert.equal(s.engine.context(id, 'claude').fold, 100000);
  used = 6000; await go('look up the first'); assert.equal(s.runs[2].session, undefined); assert.match(s.runs[2].text, /British English/); const w = s.one(), f = w.segs[0].m.find(m => m.r === 'fold'); assert.equal(f.from, 130000); assert.ok(f.to < 10000); assert.match(w.segs[0].m.at(-1).t, /User: Always write in British English/);
  await go('and on'); assert.equal(s.runs[3].session, 's3'); assert.ok(!/earlier_conversation/.test(s.runs[3].text)); const c = s.engine.context(id, 'claude'); assert.equal(c.folds.length, 1); assert.equal(c.folds[0].why, 'auto');
  const h = s.engine.compact(id, 'claude'); assert.ok(h.to <= h.from); assert.equal(s.engine.context(id, 'claude').folds.at(-1).why, 'hand'); assert.throws(() => s.engine.compact(id, 'claude'), /holds nothing/); await go('after'); assert.equal(s.runs[4].session, undefined); assert.match(s.runs[4].text, /British English/);
  const log = s.store.get('foldLog'); assert.equal(log.length, 2);
  assert.equal(log[0].ai, 'claude'); assert.equal(log[0].model, 'claude-test'); assert.equal(log[0].window, 200000); assert.equal(log[0].why, 'auto'); assert.equal(log[0].from, 130000); assert.deepEqual(log[0].before, [110, 220]); assert.deepEqual(log[0].after, [330, 440]); assert.equal(log[0].lookups, 1);
  assert.equal(log[1].why, 'hand'); assert.deepEqual(log[1].after, [550]); assert.doesNotMatch(JSON.stringify(log), /British English/);
  await new Promise(r => setTimeout(r, 450)); assert.ok(news.length); s.end();
});
test('when its own program shortened the chat, what you asked for goes along once more', async () => {
  const s = setup((r, on, n) => { on.session('s1'); if (n === 2) { on.context({ own: true, from: 90000 }); on.context({ used: 20000, size: 1e6 }); } else on.context({ used: 90000, size: 1e6 }); on.text('a' + n); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'Never use tables.' }); await s.idle(); for (const t of ['two', 'three', 'four']) { await s.engine.send({ id, ai: 'claude', text: t }); await s.idle(); }
  assert.equal(s.runs[2].session, 's1'); assert.match(s.runs[2].text, /Never use tables/); assert.ok(!/Never use tables/.test(s.runs[3].text)); assert.equal(s.engine.context(id, 'claude').folds[0].why, 'own'); s.end();
});
test('notes keep what was asked and ruled out, and leave out chatter', () => {
  const m = []; for (let i = 0; i < 60; i++) m.push({ r: 'you', t: i % 5 ? 'yes' : `Topic ${i}. ${'Some words about it. '.repeat(20)}You must never touch file-${i}.txt.` }, { r: 'ai', t: 'Let me look at that.' }, { r: 'tool', name: 'Bash', t: 'x' + i, ok: false, out: 'boom ' + i }, { r: 'ai', t: `Result ${i} is ready. ${'It went well and here is why. '.repeat(30)}` });
  const w = { t: 'Long', files: [], sessions: {}, segs: [{ ai: 'claude', m }] }, c = catchUp(w, 'chatgpt', Infinity, 16000, { ask: 'What about file-5.txt?', look: true });
  assert.ok(c.text.length < 17500, String(c.text.length)); const kept = [...Array(12).keys()].filter(i => c.text.includes(`never touch file-${i * 5}.txt`)).length; assert.ok(kept >= 11, String(kept)); assert.ok(!/User: yes/.test(c.text.split('(The newest')[0])); assert.ok(!/boom 3\b/.test(c.text)); assert.match(c.text, /read_work/);
  assert.equal(catchUp(w, 'chatgpt', Infinity, 16000).text, catchUp(w, 'chatgpt', Infinity, 16000).text); assert.match(gist(`First thing. ${'Filler here. '.repeat(50)}Do not delete it. ${'Filler there. '.repeat(50)}Last thing.`, 120), /First thing\. .*Do not delete it\..*Last thing\./); assert.ok(!/Let me/.test(point('Let me check.\n\nThe cause is the cache.', 200)));
});

test('Codex is found by its real name, never by a helper program beside it', () => {
  const dir = temp(), put = f => fs.writeFileSync(path.join(dir, f), ''); for (const f of ['codex-code-mode-host.exe', 'codex-command-runner.exe', 'codex-windows-sandbox-setup.exe']) put(f); assert.equal(find.codexIn(dir), undefined);
  put('codex-x86_64-pc-windows-msvc.exe'); assert.equal(path.basename(find.codexIn(dir)), 'codex-x86_64-pc-windows-msvc.exe'); fs.writeFileSync(path.join(dir, 'codex-package.json'), JSON.stringify({ entrypoint: '..\\evil.exe' })); assert.equal(path.basename(find.codexIn(dir)), 'codex-x86_64-pc-windows-msvc.exe'); fs.rmSync(dir, { recursive: true });
});
test('an installation is believed only when the program starts, and the next way is tried', async () => {
  const tried = []; const ways = [['one', async () => { tried.push(1); throw new Error('no network'); }], ['two', async () => { tried.push(2); return 'odd'; }]], was = find.find;
  const env = { PATH: process.env.PATH, LOCALAPPDATA: process.env.LOCALAPPDATA, USERPROFILE: process.env.USERPROFILE, APPDATA: process.env.APPDATA, ProgramFiles: process.env.ProgramFiles }, dir = temp(); try { Object.assign(process.env, { PATH: dir, LOCALAPPDATA: dir, USERPROFILE: dir, APPDATA: dir, ProgramFiles: dir }); await assert.rejects(programs.install('gemini', undefined, { ways }), /Antigravity CLI could not be installed\. one: no network two: odd/); } finally { Object.assign(process.env, env); fs.rmSync(dir, { recursive: true }); } assert.deepEqual(tried, [1, 2]); assert.equal(find.find, was);
});
test('the programs update while nothing uses them, and a broken one is put right', async () => {
  let v = '1.0.0', broken = false, idle = false, inUse = true, now = 1e9; const did = [], did2 = [], P = { has: a => a === 'chatgpt' ? ['C:\\x\\codex.exe'] : null, starts: async () => broken ? { ok: false } : { ok: true, say: 'codex-cli ' + v }, run: async (c, a) => { did.push(a[0]); broken = true; return { code: 1, out: 'locked' }; }, install: async (a, _, o) => { did.push('repair ' + o.anew); broken = false; v = '1.2.0'; } };
  const u = createUpkeep({ programs: P, get: async () => ({ ok: true, json: async () => ({ version: '1.2.0' }) }), idle: (a, peek) => peek || idle, on: () => true, tell() {}, alive: async () => inUse, clock: () => now, settle: 0, freed: () => did2.push(1) });
  await u.tick(); assert.deepEqual(did, [], 'not right after the start'); now += 4 * 60000; await u.tick(); assert.equal(u.now().chatgpt.state, 'waiting'); idle = true; await u.tick(); assert.equal(u.now().chatgpt.state, 'waiting', 'open in a terminal'); inUse = false;
  await u.tick(); assert.deepEqual(did, ['update', 'repair true']); assert.equal(u.now().chatgpt.version, '1.2.0'); assert.equal(u.now().chatgpt.state, 'latest'); assert.equal(u.now().chatgpt.was, '1.0.0'); await u.tick(); assert.equal(did.length, 2, 'once a day'); assert.equal(did2.length, 2, 'what was held is let go again');
});
test('a new first number waits for Plait', async () => {
  const did = [], u = createUpkeep({ programs: { has: a => a === 'claude' ? ['claude'] : null, starts: async () => ({ ok: true, say: '2.1.0' }), run: async () => { did.push(1); return { code: 0, out: '' }; } }, get: async () => ({ ok: true, json: async () => ({ version: '3.0.0' }) }), idle: () => true, on: () => true, tell() {} });
  await u.check(); assert.equal(u.now().claude.state, 'held'); assert.equal(did.length, 0);
});
test('pinned programs like OpenCode report version and pinned state without self-updating', async () => {
  const did = []; let ok = true, ver = find.OPENCODE;
  const u = createUpkeep({ programs: { has: a => a === 'opencode' ? ['C:\\plait\\opencode.exe'] : null, starts: async () => ok ? { ok: true, say: 'opencode ' + ver } : { ok: false }, run: async () => { did.push('run'); return { code: 0, out: '' }; }, install: async () => { did.push('install'); } }, get: async () => { did.push('get'); return { ok: true, json: async () => ({ version: '2.0.0' }) }; }, idle: () => true, on: () => true, tell() {} });
  await u.check('opencode');
  assert.equal(u.now().opencode.state, 'pinned');
  assert.equal(u.now().opencode.version, find.OPENCODE);
  assert.equal(u.now().opencode.pinned, find.OPENCODE);
  assert.deepEqual(did, []);
  ver = '2.1.0';
  await u.check('opencode');
  assert.equal(u.now().opencode.state, 'error');
  assert.match(u.now().opencode.error, /not supported yet/);
  ok = false;
  await u.check('opencode');
  assert.equal(u.now().opencode.state, 'error');
  assert.match(u.now().opencode.error, /Repair/);
});
test('engine.idle matches kind-backed custom providers by their program kind', async () => {
  let release;
  const s = setup(async (r, on) => {
    on.text('hi');
    if (r.text.includes('hold')) await new Promise(go => { release = go; });
    return ok;
  });
  const ocId = s.engine.addProvider({ name: 'OpenCode', kind: 'opencode', hue: 145 });
  await s.engine.refresh(ocId);
  assert.equal(s.engine.idle('opencode', true), true);
  const p = s.engine.send({ ai: ocId, text: 'hold please' });
  while (!release) await new Promise(r => setTimeout(r, 10));
  assert.equal(s.engine.idle('opencode', true), false);
  assert.equal(s.engine.idle('opencode'), false);
  release();
  await p; await s.idle();
  assert.equal(s.engine.idle('opencode'), true);
  s.end();
});
test('a long message that is shortened says how to read the rest', () => {
  const w = { t: 'x', files: [], sessions: {}, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'Row. '.repeat(9000) }, { r: 'ai', t: 'ok' }] }] };
  assert.match(catchUp(w, 'x', Infinity, 16000, { look: true }).text, /left out here\. To read them: read_work with id "#1", and find/); assert.ok(!/read_work/.test(catchUp(w, 'x', Infinity, 16000).text));
});
test('stop during text(session) does not start the turn', async () => {
  let release, turned = 0;
  const dir = temp(), store = createStore(path.join(dir, 't.db'));
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect: () => ({ dead: true, turn: async () => { turned++; return ok; }, close() {} }) };
  const createVault = () => ({ brief: () => new Promise(go => { release = go; }), update: async () => ({}), touch: async () => 0, notes: async () => [], close() {} });
  const engine = createEngine({ store, ais, custom, createHub, createVault, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit() {} });
  engine.settings({ spaces: [{ id: 'sp1', name: 'Test', folder: path.join(dir, 'sp') }] });
  const id = await engine.send({ sp: 'sp1', ai: 'claude', text: 'hello' });
  for (let i = 0; !release && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  assert.ok(release, 'entered vault.brief inside text(session)');
  assert.equal(turned, 0);
  engine.stop(id);
  release(null);
  for (let i = 0; engine.state().busy.length && i < 500; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(turned, 0, 'c.turn must not run after stop during text(session)');
  engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});
test('catchUp summarizes long chats in linear time with identical output', () => {
  const { flat, line, cut, NAME } = require('../src/lib');
  const oldTold = (w, max) => {
    const had = flat(w), EMPTY = t => t.length < 60 && !/\b(don['’]?t|not|never|only|instead)\b/i.test(t) && /^(?:\/?\w+[.!]? ?)?(?:yes|yep|yeah|ok(?:ay)?|sure|approved?|go(?: ahead)?|continue|please|thanks?|thank you|done|no|next|afterwards|after|something went wrong|publish|do it)\b/i.test(t.trim());
    let all = had.map((m, i) => ({ i, m, t: line(m, 0, had, 0) })).filter(x => x.t), from = 0;
    if (all.reduce((n, x) => n + x.t.length + 2, 0) > max * .75) {
      let end = false, newest = true; const out = [];
      for (const x of [...all].reverse()) { if (x.m.r === 'you') { newest = newest && !end; end = false; out.push(x); continue; } if (x.m.r === 'ai' && x.m.t) { if (end && x.m.t.length < 700 && !x.m.cut) continue; end = true; } else if (end && !newest && ['tool', 'check'].includes(x.m.r)) continue; out.push(x); }
      all = out.reverse();
      all.forEach((x, k) => { x.t = cut(x.t, Math.floor(max * (k >= all.length - 2 ? .34 : x.m.r === 'you' ? .2 : .1))); });
      const room = max * .48, step = room / 4, total = all.reduce((n, x) => n + x.t.length + 2, 0), drop = total > room ? Math.ceil((total - room) / step) * step : 0;
      for (let at = 0; at < drop && from < all.length - 1; from++) at += all[from].t.length + 2;
    }
    const old = all.slice(0, from), told = [];
    if (old.length) {
      const L = old.flatMap((x, k) => x.m.r === 'you' ? (k && EMPTY(x.m.t) ? [] : [{ i: x.i, w: 5 + Math.min(4, x.m.t.length / 150), t: `User: ${gist(x.m.t, Math.min(k ? 700 : 1300, max * .5))}`, short: `User: ${gist(x.m.t, 240)}` }]) : x.m.r === 'ai' && x.m.t && !old.slice(k + 1).some(y => y.m.r === 'ai' && !old.slice(k + 1, old.indexOf(y)).some(z => z.m.r === 'you')) ? [{ i: x.i, w: 2, t: `${NAME[x.m.ai]}, in short: ${point(x.m.t, 260)}` }] : []);
      let room = max * .36; const n = L.length, first = L.find(x => x.w >= 5), take = (x, t) => { told.push({ i: x.i, t }); room -= t.length + 8; x.in = true; }; if (first) take(first, first.t);
      for (const x of L.map((x, k) => ({ x, v: x.w * (.3 + .7 * 2 ** ((k - n) / 12)) / Math.sqrt(60 + x.t.length) })).sort((a, b) => b.v - a.v).map(y => y.x)) if (!x.in) { if (x.t.length + 8 <= room) take(x, x.t); else if (x.short && x.short.length + 8 <= room) take(x, x.short); }
      told.sort((a, b) => a.i - b.i);
    }
    return { from, text: told.map(x => `(#${x.i + 1}) ${x.t}`).join('\n\n') };
  };
  const pad = s => s + ' Detail sentence for length. '.repeat(28);
  const varied = {
    t: 'Varied', files: [], sessions: {}, segs: [
      { ai: 'claude', m: [
        { r: 'you', t: 'Build the sync engine and never drop user edits.' },
        { r: 'ai', t: pad('Draft 1A.') },
        { r: 'tool', name: 'Bash', t: 'npm test', ok: false, out: 'err 1' },
        { r: 'ai', t: 'Short intermediate note.' },
        { r: 'ai', t: pad('Draft 1B.') },
        { r: 'ai', t: 'Conclusion 1: sync ready.' },
        { r: 'you', t: 'yes' },
        { r: 'ai', t: pad('Cut draft 2A.'), cut: true },
        { r: 'note', t: 'User edited message.' },
        { r: 'ai', t: 'Conclusion 2: resumed cleanly.' },
        { r: 'you', t: 'Check the cache invalidation next.' },
        { r: 'ai', t: pad('Draft 3A.') },
        { r: 'aside', ai: 'gemini', q: 'Side check', t: 'Side answer' },
        { r: 'ai', t: '' },
        { r: 'you', t: 'Now summarize the architecture.' },
        { r: 'ai', t: pad('Draft 4A.') },
        { r: 'ai', t: pad('Draft 4B.') },
        { r: 'ai', t: 'Conclusion 4: architecture documented.' },
        { r: 'you', t: 'One more pass on error handling.' },
        { r: 'ai', t: pad('Draft 5A.') },
        { r: 'ai', t: 'Conclusion 5: error handling fixed.' },
      ] },
      { ai: 'gemini', m: [
        { r: 'you', t: 'Final review please.' },
        { r: 'ai', t: pad('Review draft 6A.') },
        { r: 'ai', t: 'Conclusion 6: looks good.' },
      ] },
    ],
  };
  for (const max of [3000, 4000, 5000, 6000]) {
    const ref = oldTold(varied, max);
    assert.ok(ref.from > 0 && ref.text.length > 0, `summarizes at max=${max}`);
    const gotTold = catchUp(varied, 'chatgpt', Infinity, max).text.split('\n').slice(4).join('\n').split('\n\n(The newest messages:)')[0];
    assert.equal(gotTold, ref.text, `matches old expression at max=${max}`);
  }
  const told5k = catchUp(varied, 'chatgpt', Infinity, 5000).text.split('\n\n(The newest messages:)')[0];
  assert.ok(told5k.includes('Conclusion 1: sync ready.'), 'keeps tail AI reply');
  assert.ok(!told5k.includes('Draft 1A.') && !told5k.includes('Draft 1B.') && !told5k.includes('Cut draft 2A.'), 'omits earlier AI replies in complete old turns');
  const m = [];
  for (let i = 0; i < 600; i++) {
    m.push(
      { r: 'you', t: i === 0 ? 'Start the long task and keep all conclusions.' : 'yes' },
      { r: 'ai', t: `First draft ${i} with filler text. `.repeat(25) },
      { r: 'tool', name: 'Read', t: `f${i}.js` },
      { r: 'ai', t: `Final answer ${i} for topic ${i}.` },
    );
  }
  const w = { t: 'Long', files: [], sessions: {}, segs: [{ ai: 'claude', m }] };
  const t0 = Date.now(), c = catchUp(w, 'chatgpt', Infinity, 16000);
  assert.ok(Date.now() - t0 < 2000, 'linear time on 2400 messages');
  const [olderPart, newestPart] = c.text.split('(The newest messages:)');
  const finals = [...olderPart.matchAll(/Final answer (\d+)/g)].map(x => x[1]);
  assert.ok(finals.length >= 5, 'keeps tail AI replies of old turns');
  for (const n of finals) assert.ok(!olderPart.includes(`First draft ${n} `), `omits earlier AI reply for complete turn ${n}`);
  for (const [, n] of olderPart.matchAll(/First draft (\d+) /g)) assert.ok(newestPart.includes(`Final answer ${n} `), `any draft in old must be from boundary-split turn ${n}`);
  assert.equal(c.text, catchUp(w, 'chatgpt', Infinity, 16000).text);
});
test('holds falls back to saved sizes across light/full, keeps auto across sessions, and skips Claude auto-compact while size is unknown', async () => {
  assert.equal(fold.due('auto', { ai: 'claude', used: 250000, size: 0, at: 1e9 }, 1e9), false);
  assert.equal(fold.due('auto', { ai: 'claude:light', used: 250000, size: 0, at: 1 }, 1e9), false);
  assert.equal(fold.due(150000, { ai: 'claude', used: 200000, size: 0, at: 1e9 }, 1e9), true);
  assert.equal(fold.due('auto', { ai: 'claude', used: 250000, size: 1e6, at: 1e9 }, 1e9), false);
  assert.equal(fold.due('auto', { ai: 'claude', used: 330000, size: 1e6, at: 1e9 }, 1e9), true);
  const s1 = setup((r, on, n) => { on.session(r.session || 's' + n); on.context({ used: 250000 }); on.text('ok ' + n); return ok; });
  const id1 = await s1.engine.send({ ai: 'claude', text: 'first' }); await s1.idle();
  await s1.engine.send({ id: id1, ai: 'claude', text: 'second' }); await s1.idle();
  assert.equal(s1.runs[1].session, 's1', 'Claude must not auto-compact while size is unknown');
  assert.ok(!s1.one().segs[0].m.some(m => m.r === 'fold'));
  s1.end();
  let ctx = { used: 50000, auto: 367000 };
  const s2 = setup((r, on, n) => { on.session(n === 1 ? 's1' : 's' + n); on.context(ctx); on.text('ok ' + n); return ok; });
  s2.store.set('sizes', { claude: 1e6 });
  const id2 = await s2.engine.send({ ai: 'claude', text: 'one' }); await s2.idle();
  const c1 = s2.engine.context(id2, 'claude');
  assert.equal(c1.size, 1e6, 'falls back to sizes[ai] for claude:light');
  assert.equal(c1.own, 367000);
  assert.equal(c1.auto, 330000);
  ctx = { used: 60000 };
  await s2.engine.send({ id: id2, ai: 'claude', text: 'two' }); await s2.idle();
  const c2 = s2.engine.context(id2, 'claude');
  assert.equal(c2.size, 1e6, 'keeps size across sid change');
  assert.equal(c2.own, 367000, 'keeps known auto across sid change');
  assert.equal(c2.top, 348650);
  s2.store.set('sizes', { 'claude:light': 1e6 });
  s2.engine.settings({ load: { claude: 'full', chatgpt: 'light', gemini: 'light' } });
  const id3 = await s2.engine.send({ ai: 'claude', text: 'full mode' }); await s2.idle();
  assert.equal(s2.engine.context(id3, 'claude').size, 1e6, 'falls back to sizes[ai:light] for full mode');
  s2.end();
});
