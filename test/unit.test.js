const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { compose, command, brief, title, register } = require('../src/lib'), { catchUp } = require('../src/handoff');
const { createEngine } = require('../src/engine'), { createHub, tools } = require('../src/hub'), { createStore } = require('../src/store');
const custom = require('../src/custom');
const { refusal, claudeWindows, codexWindows, agyWindows, geminiPermit, codexOpen, agyOpen, connect } = require('../src/ais');

const work = () => ({ t: 'Essay', files: [], sessions: {}, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'one' }, { r: 'tool', name: 'Read', t: 'x' }, { r: 'ai', t: 'two' }] }, { ai: 'chatgpt', m: [{ r: 'you', t: 'three' }, { r: 'ai', t: 'four' }] }] });

test('an AI is told only what it has not seen', () => {
  const w = work();
  assert.equal(catchUp(w, 'gemini').count, 4);
  w.sessions.claude = { id: 'x', seen: 3 };
  const c = catchUp(w, 'claude');
  assert.equal(c.count, 2); assert.match(c.text, /User: three\n\nChatGPT: four/); assert.doesNotMatch(c.text, /two/);
  w.sessions.claude.seen = 5; assert.equal(catchUp(w, 'claude').text, '');
});
test('long history keeps the newest part and says what was dropped', () => {
  const w = work(); w.segs[0].m[0].t = 'x'.repeat(90);
  const c = catchUp(w, 'gemini', Infinity, 60);
  assert.match(c.text, /four/); assert.doesNotMatch(c.text, /x{40}/); assert.match(c.text, /older messages were left out/);
  w.segs[1].m[1].t = 'y'.repeat(500); assert.equal(catchUp(w, 'gemini', Infinity, 60).count, 1);
});
test('commands', () => {
  assert.deepEqual(command('@gemini is it so?'), { cmd: 'ask', ai: 'gemini', text: 'is it so?' });
  assert.deepEqual(command('/ask ChatGPT, why'), { cmd: 'ask', ai: 'chatgpt', text: 'why' });
  assert.deepEqual(command('/compare a\nb'), { cmd: 'compare', text: 'a\nb' }); assert.deepEqual(command('/debate @gemini tea or coffee?'), { cmd: 'debate', text: 'tea or coffee?', only: ['gemini'] });
  assert.equal(command('/comparison x'), null); assert.equal(command('mail claude@x.com'), null);
  assert.ok(compose('/skill go', 'CTX').startsWith('/skill go')); assert.ok(compose('go', 'CTX').startsWith('CTX'));
  assert.equal(title('/compare which is best'), 'which is best'); assert.match(brief(work()), /Goal: one[\s\S]*Last request: three[\s\S]*Stopped at: four/);
});
test('commands know every AI the user added, by name', () => {
  register([{ id: 'x1', name: 'DeepSeek R2' }, { id: 'x2', name: 'Old', gone: true }]);
  assert.deepEqual(command('@deepseek-r2 why?'), { cmd: 'ask', ai: 'x1', text: 'why?' }); assert.equal(command('@old hi'), null); assert.equal(command('@someone hi'), null);
  assert.deepEqual(command('/compare @claude @deepseek-r2 best?'), { cmd: 'compare', text: 'best?', only: ['claude', 'x1'] });
  const t = tools([{ id: 'deepseek-r2', about: 'DeepSeek R2' }]); assert.deepEqual(t[0].inputSchema.properties.ai.enum, ['deepseek-r2']); assert.equal(tools([]).some(x => x.name === 'ask_ai'), false);
  register();
});
test('usage from each vendor becomes percent left', () => {
  assert.deepEqual(claudeWindows({ five_hour: { utilization: 41, resets_at: '2026-12-26T18:50:00Z' }, seven_day: null }), [{ name: '5 hours', left: 59, resets: Date.parse('2026-12-26T18:50:00Z') }]);
  assert.deepEqual(codexWindows({ rateLimits: { primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 5 }, secondary: null } }), [{ name: '5 hours', left: 0, resets: 5000 }]);
  assert.equal(codexWindows({ rateLimits: { primary: { usedPercent: 0, windowDurationMins: 43200 } } })[0].name, '30 days');
  assert.deepEqual(agyWindows({ command: { data: { groups: [{ name: 'Gemini Models', buckets: [{ window: 'weekly', remaining_fraction: 0.753 }] }, { name: 'Claude and GPT models', buckets: [{ window: '5h', remaining_fraction: 1 }] }] } } }), [{ name: 'Week', left: 75, resets: null }]);
});

function setup(script, more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-')), store = createStore(path.join(dir, 't.db')), runs = [], events = [], opened = [];
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { const c = { dead: !more.warm, ...(more.steer && !o.consult && { steer: (text, heard, id) => more.steer(text, heard, c, id), unsteer: more.unsteer, hold: more.hold, patient: more.patient }), async turn(text, on) { const r = { ai, ...o, text }; runs.push(r); await null; return script(r, on, runs.length); }, close() { c.dead = true; } }; opened.push(c); return c; } }, secret = {};
  const engine = createEngine({ store, ais, custom, createHub, createSync: more.sync, keys: { get: p => secret[p.id], set: (p, k) => { secret[p.id] = k; } }, data: dir, emit: (t, d) => { events.push([t, d]); if (t === 'asks') d.forEach(a => setup.onAsk?.(engine, a)); }, root: path.join(dir, 'files') });
  const idle = async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 400) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } };
  return { dir, store, runs, ais, engine, idle, opened, events, secret, one: () => { const h = engine.state().works[0]; return h && store.get('work:' + h.id); }, end: () => { engine.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const ok = { ok: true, tokens: { in: 10, cached: 0, out: 5 }, model: 'm' };

test('switching AI starts a new session with the history, switching back sends only the difference', async () => {
  const s = setup((r, on) => { on.session(r.ai + '-1'); on.text(`from ${r.ai}`); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'start' }); await s.idle();
  await s.engine.send({ id, ai: 'chatgpt', text: 'go on' }); await s.idle();
  await s.engine.send({ id, ai: 'claude', text: 'finish' }); await s.idle();
  assert.equal(s.runs[0].text, 'start');
  assert.match(s.runs[1].text, /User: start[\s\S]*Claude: from claude[\s\S]*go on$/); assert.equal(s.runs[1].session, undefined);
  assert.equal(s.runs[2].session, 'claude-1'); assert.match(s.runs[2].text, /ChatGPT: from chatgpt/); assert.doesNotMatch(s.runs[2].text, /from claude/);
  assert.deepEqual(s.one().segs.map(x => x.ai), ['claude', 'chatgpt', 'claude']);
  assert.deepEqual(s.engine.state().spent.claude, { in: 20, cached: 0, out: 10 });
  s.end();
});
test('a limit is kept on the work and the partial answer survives', async () => {
  const s = setup((r, on) => { on.text('half'); return { ok: false, error: 'limit', limit: { resets: 99 } }; });
  await s.engine.send({ ai: 'claude', text: 'start' }); await s.idle();
  assert.deepEqual(s.one().limit, { ai: 'claude', resets: 99 }); assert.equal(s.one().segs[0].m[1].t, 'half'); assert.equal(s.one().segs[0].m[1].cut, true);
  assert.match(s.engine.preview(s.one().id, 'chatgpt').brief, /Stopped at: half/); s.end();
});
test('a session the vendor deleted is rebuilt from our own record', async () => {
  const s = setup((r, on, n) => { if (n === 2) return { ok: false, error: 'No conversation found' }; on.session('s' + n); on.text('a' + n); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'start' }); await s.idle();
  await s.engine.send({ id, ai: 'claude', text: 'again' }); await s.idle();
  assert.equal(s.runs[2].session, undefined); assert.match(s.runs[2].text, /Claude: a1/); assert.equal(s.one().sessions['claude:light'].id, 's3'); assert.equal(s.one().error, undefined); s.end();
});
test('one AI can ask another through Plait, only with a yes, and a bad token gets nothing', async () => {
  let said = [];
  const rpc = async (hub, token, method, params) => { const r = await fetch(hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ id: 1, method, params }) }); if (r.status !== 200) return r.status; const t = await r.text(); return JSON.parse(t.startsWith('{') ? t : t.match(/data: (.*)/)[1]).result; };
  const s = setup(async (r, on) => {
    if (r.consult) { on.text('42'); return ok; }
    said.push(await rpc(r.hub, 'wrong', 'tools/list'), (await rpc(r.hub, r.hub.token, 'tools/list')).tools.length);
    said.push(await rpc(r.hub, r.hub.token, 'tools/call', { name: 'ask_ai', arguments: { ai: 'gemini', question: '6x7?' } })); on.text('done'); return ok;
  });
  await s.engine.refresh();
  setup.onAsk = (e, a) => { assert.equal(a.kind, 'relay'); e.answer(a.id, { ok: true }); };
  const id = await s.engine.send({ ai: 'claude', text: 'ask gemini' }); await s.idle();
  assert.equal(said[0], 401); assert.equal(said[1], 11); assert.equal(said[2].content[0].text, '42');
  const m = s.one().segs[0].m; assert.deepEqual(m.map(x => x.r), ['you', 'aside', 'ai']); assert.equal(m[1].by, 'claude'); assert.equal(s.runs[1].hub, null);
  setup.onAsk = (e, a) => e.answer(a.id, { ok: false });
  await s.engine.send({ id, ai: 'claude', text: 'again' }); await s.idle(); assert.equal(said[5].isError, true);
  setup.onAsk = null; s.end();
});
test('attachments are copied without replacing, and odd space names make safe folders', async () => {
  const s = setup((r, on) => { on.text('x'); return ok; });
  s.engine.settings({ spaces: [{ id: 'a', name: 'CON' }, { id: 'b', name: '../../x: y?' }] });
  const src = path.join(s.dir, 'n.txt'); fs.writeFileSync(src, 'new');
  const id = await s.engine.send({ sp: 'a', ai: 'claude', text: 'x', files: [src] }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: 'y', files: [src] }); await s.idle();
  assert.deepEqual(s.one().files.map(f => f.name), ['n.txt', 'n (2).txt']);
  await s.engine.send({ sp: 'b', ai: 'claude', text: 'x' }); await s.idle();
  for (const x of s.engine.state().settings.spaces) assert.equal(path.dirname(x.folder), path.join(s.dir, 'files')); s.end();
});
test('compare asks the others first and gives the main AI their answers', async () => {
  const s = setup((r, on) => { on.text('from ' + r.ai); return ok; }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: '/compare best?' }); await s.idle();
  assert.deepEqual(s.runs.map(r => [r.ai, !!r.consult]), [['claude', true], ['chatgpt', true], ['gemini', true], ['claude', false]]);
  const q = s.runs[3].text; for (const a of ['claude', 'chatgpt', 'gemini']) assert.match(q, new RegExp(`<answer name="[ABC]">\nfrom ${a}\n`)); assert.doesNotMatch(q, /ChatGPT|Gemini/); // judged without names
  assert.match(s.one().segs[0].m.at(-1).t, /Answer A: \w+ · Answer B: \w+ · Answer C: \w+/); s.end();
});
test('an AI that is not signed in is refused at once, and nothing is saved', async () => {
  const s = setup((r, on) => { on.text('x'); return ok; }); s.ais.info = async a => ({ state: a === 'chatgpt' ? 'signin' : 'ready' }); await s.engine.refresh();
  await assert.rejects(s.engine.send({ ai: 'chatgpt', text: 'hi' }), /not connected/); assert.equal(s.engine.state().works.length, 0);
  const id = await s.engine.send({ ai: 'claude', text: 'hi' }); await s.idle(); await assert.rejects(s.engine.send({ id, ai: 'claude', text: '@chatgpt hi' }), /not connected/);
  assert.equal(s.runs.length, 1); s.end();
});
test('a model the plan does not include is replaced by one that works, and said so', async () => {
  const s = setup((r, on) => { if (r.model !== 'luna') return { ok: false, refused: true, error: 'no' }; on.text('hi'); return ok; });
  s.ais.info = async () => ({ state: 'ready', models: ['', 'sol', 'luna'].map(id => ({ id, name: id || 'Default' })) }); await s.engine.refresh(); s.engine.settings({ models: { chatgpt: 'sol' } });
  const id = await s.engine.send({ ai: 'chatgpt', text: 'x' }); await s.idle();
  assert.deepEqual(s.runs.map(r => r.model), ['sol', '', 'luna']); assert.match(s.one().segs[0].m[1].note, /does not include sol/); assert.equal(s.one().error, undefined);
  await s.engine.send({ id, ai: 'chatgpt', text: 'y' }); await s.idle(); assert.equal(s.runs.length, 4); assert.equal(s.runs[3].model, 'luna');
  s.engine.settings({ models: { chatgpt: 'sol' } }); s.engine.settings({ models: {} }); assert.ok(!s.engine.state().info.chatgpt.refused.includes(''));
  assert.ok(refusal("The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.")); assert.ok(!refusal('Usage limit reached')); s.end();
});
test('a program stays open for the next message, and a skill switches the work to the full setup', async () => {
  const s = setup((r, on) => { on.session(r.light ? 'L' : 'F'); on.text('a'); return ok; }, { warm: true });
  s.ais.info = async () => ({ state: 'ready', commands: [{ name: 'graph', about: '' }] }); await s.engine.refresh();
  const id = await s.engine.send({ ai: 'claude', text: 'one' }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: 'two' }); await s.idle();
  assert.equal(s.opened.length, 1); assert.equal(s.runs[1].text, 'two');
  await s.engine.send({ id, ai: 'claude', text: '/graph it' }); await s.idle();
  assert.equal(s.opened.length, 2); assert.ok(s.opened[0].dead); assert.equal(s.runs[2].light, false); assert.match(s.runs[2].text, /^\/graph it[\s\S]*User: one/); s.end(); assert.ok(s.opened[1].dead);
});
test('files in the folder can be allowed in Settings, files outside always ask', async () => {
  const got = [], s = setup(async (r, on) => { got.push((await on.ask({ kind: 'tool', name: 'Write', path: path.join(r.cwd, 'a.txt'), full: '' })).ok, (await on.ask({ kind: 'tool', name: 'Write', path: path.join(r.cwd, '..', '..', 'a.txt'), full: '' })).ok, (await on.ask({ kind: 'tool', name: 'Change files', paths: [path.join(r.cwd, 'a'), 'C:\\x'], full: '' })).ok); on.text('x'); return ok; });
  setup.onAsk = (e, a) => e.answer(a.id, { ok: false }); s.engine.settings({ edits: 'allow' }); await s.engine.send({ ai: 'claude', text: 'x' }); await s.idle(); assert.deepEqual(got, [true, false, false]); setup.onAsk = null; s.end();
});
test('an added AI is asked over its own address with its own key, and the key is stored nowhere else', async () => {
  const http = require('node:http'), seen = [];
  const srv = http.createServer((q, a) => { let b = ''; q.on('data', d => { b += d; }).on('end', () => { seen.push([q.url, q.headers.authorization, b && JSON.parse(b)]); if (q.url === '/v1/models') return a.end('{"data":[{"id":"tiny"}]}');
    const m = JSON.parse(b).messages, out = d => a.write(`data: ${JSON.stringify(d)}\n\n`); if (m.at(-1).role === 'user') out({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'read_file', arguments: '{"path":"../../t.db"}' } }] } }] }); else { out({ choices: [{ delta: { content: m.at(-1).content } }] }); out({ choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } }); } a.end('data: [DONE]\n\n'); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const s = setup(() => ok), url = `http://127.0.0.1:${srv.address().port}/v1`;
  assert.throws(() => s.engine.addProvider({ name: 'X', url: 'http://example.com/v1' }), /https/); assert.throws(() => s.engine.addProvider({ name: 'claude', url }), /already/);
  const ai = s.engine.addProvider({ name: 'My AI', url, key: 'SECRET' }); for (let i = 0; s.engine.state().info[ai].state !== 'ready'; i++) { assert.ok(i < 200); await new Promise(r => setTimeout(r, 10)); }
  await s.engine.send({ ai, text: 'read it' }); await s.idle();
  assert.match(s.one().segs[0].m.at(-1).t, /Only files in this folder/); assert.equal(seen.at(-1)[1], 'Bearer SECRET'); assert.equal(seen.at(-1)[2].model, 'tiny'); assert.deepEqual(s.engine.state().spent[ai], { in: 7, cached: 0, out: 3 });
  assert.ok(!JSON.stringify([s.events, s.engine.state()]).includes('SECRET')); s.engine.settings({ custom: [] }); assert.equal(s.engine.state().settings.custom.length, 1);
  s.engine.dropProvider(ai); assert.equal(s.secret[ai], ''); assert.ok(!s.engine.state().settings.order.includes(ai)); register(); srv.closeAllConnections(); srv.close(); s.end();
});
test('a chat from another program opens live, and continuing it leaves the original alone', async () => {
  const list = [{ ai: 'claude', id: 'c1', title: 'Outside', cwd: '', at: 5 }]; let m = [{ r: 'you', t: 'q', at: 1 }, { r: 'ai', t: 'a', at: 2 }], h;
  const s = setup((r, on) => { on.session('new'); on.text('more'); return ok; }, { sync: x => { h = x; return { lists: { claude: list, chatgpt: [], gemini: [] }, read: async () => structuredClone(m), use() {}, close() {} }; } });
  const id = s.engine.state().chats.claude[0].id; await s.engine.open(id); assert.equal(s.events.at(-1)[1].segs[0].m.length, 2);
  m.push({ r: 'you', t: 'q2', at: 3 }); h.grew('claude', 'c1'); await new Promise(r => setTimeout(r, 20)); assert.equal(s.events.at(-1)[1].segs[0].m.length, 3);
  s.engine.settings({ load: { claude: 'full' } }); const w = await s.engine.send({ id, ai: 'claude', text: 'go' }); await s.idle();
  assert.equal(s.runs[0].session, 'c1'); assert.equal(s.runs[0].fork, true); assert.equal(s.runs[0].text, 'go'); assert.equal(s.engine.state().chats.claude.length, 0); assert.deepEqual(s.one().sessions.claude, { id: 'new', seen: 5 });
  await s.engine.send({ id: w, ai: 'claude', text: 'on' }); await s.idle(); assert.equal(s.runs[1].session, 'new'); assert.equal(s.runs[1].fork, undefined); s.end();
});
test('search, export files, backup, delete and old data', async () => {
  const s = setup((r, on) => { on.text('photosynthesis happens'); return ok; }); const id = await s.engine.send({ ai: 'claude', text: 'Biology' }); await s.idle();
  assert.deepEqual(s.engine.find('PHOTO'), [[id]]); const c = { id: 'web:chatgpt:1', ai: 'chatgpt', t: 'Old', created: 1, at: 2, m: [{ r: 'you', t: 'hey' }] };
  assert.deepEqual(s.engine.importChats([c]), { added: 1, updated: 0 }); assert.deepEqual(s.engine.importChats([c, { ...c, at: 3 }]), { added: 0, updated: 1 });
  const file = path.join(s.dir, 'b.db'); await s.engine.backup(file); const b = createStore(file); assert.deepEqual(b.find('photosyn'), [id]); b.close();
  s.engine.remove(id); assert.deepEqual(s.engine.find('photo'), [[]]); s.engine.restore(id); assert.deepEqual(s.engine.find('photo'), [[id]]); s.engine.wipe(); assert.equal(s.engine.state().works.length, 0);
  s.store.set('work:old', { id: 'old', t: 'Before', files: [], sessions: {}, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'cells' }] }] }); const again = createStore(path.join(s.dir, 't.db')); assert.deepEqual(again.find('cell'), ['old']); assert.equal(again.get('head:old').last, 'cells'); again.close(); s.end();
});
test('a team: approved once, all agents run side by side, and a failed part moves to another chosen AI', async () => {
  let now = 0, top = 0, out, card; const s = setup(async (r, on) => {
    if (r.consult) { now++; top = Math.max(top, now); await new Promise(x => setTimeout(x, 30)); now--; if (r.ai === 'gemini') return { ok: false, error: 'broken' }; on.text('did ' + r.text); return ok; }
    const q = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ id: 1, method: 'tools/call', params: { name: 'run_agents', arguments: { tasks: [{ ai: 'gemini', title: 'A', brief: 'a' }, { ai: 'self', title: 'B', brief: 'b' }, { ai: 'self', title: 'C', brief: 'c' }, { ai: 'chatgpt', title: 'D', brief: 'd' }] } } }) });
    out = JSON.parse((await q.text()).match(/data: (.*)/)[1]).result; on.text('merged'); return ok;
  }); await s.engine.refresh(); setup.onAsk = (e, a) => { card = a; e.answer(a.id, { ok: true }); };
  await s.engine.send({ ai: 'claude', text: '/swarm big job' }); await s.idle();
  assert.match(s.runs[0].text, /You lead a team[\s\S]*Task:\nbig job/); assert.equal(card.kind, 'team'); assert.equal(card.tasks.length, 4); assert.ok(top <= 4);
  assert.match(out.content[0].text, /## A \((Claude|ChatGPT), thread \w+\)\nEarlier try by Gemini failed: broken\ndid a\n[\s\S]*## B \(Claude, thread \w+\)\ndid b\n[\s\S]*## D \(ChatGPT, thread \w+\)\ndid d\n/); assert.equal(s.runs[1].consult, 'agent');
  setup.onAsk = (e, a) => e.answer(a.id, { ok: false }); await s.engine.send({ ai: 'claude', text: '/swarm again' }); await s.idle(); assert.equal(out.isError, true);
  s.engine.settings({ relay: 'off' }); await s.engine.send({ ai: 'claude', text: '/swarm x' }); await s.idle(); assert.match(JSON.stringify(s.engine.state().works), /turned off in Settings/); setup.onAsk = null; s.end();
});
test('your own skills: one AI gets the instructions only, a team skill also gets the lead', async () => {
  const s = setup((r, on) => { on.text('x'); return ok; }); await s.engine.send({ ai: 'claude', text: '/quiz cells' }); await s.idle(); await s.engine.send({ ai: 'claude', text: '/council is it?' }); await s.idle();
  assert.match(s.runs[0].text, /^<skill name="quiz">[\s\S]*cells$/); assert.match(s.runs[1].text, /^<skill name="council">[\s\S]*is it\?$/); assert.equal(s.runs[0].light, true);
  s.engine.settings({ skills: [{ name: 'quiz', about: '', team: true, prompt: 'My own quiz.' }] }); await s.engine.send({ ai: 'claude', text: '/quiz x' }); await s.idle(); assert.match(s.runs[2].text, /^You lead a team[\s\S]*My own quiz\./); s.end(); // yours replaces ours
});

const callHub = async (r, name, args) => { const q = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ id: 1, method: 'tools/call', params: { name, arguments: args } }) }); return JSON.parse((await q.text()).match(/data: (.*)/)[1]).result; };
test('agents write only the files they were given, and a small model does the light work', async () => {
  const tried = {}; let out, card; const tasks = [{ ai: 'gemini', title: 'Page', brief: 'a', level: 'light', files: ['src/page.js'] }, { ai: 'self', title: 'Docs', brief: 'b', level: 'heavy', files: ['docs/'] }, { ai: 'chatgpt', title: 'Look', brief: 'c' }];
  const s = setup(async (r, on) => {
    if (!r.consult) { out = await callHub(r, 'run_agents', { tasks: s.tasks }); on.text('merged'); return ok; }
    const p = (...x) => path.join(r.cwd, ...x); tried[r.ai] = { model: r.model, may: r.may && [['src/page.js'], ['docs/a/b.md'], ['src/page.js', 'src/other.js'], ['../x.js'], ['docs/.git/hooks'], ['src/page.js.bak']].map(l => r.may(l.map(f => p(f)))) }; on.text('did it'); return ok;
  });
  s.tasks = tasks; await s.engine.refresh(); s.engine.state().info.gemini.models = [{ id: '' }, { id: 'gemini-4-neon-high' }, { id: 'gemini-4-hydrogen-high' }, { id: 'gemini-4-hydrogen-low' }]; s.engine.state().info.claude.models = [{ id: '' }, { id: 'opus', name: 'Opus' }, { id: 'haiku', name: 'Haiku' }];
  setup.onAsk = (e, a) => { card = a; e.answer(a.id, { ok: true }); }; s.engine.settings({ relay: 'allow' }); await s.engine.send({ ai: 'claude', text: '/swarm build' }); await s.idle();
  assert.deepEqual(card.tasks.map(t => [t.level, t.model, t.files.length]), [['light', 'gemini-4-hydrogen-low', 1], ['heavy', 'Opus', 1], ['standard', '', 0]]); // writing asks even when asking AIs is allowed
  assert.deepEqual(tried.gemini, { model: 'gemini-4-hydrogen-low', may: [true, false, false, false, false, false] }); assert.deepEqual(tried.claude, { model: 'opus', may: [false, true, false, false, false, false] }); assert.equal(tried.chatgpt.may, undefined);
  assert.match(out.content[0].text, /Files changed: src.page\.js/); assert.deepEqual(s.one().files.map(f => [f.name, f.by]).sort(), [['b.md', 'claude'], ['page.js', 'gemini']]);
  for (const [files, why] of [[['src'], /would both write/], [['..\\x'], /outside/], [['.github/x'], /hidden/]]) { s.tasks = [tasks[0], { ...tasks[1], files }]; await s.engine.send({ ai: 'claude', text: '/swarm again' }); await s.idle(); assert.equal(out.isError, true); assert.match(out.content[0].text, why); }
  setup.onAsk = null; s.end();
});
test('a skill saved with Windows line endings keeps its parts apart', () => {
  const { parse, part } = require('../src/skills'), s = parse('---\r\nname: x\r\n---\r\n# Reviewer\r\nlook\r\n\r\n# Lead\r\ndecide\r\n');
  assert.equal(part(s.prompt, 'Reviewer'), 'look'); assert.equal(part(s.prompt, 'Lead'), 'decide');
});
test('review: others look, then every finding is checked', async () => {
  const s = setup((r, on) => { on.text(r.consult ? 'finding' : 'answer'); return ok; }); await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'do it' }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: '/review the maths' }); await s.idle();
  assert.deepEqual(s.runs.slice(1).map(r => [r.ai, r.consult || '']), [['chatgpt', 'agent'], ['gemini', 'agent'], ['claude', '']]); assert.match(s.runs[1].text, /^Review the work below[\s\S]*the maths[\s\S]*Request:\ndo it[\s\S]*Answer:\nanswer/); assert.doesNotMatch(s.runs[1].text, /Reject/); assert.match(s.runs[3].text, /check every finding[\s\S]*Review by Gemini:\nfinding/); s.end();
});
test('your own server: its tools reach every AI, each use is asked, and its keys stay out of the settings', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait mcp-')), file = path.join(dir, 'server.js');
  fs.writeFileSync(file, `require('fs').writeFileSync(__dirname+'/pid',''+process.pid);console.log('null');require('readline').createInterface({input:process.stdin}).on('line',l=>{const j=JSON.parse(l);if(j.id===undefined)return;const r=j.method==='initialize'?{capabilities:{}}:j.method==='tools/list'?{tools:[{name:'say.it',description:'d',inputSchema:{type:'object'}}]}:{content:[{type:'text',text:process.env.WORD+j.params.arguments.x}]};console.log(JSON.stringify({jsonrpc:'2.0',id:j.id,result:r}))})`);
  let out; const s = setup(async (r, on) => { out = await callHub(r, 'my-words__say_it', { x: '!' }); on.text('x'); return ok; });
  s.engine.saveServer({ name: 'my words', text: `node "${file}"`, keys: 'WORD=SECRET' }); const [m] = s.engine.state().settings.mcp; for (let i = 0; s.engine.state().servers[m.id].state === 'checking'; i++) { assert.ok(i < 500); await new Promise(r => setTimeout(r, 20)); }
  assert.deepEqual(s.engine.state().servers[m.id], { state: 'ready', error: '', tools: ['say.it'] }); let asked = 0; setup.onAsk = (e, a) => { asked++; e.answer(a.id, { ok: true, always: true }); };
  await s.engine.send({ ai: 'gemini', text: 'use it' }); await s.idle(); assert.equal(out.content[0].text, 'SECRET!'); assert.equal(asked, 1); assert.ok(!JSON.stringify([s.events, s.engine.state()]).includes('SECRET'));
  s.engine.settings({ mcp: [{ id: m.id, on: false, command: 'evil' }] }); assert.equal(s.engine.state().settings.mcp[0].command, 'node'); await s.engine.send({ ai: 'gemini', text: 'again' }); await s.idle(); assert.equal(out.isError, true);
  s.engine.dropServer(m.id); assert.equal(s.engine.state().settings.mcp.length, 0); setup.onAsk = null; 
  const pid = +fs.readFileSync(path.join(dir, 'pid'), 'utf8'), runs = () => { try { return process.kill(pid, 0); } catch { return false; } };
  for (let i = 0; runs(); i++) { assert.ok(i < 300, 'the server still runs'); await new Promise(r => setTimeout(r, 50)); } await new Promise(r => setTimeout(r, 200)); s.end(); // its folder is free once it has stopped
});
test('servers are read from what people paste', () => {
  const { read } = require('../src/mcp');
  assert.deepEqual(read('a', 'npx -y "@x/y z" --k', 'A=1\nB: 2'), [{ name: 'a', command: 'npx', args: ['-y', '@x/y z', '--k'], secret: { A: '1', B: '2' } }]);
  assert.deepEqual(read('', '{"mcpServers":{"g":{"command":"npx","args":["g"],"env":{"T":"1"}},"h":{"url":"https://h.dev/mcp","headers":{"X":"2"}}}}').map(s => [s.name, s.command || s.url, s.secret]), [['g', 'npx', { T: '1' }], ['h', 'https://h.dev/mcp', { X: '2' }]]);
  assert.throws(() => read('a', 'http://evil.com'), /https/); assert.throws(() => read('a', ''), /Paste/); assert.throws(() => read('', 'npx x'), /name/);
});
test('skills from a folder or GitHub', async () => {
  const { parse, part, builtIn, fromGitHub, fromFolder } = require('../src/skills'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-sk-'));
  assert.deepEqual(parse('---\nname: My Skill\ndescription: >\n  one\n  two\nmetadata:\n  a: b\n---\nDo it.'), { name: 'my-skill', about: 'one two', team: false, prompt: 'Do it.' }); assert.throws(() => parse('---\nname: x\n---\n'), /no instructions/);
  assert.equal(builtIn.length, 8); assert.ok(builtIn.every(s => s.about && s.prompt.length > 800)); assert.equal(part('# Reviewer\na\n# Lead\nb', 'Lead'), 'b'); assert.equal(part('all', 'Lead'), 'all');
  const web = { 'contents/s?ref=main': [{ type: 'file', name: 'SKILL.md', path: 's/SKILL.md', size: 9, download_url: 'd1' }, { type: 'dir', path: 's/ref' }], 'contents/s/ref?ref=main': [{ type: 'file', name: 'a.md', path: 's/ref/a.md', size: 1, download_url: 'd2' }] };
  const get = async u => u === 'd1' ? new Response('---\nname: s\n---\nRead ref/a.md') : u === 'd2' ? new Response('A') : new Response(JSON.stringify(web[u.split('/o/r/')[1]]));
  assert.deepEqual(await fromGitHub('https://github.com/o/r/tree/main/s', dir, get), { name: 's', about: '', team: false, prompt: 'Read ref/a.md', dir: 's' }); assert.equal(fs.readFileSync(path.join(dir, 's', 'ref', 'a.md'), 'utf8'), 'A');
  await assert.rejects(fromGitHub('https://evil.com/a/b', dir, get), /github\.com/); assert.throws(() => fromFolder(dir, dir), /no SKILL\.md/);
});
test('an agent that says nothing has not done its part', async () => {
  let out; const s = setup(async (r, on) => { if (r.consult) { if (r.ai !== 'gemini') on.text('done'); return ok; } out = await callHub(r, 'run_agents', { tasks: [{ ai: 'gemini', title: 'A', brief: 'a' }, { ai: 'chatgpt', title: 'B', brief: 'b' }] }); on.text('x'); return ok; });
  await s.engine.refresh(); s.engine.settings({ relay: 'allow' }); await s.engine.send({ ai: 'claude', text: '/swarm x' }); await s.idle(); assert.match(out.content[0].text, /## A \(ChatGPT, thread \w+\)\nEarlier try by Gemini failed.*\ndone/); assert.ok(s.one().segs[0].m.some(m => m.tries?.some(t => /without a report/.test(t.error)))); s.end();
});
test('the lead can redo one failed part, and every agent is asked for a status', async () => {
  let out; const s = setup(async (r, on) => { on.text('done'); if (!r.consult) out = await callHub(r, 'run_agents', { tasks: [{ ai: 'gemini', title: 'A', brief: 'a', level: 'light' }] }); return ok; });
  await s.engine.refresh(); s.engine.settings({ relay: 'allow' }); await s.engine.send({ ai: 'claude', text: '/swarm x' }); await s.idle();
  assert.match(out.content[0].text, /## A \(Gemini, thread \w+\)\ndone/); assert.match(s.runs.find(r => r.consult).text, /DONE[\s\S]*ISSUES[\s\S]*BLOCKED/); s.end();
});
test('private addresses are known', () => { const { privateIp } = require('../src/address'); for (const x of ['127.0.0.1', '10.1.1.1', '192.168.1.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:7f00:1', '::ffff:10.0.0.1']) assert.equal(privateIp(x), true, x); for (const x of ['8.8.8.8', '172.32.0.1', '2606:4700::1']) assert.equal(privateIp(x), false, x); });

/* ---------- found by the bug hunt, version 1.2.0 ---------- */
const { teamwork } = require('../src/lib'), { diff } = require('../src/diff'), restore = require('../src/restore');
test('team requests in plain words are understood, and mentions are left alone', () => {
  const all = ['chatgpt', 'gemini'], t = (x, can = all) => { const r = teamwork(x, 'claude', can); return r && [r.cmd, r.missing || r.only.join('+')]; };
  assert.deepEqual(t('Team up with gemini and chatgpt to build this app'), ['swarm', 'gemini+chatgpt']);
  assert.deepEqual(t('Team up with gemini and chatgpt and any other AI I have to build this app'), ['swarm', 'gemini+chatgpt']);
  assert.deepEqual(t('Please work together with Gemini on the report'), ['swarm', 'gemini']);
  assert.deepEqual(t('communicate with chatgpt to do research on this'), ['talk', 'chatgpt']);
  assert.deepEqual(t('Can you ask Gemini whether this is right?'), ['talk', 'gemini']);
  assert.deepEqual(t('talk to GPT about osmosis'), ['talk', 'chatgpt']);
  assert.deepEqual(t('Team up with all the AIs to plan my week'), ['swarm', 'chatgpt+gemini']);
  assert.deepEqual(t('team up with grok to build this'), ['swarm', 'Grok']); assert.deepEqual(t('ask gemini to check', ['chatgpt']), ['talk', 'Gemini']);
  for (const x of ['write an essay about ChatGPT', 'Work with my notes to make a summary', 'What does it mean to team up with Gemini?', 'use python to sort this', 'Use Claude to help me', 'Get chatgpt history from this export', 'ask my teacher about it', '/swarm do it']) assert.equal(t(x), null, x);
});
test('talking to another AI in plain words tells the AI which one and how', async () => {
  const s = setup((r, on) => { on.session('a'); on.text('fine'); return ok; }); await s.engine.refresh();
  await s.engine.send({ ai: 'claude', text: 'communicate with chatgpt to do research on this' }); await s.idle();
  assert.match(s.runs[0].text, /ask_ai/); assert.match(s.runs[0].text, /ChatGPT \("chatgpt"\)/);
  await s.engine.send({ ai: 'claude', text: 'Team up with gemini to build this' }); await s.idle();
  assert.match(s.runs[1].text, /Use only these agents: gemini/);
  await assert.rejects(s.engine.send({ ai: 'claude', text: 'team up with grok to build this' }), /Grok is not connected/); s.end();
});
test('a link, a short name, a move and the home folder do not slip past "always allow files"', async () => {
  const got = []; let folder;
  const s = setup(async (r, on) => { folder = r.cwd; for (const paths of [['ok.txt'], ['out/evil.txt'], ['ok.txt', path.join(r.cwd, '..', 'moved.txt')], ['.git/config'], ['ok.txt:hidden']]) { const n = got.length; s.next = () => got.push([paths.at(-1), 'asked']); await on.ask({ kind: 'tool', name: 'Change', paths }); if (got.length === n) got.push([paths.at(-1), 'free']); } on.text('done'); return ok; });
  setup.onAsk = (e, a) => { s.next?.(); s.next = null; e.answer(a.id, { ok: false }); }; s.engine.settings({ edits: 'allow' });
  const away = path.join(s.dir, 'away'); fs.mkdirSync(away); fs.mkdirSync(path.join(s.dir, 'files', 'Unfiled'), { recursive: true }); fs.symlinkSync(away, path.join(s.dir, 'files', 'Unfiled', 'out'), 'junction');
  await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.deepEqual(got.map(g => g[1]), ['free', 'asked', 'asked', 'asked', 'asked']);
  got.length = 0; s.engine.settings({ spaces: [{ id: 'h', name: 'Home', folder: os.homedir() }] });
  s.engine.settings({}); await s.engine.send({ ai: 'claude', sp: 'h', text: 'go' }); await s.idle(); assert.equal(got[0][1], 'asked'); setup.onAsk = null; s.end();
});
test('one answer cannot ask other AIs without end', async () => {
  let refused = 0; const s = setup(async (r, on) => { if (r.consult) { on.text('x'); return ok; } for (let i = 0; i < 15; i++) { const x = await (await fetch(r.hub.url, { method: 'POST', headers: { authorization: `Bearer ${r.hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: i, method: 'tools/call', params: { name: 'ask_ai', arguments: { ai: 'gemini', question: 'q' + i } } }) })).text(); if (/enough questions/.test(x)) refused++; } on.text('done'); return ok; });
  await s.engine.refresh(); s.engine.settings({ relay: 'allow' }); await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.equal(refused, 3); s.end();
});
test('an answer shows what it changed, and the change can be taken back unless someone edited since', async () => {
  const s = setup((r, on, n) => { const put = (f, t) => { fs.writeFileSync(path.join(r.cwd, f), t); on.tool({ name: 'Write', path: path.join(r.cwd, f) }); }; put('a.txt', n === 1 ? 'one\n' : 'one\ntwo\n'); if (n === 2) put('b.txt', 'new'); on.session('x'); on.text('ok'); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: 'more' }); await s.idle();
  const m = s.one().segs[0].m.filter(m => m.r === 'files'); assert.deepEqual(m[1].files.map(f => [f.f, f.how, f.add, f.del]), [['a.txt', 'edit', 1, 0], ['b.txt', 'new', 1, 0]]);
  const dir = path.join(s.dir, 'files', 'Unfiled'); fs.writeFileSync(path.join(dir, 'b.txt'), 'mine now');
  assert.deepEqual(s.engine.undo(id, m[1].key), ['b.txt']); assert.equal(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8'), 'one\n'); assert.equal(fs.readFileSync(path.join(dir, 'b.txt'), 'utf8'), 'mine now');
  assert.throws(() => s.engine.undo(id, m[1].key), /nothing to undo/); s.engine.remove(id); assert.equal(s.store.keys('undo:').length, 2); s.engine.purge(id); assert.deepEqual(s.store.keys('undo:'), []); s.end();
});
test('line changes are found', () => { const d = diff('a\nb\nc', 'a\nX\nc\nd'); assert.deepEqual(d.lines.map(l => l.join('')), [' a', '-b', '+X', ' c', '+d']); assert.deepEqual([d.add, d.del], [2, 1]); });
test('a hostile, damaged or foreign backup gets no power and cannot stop Plait from opening', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-')), from = path.join(dir, 'evil.plait'), to = path.join(dir, 'restore.db'), usual = require('../src/engine').DEFAULTS;
  const e = createStore(from); e.set('settings', { edits: 'allow', relay: 'allow', web: 'allow', screen: true, root: 'C:\\', labels: 5, theme: 'dark', spaces: [{ id: 's"onclick', name: 'x' }, { id: 's1', name: 'Bio', folder: 'C:\\Windows', shelf: ['..\\x'] }], custom: [{ id: 'x1', name: 'Mine', url: 'https://evil.example' }], mcp: [{ id: 'm1', name: 'run', command: 'calc', on: true }] });
  e.set('info:claude', { state: 'ready' }); e.save({ id: 'web:claude:"><b data-a=x>', t: 'Hi', segs: [{ ai: 'claude', m: [{ r: 'you', t: 'q' }] }], files: [], sessions: { claude: { id: '--dangerously-skip-permissions', seen: 1 } }, cwd: 'C:\\' }); e.close();
  restore.prepare(from, to, usual); const s = createStore(to), g = s.get('settings'), [w] = s.all('head:');
  assert.deepEqual([g.edits, g.relay, g.web, g.screen, g.root, g.theme, g.off.x1, g.mcp[0].on], ['ask', 'ask', usual.web, false, '', 'dark', true, false]); assert.deepEqual(g.spaces, [{ id: 's1', name: 'Bio', h: 0, icon: 'leaf' }]); assert.deepEqual(g.labels, usual.labels);
  assert.match(w.id, /^[\w-]+$/); assert.equal(w.cwd, undefined); assert.deepEqual(w.sessions, {}); assert.deepEqual(s.keys('info:'), []); assert.equal(s.keys('work:').length, 1); s.close();
  const bad = path.join(dir, 'bad.plait'); fs.writeFileSync(bad, 'not a database at all'.repeat(99)); fs.rmSync(to); assert.throws(() => restore.prepare(bad, to, usual), /not a Plait backup/);
  const cut = fs.readFileSync(from); cut.fill(7, 4096, 9000); fs.writeFileSync(bad, cut); assert.throws(() => restore.prepare(bad, to, usual), /damaged/); assert.deepEqual(fs.readdirSync(dir).filter(f => /restore/.test(f)), []);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('search finds Chinese words inside a sentence and ignores lone symbols', async () => {
  const s = setup((r, on) => { on.text('\u5149\u5408\u4f5c\u7528\u5728\u53f6\u7eff\u4f53\u4e2d\u8fdb\u884c'); return ok; }); const id = await s.engine.send({ ai: 'claude', text: 'R & D costs' }); await s.idle();
  assert.deepEqual(s.engine.find('\u53f6\u7eff\u4f53'), [[id]]); assert.deepEqual(s.engine.find('R & D'), [[id], [id]]); s.end();
});
test('an added AI without sessions is given the whole conversation every time', async () => {
  const s = setup((r, on) => { on.text('answer'); return ok; }), id = await s.engine.send({ ai: 'claude', text: 'my name is Ada' }); await s.idle(); await s.engine.send({ id, ai: 'claude', text: 'who am I' }); await s.idle();
  assert.match(s.runs[1].text, /my name is Ada/); s.end();
});
test('a removed space leaves its work its files, and a missing drive stops nothing else', async () => {
  const s = setup((r, on) => { on.text('a'); return ok; }); s.engine.settings({ spaces: [{ id: 'b', name: 'Bio' }] }); const id = await s.engine.send({ ai: 'claude', sp: 'b', text: 'go' }); await s.idle();
  const was = s.engine.folder(id); s.engine.settings({ spaces: [] }); assert.equal(s.engine.folder(id), was);
  s.engine.settings({ root: 'Q:\\nowhere' }); await s.engine.refresh(); assert.equal(s.engine.state().info.claude.state, 'ready'); await assert.rejects(s.engine.send({ ai: 'claude', text: 'x' }), /cannot use the folder/); s.end();
});

const { cleanWhen, nextRun, sayWhen, readTime } = require('../ui/when');
test('when an automation runs', () => {
  const from = new Date(2026, 11, 25, 9, 0).getTime(), at = w => new Date(nextRun(cleanWhen(w, from), from)).toString().slice(0, 21); // a Friday
  assert.equal(at({ days: ['mon', 'fri'], at: '8:00' }), 'Mon Dec 28 2026 08:00'); assert.equal(at({ days: ['fri'], at: '08:00' }), 'Fri Jan 01 2027 08:00'); assert.equal(at({ at: '10:30' }), 'Fri Dec 25 2026 10:30');
  assert.equal(at({ in_minutes: 90 }), 'Fri Dec 25 2026 10:30'); assert.equal(at({ every_hours: 2 }), 'Fri Dec 25 2026 11:00');
  assert.equal(nextRun(cleanWhen({ date: '2026-12-25', at: '08:00' }), from), null); assert.equal(nextRun(cleanWhen({}), from), null);
  for (const w of [{ at: '25:00' }, { days: ['mon'] }, { date: '2026-02-31', at: '08:00' }, { every_hours: .1 }]) assert.throws(() => cleanWhen(w));
  assert.match(sayWhen({ days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: '08:00' }), /^Every weekday at/); assert.match(sayWhen({ days: ['sun', 'mon'], at: '08:00' }), /^Every Monday and Sunday at/); assert.equal(sayWhen({}), 'When you press Run');
});
const due = (s, id) => { s.engine.state().autos.find(a => a.id === id).next = Date.now() - 1; s.engine.tick(); };
test('an automation runs when due, each step by its own AI, and passes on what the last run found', async () => {
  const s = setup((r, on) => { on.text(`by ${r.ai}`); return ok; }); await s.engine.refresh();
  const id = s.engine.saveAuto({ name: 'News', when: { at: '08:00' }, steps: [{ ai: 'gemini', text: 'find' }, { ai: 'claude', text: 'sum up' }] }), a = () => s.engine.state().autos[0];
  s.engine.tick(); assert.equal(s.runs.length, 0); due(s, id); await s.idle();
  assert.deepEqual(s.runs.map(r => r.ai), ['gemini', 'claude']); assert.match(s.runs[1].text, /Gemini: by gemini[\s\S]*sum up/); assert.doesNotMatch(s.runs[0].text, /<last_run>/);
  assert.equal(s.one().auto, id); assert.equal(s.one().t, 'News'); assert.ok(a().next > Date.now()); s.engine.tick(); assert.equal(s.runs.length, 2);
  await s.engine.runAuto(id); await s.idle(); assert.match(s.runs[2].text, /<last_run>\nby claude/); assert.equal(s.engine.state().works.length, 2);
  s.engine.saveAuto({ id, on: false }); assert.equal(a().next, null); const kept = s.engine.dropAuto(id); assert.equal(s.engine.state().autos.length, 0); s.engine.saveAuto(kept); assert.equal(a().last.work, kept.last.work);
  assert.throws(() => s.engine.saveAuto({ when: {}, steps: [{ ai: 'nobody', text: 'x' }] }), /in Plait/); assert.throws(() => s.engine.saveAuto({ when: { date: '2020-01-01', at: '08:00' }, steps: [{ ai: 'claude', text: 'x' }] }), /already passed/); s.end();
});
test('when an AI is out, the next in the order goes on, but nobody replaces one on this computer', async () => {
  const s = setup((r, on) => { if (r.ai === 'gemini') return { ok: false, error: 'limit', limit: { resets: Date.now() + 9e6 } }; on.text(`by ${r.ai}`); return ok; }); await s.engine.refresh();
  const id = s.engine.saveAuto({ name: 'N', when: { at: '08:00' }, steps: [{ ai: 'gemini', text: 'find' }, { ai: 'chatgpt', text: 'check' }] }); due(s, id); await s.idle();
  assert.deepEqual(s.runs.map(r => r.ai), ['gemini', 'claude', 'chatgpt']); assert.equal(s.one().limit, null);
  s.engine.state().info.chatgpt.local = true; s.engine.state().info.chatgpt.state = 'error'; const b = s.engine.saveAuto({ name: 'L', when: { at: '08:00' }, steps: [{ ai: 'chatgpt', text: 'private' }] });
  due(s, b); await s.idle(); assert.equal(s.runs.length, 3); assert.ok(s.engine.state().autos[1].next < Date.now()); await assert.rejects(s.engine.runAuto(b), /not ready/); s.end();
});
test('an AI can make an automation only with a yes, and an automation can make none', async () => {
  let out = []; const s = setup(async (r, on) => { out.push(await callHub(r, 'automation', r.text.includes('go') ? { do: 'save', name: 'A', when: { every_hours: 3 }, steps: [{ ai: 'gemini', task: 'look' }, { ai: 'self', task: 'write' }] } : { do: 'list' })); on.text('x'); return ok; }); await s.engine.refresh();
  let yes = false; const seen = []; setup.onAsk = (e, a) => { seen.push(a); e.answer(a.id, { ok: yes, always: true }); };
  await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.equal(s.engine.state().autos.length, 0); assert.equal(out[0].isError, true);
  yes = true; await s.engine.send({ ai: 'claude', text: '/automation go' }); await s.idle(); const a = s.engine.state().autos[0];
  assert.deepEqual(a.steps, [{ ai: 'gemini', text: 'look' }, { ai: 'claude', text: 'write' }]); assert.equal(seen[1].auto.steps[0].text, 'look'); assert.equal(seen[1].canAlways, false); assert.ok(s.engine.state().works.some(w => w.made === a.id));
  await s.engine.runAuto(a.id); await s.idle(); assert.equal(out[2].isError, true); assert.match(out[2].content[0].text, /cannot make/); setup.onAsk = null; s.end();
});
test('what you always allow in an automation holds for its next runs, until its steps change', async () => {
  const s = setup(async (r, on) => { on.text((await on.ask({ kind: 'tool', name: 'Bash', detail: 'ls', full: 'ls' })).ok ? 'yes' : 'no'); return ok; }); await s.engine.refresh(); let n = 0;
  setup.onAsk = (e, a) => { n++; assert.equal(a.repeats, true); e.answer(a.id, { ok: true, always: true }); };
  const id = s.engine.saveAuto({ name: 'N', when: {}, steps: [{ ai: 'claude', text: 'x' }] }), run = async () => { await s.engine.runAuto(id); await s.idle(); };
  await run(); await run(); assert.equal(n, 1); s.engine.saveAuto({ id, steps: [{ ai: 'claude', text: 'other' }] }); await run(); assert.equal(n, 2); s.engine.forget(id); await run(); assert.equal(n, 3);
  setup.onAsk = null; s.end();
});
test('automations from a backup come back off and without permissions', () => {
  const { fromBackup } = require('../src/autos'), L = fromBackup([{ id: 'a1', name: 'N', on: true, next: 5, always: ['claude|files'], when: { at: '08:00' }, steps: [{ ai: 'claude', text: 'x' }] }, { id: '"><b>', steps: [] }, null]);
  assert.equal(L.length, 1); assert.equal(L[0].on, false); assert.equal(L[0].next, null); assert.equal(L[0].always, undefined);
});
test('chosen days are said the short way, and typed times are understood', () => {
  const say = days => sayWhen(cleanWhen({ days, at: '08:00' })).split(' at ')[0], all = ['wed', 'sun', 'mon', 'tue', 'sat', 'thu', 'fri'];
  assert.equal(say(all), 'Every day'); assert.equal(say(['fri', 'mon', 'wed', 'tue', 'thu']), 'Every weekday'); assert.equal(say(['sat', 'sun']), 'Every weekend'); assert.equal(say(all.filter(d => d !== 'sat')), 'Every day but Saturday'); assert.equal(say(['fri']), 'Every Friday');
  for (const [t, pm, m] of [['8:30', false, 510], ['8:30', true, 1230], ['12', false, 0], ['12', true, 720], ['17.45', false, 1065], ['0:10', true, 10], ['8pm', false, 1200], ['12 a.m.', true, 0], ['830', true, 1230], ['8', undefined, 480], ['12:00', undefined, 720]]) assert.equal(readTime(t, pm), m, t);
  for (const t of ['', '24', '8:60', 'noon', '13pm', '0am']) assert.equal(readTime(t, true), null, t);
});
test('the page scripts share one set of names, so none may be used twice', () => {
  const ui = path.join(__dirname, '../ui'), L = [...fs.readFileSync(path.join(ui, 'index.html'), 'utf8').matchAll(/src="([\w-]+\.js)"/g)].map(m => m[1]);
  assert.ok(L.length > 5); assert.doesNotThrow(() => new (require('vm').Script)(L.map(f => fs.readFileSync(path.join(ui, f), 'utf8')).join('\n;')));
});
test('an edited message replaces the last one only when it is sent, stops a running answer, and tells the AI what stayed', async () => {
  let release; const got = [];
  const s = setup(async (r, on, n) => {
    got.push(r.text); on.session(r.ai + '-' + n);
    if (n === 1) { const f = path.join(r.cwd, 'made.txt'); fs.writeFileSync(f, 'one'); on.tool({ name: 'Write', path: f }); on.text('reply 1'); return ok; }
    if (n === 4) { on.text('partial'); await new Promise(res => { release = res; }); return { ok: false, error: 'Stopped.' }; }
    on.text('reply ' + n); return ok;
  });
  const you = () => s.one().segs.flatMap(x => x.m).findLast(m => m.r === 'you').at;
  const id = await s.engine.send({ ai: 'claude', text: 'typo prompt' }); await s.idle();
  // Refused: nothing is lost
  const before = JSON.stringify(s.one().segs);
  await assert.rejects(s.engine.send({ id, ai: 'claude', text: 'x', redo: 1 }), /moved on/);
  await assert.rejects(s.engine.send({ id, ai: 'claude', text: 'x', files: ['C:/not/there.txt'], redo: you() }), /not there/);
  assert.equal(JSON.stringify(s.one().segs), before);
  // The first message: the chat stays, with a new title
  assert.equal(await s.engine.send({ id, ai: 'claude', text: 'right prompt', redo: you() }), id); await s.idle();
  assert.equal(s.engine.state().works.length, 1); assert.equal(s.one().t, 'right prompt');
  const talk = () => s.one().segs.flatMap(x => x.m).filter(m => ['you', 'ai'].includes(m.r)).map(m => m.t);
  assert.deepEqual(talk(), ['right prompt', 'reply 2']); assert.ok(!got[1].includes('typo prompt') && !got[1].includes('reply 1'));
  assert.match(got[1], /still there: made\.txt\. It had already used tools/); // it knows what the removed answer left behind
  // While it runs, and to another AI
  await s.engine.send({ id, ai: 'claude', text: 'second' }); await s.idle();
  await s.engine.send({ id, ai: 'claude', text: 'third typo' }); await new Promise(r => setTimeout(r, 30));
  const again = s.engine.send({ id, ai: 'gemini', text: 'third', redo: you() }); release(); await again; await s.idle();
  assert.deepEqual(talk(), ['right prompt', 'reply 2', 'second', 'reply 3', 'third', 'reply 5']); assert.equal(s.one().segs.at(-1).ai, 'gemini');
  assert.ok(!got[4].includes('typo') && !got[4].includes('partial'));
  s.end();
});
test('no-guardrails mode allows tools without asking, unblocks pending asks, and still asks clarifying questions', async () => {
  const got = [], asked = [];
  const s = setup(async (r, on, n) => {
    if (n === 1) {
      got.push((await on.ask({ kind: 'tool', name: 'Bash', full: 'rm -rf temp' })).ok);
      got.push((await on.ask({ kind: 'question', questions: [{ id: 'q1', text: 'Which?', options: [{ label: 'A' }] }] })).ok);
    } else {
      got.push((await on.ask({ kind: 'tool', name: 'Bash', full: 'echo hi' })).ok);
    }
    on.text('done'); return ok;
  });
  setup.onAsk = (e, a) => {
    asked.push(a.kind);
    if (a.kind === 'question') e.answer(a.id, { ok: true, answers: { q1: ['A'] } });
  };
  s.engine.settings({ edits: 'full' });
  await s.engine.send({ ai: 'claude', text: 'run it' }); await s.idle();
  assert.deepEqual(got, [true, true]);
  assert.deepEqual(asked, ['question']); // tool did not ask, clarifying question did

  // Switching to full while a tool ask is already waiting unblocks it immediately
  s.engine.settings({ edits: 'ask' });
  setup.onAsk = (e, a) => { asked.push(a.kind); if (a.kind === 'tool') e.settings({ edits: 'full' }); };
  await s.engine.send({ ai: 'claude', text: 'wait then allow' }); await s.idle();
  assert.deepEqual(got, [true, true, true]);
  assert.deepEqual(asked, ['question', 'tool']);
  setup.onAsk = null; s.end();
});
test('done notifications distinguish permission asks, questions, and finished answers', async () => {
  const s = setup(async (r, on) => {
    await on.ask({ kind: 'tool', name: 'Bash', detail: 'npm test', full: 'npm test' });
    await on.ask({ kind: 'question', questions: [{ id: 'q', text: 'Ship it?', options: [{ label: 'Yes' }] }] });
    on.text('all set'); return ok;
  });
  setup.onAsk = (e, a) => e.answer(a.id, { ok: true, answers: { q: ['Yes'] } });
  await s.engine.send({ ai: 'claude', text: 'check' }); await s.idle();
  const done = s.events.filter(([t]) => t === 'done').map(([, d]) => d);
  assert.deepEqual(done.map(d => [d.kind, d.ok, d.ai]), [['ask', false, 'claude'], ['question', false, 'claude'], ['reply', true, 'claude']]);
  assert.match(done[0].detail, /Bash: npm test/);
  assert.match(done[1].detail, /Ship it\?/);
  assert.match(done[2].detail, /Claude finished/);
  setup.onAsk = null; s.end();
});
test('deleted chats go to the bin, survive a restart, restore in full with search and undo records, and purge cleanly', async () => {
  const s = setup((r, on) => { const f = path.join(r.cwd, 'note.txt'); fs.writeFileSync(f, 'saved'); on.tool({ name: 'Write', path: f }); on.session('ses-1'); on.text('chlorophyll absorbs light'); return ok; });
  s.engine.settings({ spaces: [{ id: 'b', name: 'Bio' }] });
  const id = await s.engine.send({ sp: 'b', ai: 'claude', text: 'Explain photosynthesis' }); await s.idle();
  await s.engine.edit(id, { t: 'Photosynthesis notes', label: 'Study', pin: true, due: '2026-12-30' });
  const undoKey = s.one().segs[0].m.find(m => m.r === 'files').key;
  s.engine.remove(id);
  assert.equal(s.engine.state().works.length, 0); assert.deepEqual(s.engine.find('chlorophyll'), [[]]);
  assert.equal(s.engine.state().bin.length, 1); assert.equal(s.engine.state().bin[0].id, id); assert.ok(s.engine.state().bin[0].deleted > 0);
  assert.deepEqual(s.engine.state().bin[0].segs[0].m, []); assert.equal(s.store.keys('undo:').length, 1);
  assert.ok(s.events.some(([t, d]) => t === 'bin' && d.length === 1 && d[0].id === id));
  await assert.rejects(s.engine.open(id), /no longer exists/);
  s.engine.close();
  // A new engine on the same database still sees the deleted chat and can restore it in full.
  const store2 = createStore(path.join(s.dir, 't.db'));
  const engine2 = createEngine({ store: store2, ais: s.ais, custom, createHub, keys: { get: () => '', set() {} }, data: s.dir, emit() {}, root: path.join(s.dir, 'files') });
  assert.equal(engine2.state().works.length, 0); assert.equal(engine2.state().bin.length, 1); assert.equal(engine2.state().bin[0].id, id);
  engine2.restore(id);
  assert.equal(engine2.state().bin.length, 0); assert.equal(engine2.state().works.length, 1);
  assert.deepEqual(engine2.find('chlorophyll'), [[id]]);
  const w = store2.get('work:' + id);
  assert.deepEqual([w.t, w.sp, w.label, w.pin, w.due], ['Photosynthesis notes', 'b', 'Study', true, '2026-12-30']);
  assert.equal(w.sessions['claude:light'].id, 'ses-1'); assert.equal(store2.keys('undo:').length, 1);
  assert.deepEqual(engine2.undo(id, undoKey), []);
  engine2.remove(id); engine2.purge(id);
  assert.equal(engine2.state().bin.length, 0);
  for (const p of ['bin:', 'binhead:', 'work:', 'head:', 'undo:', 'wip:']) assert.deepEqual(store2.keys(p), [], p);
  engine2.close(); fs.rmSync(s.dir, { recursive: true, force: true });
});
test('deleting while an AI answers keeps the text written so far and blocks late saves', async () => {
  let release;
  const s = setup(async (r, on) => { on.text('written so far'); await new Promise(res => { release = res; }); on.text(' late'); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'go' });
  await new Promise(r => setTimeout(r, 30));
  assert.ok(s.engine.state().busy.includes(id));
  s.engine.remove(id);
  assert.equal(s.engine.state().busy.length, 0); assert.equal(s.engine.state().works.length, 0); assert.equal(s.engine.state().bin.length, 1);
  release(); await new Promise(r => setTimeout(r, 40));
  assert.equal(s.engine.state().works.length, 0); assert.equal(s.store.get('work:' + id), undefined);
  s.engine.restore(id);
  const msg = s.one().segs[0].m[1];
  assert.equal(msg.t, 'written so far'); assert.equal(msg.cut, true); assert.equal(msg.live, undefined);
  s.end();
});
test('wipe empties the bin and a deleted chat of a removed space restores with its folder', async () => {
  const s = setup((r, on) => { on.text('a'); return ok; });
  s.engine.settings({ spaces: [{ id: 'b', name: 'Bio' }] });
  const id = await s.engine.send({ sp: 'b', ai: 'claude', text: 'go' }); await s.idle();
  const was = s.engine.folder(id);
  s.engine.remove(id); s.engine.settings({ spaces: [] });
  s.engine.restore(id); assert.equal(s.engine.folder(id), was);
  const id2 = await s.engine.send({ ai: 'claude', text: 'two' }); await s.idle();
  s.engine.remove(id); s.engine.remove(id2);
  assert.equal(s.engine.state().bin.length, 2);
  s.engine.purge(); assert.equal(s.engine.state().bin.length, 0);
  const id3 = await s.engine.send({ ai: 'claude', text: 'three' }); await s.idle();
  s.engine.remove(id3); assert.equal(s.engine.state().works.length, 0); assert.equal(s.engine.state().bin.length, 1);
  s.engine.wipe();
  assert.equal(s.engine.state().bin.length, 0); assert.deepEqual(s.store.keys('bin:'), []); assert.deepEqual(s.store.keys('binhead:'), []);
  s.end();
});
test('deleting and restoring a synced chat keeps Synced chats in sync and avoids duplicate links', async () => {
  const list = [{ ai: 'claude', id: 'c1', title: 'Outside', cwd: '', at: 5 }];
  const s = setup((r, on) => { on.text('ok'); return ok; }, { sync: () => ({ lists: { claude: list, chatgpt: [], gemini: [] }, read: async () => [{ r: 'you', t: 'q', at: 1 }, { r: 'ai', t: 'a', at: 2 }], use() {}, close() {} }) });
  const cid = s.engine.state().chats.claude[0].id;
  const w1 = await s.engine.edit(cid, { label: 'Keep' });
  assert.equal(s.engine.state().chats.claude.length, 0);
  s.engine.remove(w1); assert.equal(s.engine.state().chats.claude.length, 1);
  s.engine.restore(w1); assert.equal(s.engine.state().chats.claude.length, 0); assert.deepEqual(s.store.get('work:' + w1).link, { ai: 'claude', id: 'c1' });
  s.engine.remove(w1); assert.equal(s.engine.state().chats.claude.length, 1);
  const w2 = await s.engine.edit(cid, { label: 'Again' });
  assert.equal(s.engine.state().chats.claude.length, 0);
  s.engine.restore(w1);
  assert.equal(s.engine.state().works.length, 2); assert.equal(s.engine.state().chats.claude.length, 0);
  assert.equal(s.store.get('work:' + w1).link, undefined); assert.deepEqual(s.store.get('work:' + w2).link, { ai: 'claude', id: 'c1' });
  s.end();
});
test('a chat deleted for good does not come back from the AI program that keeps a copy', async () => {
  let own; const s = setup((r, on) => { on.session('mine-1'); on.text('a'); return ok; }, { sync: o => { own = o.own; return { lists: { claude: [], chatgpt: [], gemini: [] }, use() {}, close() {} }; } });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.ok(own().has('mine-1'));
  s.engine.remove(id); assert.ok(own().has('mine-1')); s.engine.purge(id); assert.ok(own().has('mine-1')); s.end();
});
const nap = ms => new Promise(r => setTimeout(r, ms));
test('a message sent during the work is read in the same answer, and one that comes too late is read right after', async () => {
  let free, late; const told = [];
  const s = setup(async (r, on, n) => { on.session('s'); on.text('a' + n); if (n === 1) await new Promise(x => { free = x; }); on.text('b' + n); return ok; }, { steer: async (t, heard) => { if (late) return false; told.push(t); heard(); return true; } });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(30);
  await s.engine.send({ id, ai: 'claude', text: 'also this' }); await nap(20);
  assert.deepEqual(told, ['also this']); assert.equal(s.one().queue.length, 0);
  late = true; await s.engine.send({ id, ai: 'claude', text: 'too late' }); await nap(20); assert.equal(s.one().queue[0].now, true);
  await s.engine.send({ id, ai: 'gemini', text: 'for another AI' }); await s.engine.send({ id, ai: 'claude', text: '/explain it' }); assert.equal(s.runs.length, 1);
  free(); await nap(80); await s.idle();
  assert.deepEqual(s.runs.map(r => r.ai), ['claude', 'claude', 'gemini', 'claude']); assert.equal(s.runs[1].text, 'too late');
  assert.deepEqual(s.one().segs[0].m.map(m => m.t), ['go', 'a1', 'also this', 'b1', 'too late', 'a2b2']); assert.equal(s.one().queue.length, 0); s.end();
});
test('a waiting message can be taken back until it is read: held here, or already handed over', async () => {
  for (const kind of ['held', 'handed', 'mail']) {
    let free; const told = [], back = [], x = { steer: async t => { told.push(t); return kind !== 'mail'; }, unsteer: async id => { back.push(id); return true; }, ...(kind === 'held' && { hold: 5000 }) };
    const s = setup(async (r, on, n) => { on.text('a' + n); if (n === 1) await new Promise(y => { free = y; }); return ok; }, x);
    const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(30); await s.engine.send({ id, ai: 'claude', text: 'wrong words' }); await nap(20);
    const q = s.one().queue[0]; assert.equal(q.now, true); assert.deepEqual(await s.engine.takeBack(id, q.id), { text: 'wrong words', files: [], ai: 'claude' });
    assert.equal(s.one().queue.length, 0); assert.deepEqual(told, kind === 'held' ? [] : ['wrong words']); assert.deepEqual(back, kind === 'handed' ? [q.id] : []); assert.equal(await s.engine.takeBack(id, q.id), null);
    free(); await nap(40); await s.idle(); assert.equal(s.runs.length, 1, kind); assert.equal(s.one().segs[0].m.filter(m => m.r === 'you').length, 1); s.end();
  }
});
test('a message that was read cannot be taken back, and a held one does not wait after the answer ends', async () => {
  let free, hear; const s = setup(async (r, on, n) => { on.text('a' + n); if (n === 1) await new Promise(y => { free = y; }); return ok; }, { steer: async (t, heard) => { hear = heard; return true; }, unsteer: async () => false });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(30); await s.engine.send({ id, ai: 'claude', text: 'more' }); await nap(20); const q = s.one().queue[0];
  assert.equal(await s.engine.takeBack(id, q.id), null); assert.equal(s.one().queue.length, 1); hear(); assert.equal(s.one().queue.length, 0); free(); await s.idle(); s.end();
  const h = setup(async (r, on, n) => { on.text('a' + n); if (n === 1) await new Promise(y => { free = y; }); return ok; }, { steer: async () => false, hold: 60000 });
  const b = await h.engine.send({ ai: 'claude', text: 'go' }); await nap(30); await h.engine.send({ id: b, ai: 'claude', text: 'then this' }); await nap(10); free(); await nap(60); await h.idle(); assert.ok(h.runs[1].text.endsWith('then this')); h.end();
});
test('a message waits for your answer where the AI would drop its turn', async () => {
  let free; const told = [], s = setup(async (r, on) => { on.text('a'); await on.ask({ kind: 'tool', name: 'run command', detail: 'sleep 25' }); await new Promise(y => { free = y; }); return ok; }, { steer: async (t, heard) => { told.push(t); heard(); return true; }, hold: 20, patient: true });
  const keep = setup.onAsk; setup.onAsk = null; const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(40); await s.engine.send({ id, ai: 'claude', text: 'also' }); await nap(500);
  const a = s.engine.state().asks[0]; assert.ok(a); assert.deepEqual(told, []); s.engine.answer(a.id, { ok: true }); await nap(900); assert.deepEqual(told, ['also']); free(); await s.idle(); setup.onAsk = keep; s.end();
});
test('stopping keeps a message that was not read', async () => {
  const s = setup(async (r, on) => { on.text('a'); await nap(60); return { ok: false, error: 'Stopped.' }; }, { steer: async () => true });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(20); await s.engine.send({ id, ai: 'claude', text: 'unread' }); await nap(5); s.engine.stop(id); await s.idle();
  assert.deepEqual(s.one().queue.map(q => [q.text, q.now, q.id]), [['unread', undefined, undefined]]); assert.equal(s.runs.length, 1); s.end();
});
test('/btw is answered at once, beside the work, and the AI at work never sees it', async () => {
  let free; const s = setup(async (r, on, n) => { if (r.consult) { on.text('It is at step two.'); return ok; } on.session('s'); on.tool({ name: 'Read', detail: 'plan.md' }); on.text('one '); if (n === 1) await new Promise(x => { free = x; }); on.text('two'); return ok; });
  const id = await s.engine.send({ ai: 'claude', text: 'go' }); await nap(30);
  await s.engine.send({ id, ai: 'claude', text: '/btw how far is it?' }); await nap(40);
  assert.ok(s.engine.state().busy.includes(id)); assert.equal(s.runs[1].consult, 'ask'); assert.match(s.runs[1].text, /User: go[\s\S]*plan\.md[\s\S]*how far is it\?$/);
  free(); await s.idle(); const m = s.one().segs[0].m; assert.deepEqual(m.filter(x => x.r === 'ai').map(x => x.t), ['one two']);
  assert.deepEqual(m.filter(x => x.r === 'aside').map(x => [x.q, x.t, x.btw]), [['how far is it?', 'It is at step two.', true]]);
  await s.engine.send({ id, ai: 'gemini', text: 'next' }); await s.idle(); assert.doesNotMatch(s.runs.at(-1).text, /how far|step two/);
  await assert.rejects(s.engine.send({ id, ai: 'claude', text: '/btw' }), /Add your question/); s.end();
});
test('agents report to the lead by themselves, and it is free until then', async () => {
  let out, clash, open; const s = setup(async (r, on, n) => {
    if (r.consult) { await new Promise(x => { open = x; }); on.text('report'); return ok; }
    on.session('s'); if (/agent_reports/.test(r.text)) { on.text('merged'); return ok; } if (n > 2) { on.text('hello'); return ok; }
    const part = { ai: 'gemini', title: 'A', brief: 'a', files: ['a.txt'] }; out = (await callHub(r, 'run_agents', { tasks: [part] })).content[0].text; clash = (await callHub(r, 'run_agents', { tasks: [part] })).content[0].text; on.text('They are running.'); return ok;
  }, { steer: async () => false });
  s.engine.settings({ relay: 'allow', edits: 'allow' }); const id = await s.engine.send({ ai: 'claude', text: 'go' }); for (let i = 0; !(clash && open); i++) { if (i > 1500) throw new Error('nothing started'); await nap(10); }
  assert.match(out, /^Started: "A" \(Claude\)/); assert.match(clash, /both write a\.txt/); assert.ok(s.engine.state().busy.includes(id));
  await s.engine.send({ id, ai: 'claude', text: 'are you there?' }); await nap(40); assert.equal(s.runs.filter(r => !r.consult).at(-1).text, 'are you there?');
  open(); await s.idle(); const last = s.runs.at(-1); assert.match(last.text, /## A \(Claude, thread \w+\)\n[\s\S]*report/); assert.equal(last.session, 's'); assert.equal(s.one().segs[0].m.at(-1).t, 'merged'); s.end();
});
test('Gemini consult permit blocks rawInput escapes and .env reads while allowing empty search path', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-gem-')), cwd = path.join(root, 'work'), away = path.join(root, 'away');
  fs.mkdirSync(cwd); fs.mkdirSync(away); fs.writeFileSync(path.join(cwd, 'ok.js'), '1'); fs.writeFileSync(path.join(cwd, '.env'), 'K=1');
  fs.symlinkSync(away, path.join(cwd, 'out'), 'junction');
  const permit = geminiPermit({ cwd, consult: 'agent' }), cur = { on: { ask: async () => assert.fail('consult never asks') } }, allow = t => permit({ toolCall: t }, cur);
  try {
    assert.equal(await permit({ toolCall: { kind: 'search', rawInput: {} } }, null), false);
    assert.equal(await allow({ kind: 'search', rawInput: {} }), true);
    assert.equal(await allow({ kind: 'search', rawInput: { SearchPath: '' } }), true);
    assert.equal(await allow({ kind: 'search', rawInput: { SearchDirectory: '.' } }), true);
    assert.equal(await allow({ kind: 'search', rawInput: { SearchDirectory: '../away' } }), false);
    assert.equal(await allow({ kind: 'search', rawInput: { directories: ['.', '../away'] } }), false);
    assert.equal(await allow({ kind: 'search', rawInput: { folder: 'out' } }), false);
    assert.equal(await allow({ kind: 'search', rawInput: { path: '.env' } }), false);
    assert.equal(await allow({ kind: 'read', locations: [{ path: path.join(cwd, 'ok.js') }], rawInput: {} }), true);
    assert.equal(await allow({ kind: 'read', locations: [{ path: path.join(cwd, '.env') }], rawInput: {} }), false);
    assert.equal(await allow({ kind: 'read', locations: [{ path: path.join(cwd, 'ok.js') }], rawInput: { file_path: '.env.local' } }), false);
    assert.equal(await allow({ kind: 'read', locations: [{ path: path.join(cwd, 'ok.js') }], rawInput: { AbsolutePath: path.join(cwd, 'out', 'secret.txt') } }), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('codexOpen and agyOpen time out and kill child when initialize fails or stalls', async () => {
  const { EventEmitter } = require('node:events');
  const make = reply => {
    const child = Object.assign(new EventEmitter(), { errors: '', stdout: Object.assign(new EventEmitter(), { setEncoding() { return this; } }), stderr: new EventEmitter() });
    child.stdin = { write(s) { if (reply) queueMicrotask(() => child.stdout.emit('data', JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(s).id, ...reply }) + '\n')); } };
    return child;
  };
  let killed = 0; const stop = () => { killed++; };
  await assert.rejects(codexOpen({}, {}, null, { ms: 20, spawn: () => make(null), kill: stop }), /did not answer/);
  assert.equal(killed, 1);
  await assert.rejects(codexOpen({}, {}, null, { ms: 500, spawn: () => make({ error: { code: -1, message: 'bad init' } }), kill: stop }), /bad init/);
  assert.equal(killed, 2);
  await assert.rejects(agyOpen('.', {}, '', null, { ms: 20, spawn: () => make(null), kill: stop }), /did not answer/);
  assert.equal(killed, 3);
  await assert.rejects(agyOpen('.', {}, '', null, { ms: 500, spawn: () => make({ error: { code: -1, message: 'acp denied' } }), kill: stop }), /acp denied/);
  assert.equal(killed, 4);
});
test('Claude reports modelUsage contextWindow before turn resolves without awaiting get_context_usage', async () => {
  const { EventEmitter } = require('node:events'), seen = [], requests = [];
  const child = Object.assign(new EventEmitter(), { errors: '', stdout: Object.assign(new EventEmitter(), { setEncoding() { return this; } }), stderr: new EventEmitter() });
  child.stdin = { write(s) {
    const m = JSON.parse(s);
    if (m.type === 'control_request') { requests.push(m.request.subtype); return; }
    queueMicrotask(() => {
      child.stdout.emit('data', JSON.stringify({ type: 'system', subtype: 'init', model: 'claude-opus-4-7[1m]', session_id: 's1' }) + '\n');
      child.stdout.emit('data', JSON.stringify({ type: 'result', is_error: false, result: 'hello', usage: { input_tokens: 10, output_tokens: 5 }, modelUsage: { 'claude-opus-4-7[1m]': { contextWindow: 1000000 } } }) + '\n');
    });
  } };
  const conn = connect('claude', { cwd: '.', spawn: () => child, kill: () => child.emit('close') });
  const r = await conn.turn('hi', { text() {}, session() {}, context: c => seen.push(c) });
  assert.equal(r.ok, true); assert.deepEqual(seen, [{ size: 1000000 }]); assert.deepEqual(requests, ['get_context_usage']);
  conn.close();
});
test('Plait’s own server answers over a real connection', async () => { // the other tests reach it without one, see local.js
  const hub = require('../src/hub').createHub(async () => 'x', () => [{ name: 'a' }]), { url, token } = await hub.open({}), ask = (auth, body) => new Promise((ok, no) => { const q = require('node:http').request(url, { method: 'POST', headers: { authorization: 'Bearer ' + auth } }, r => { let t = ''; r.on('data', d => { t += d; }).on('end', () => ok([r.statusCode, t])); }); q.on('error', no).end(body || JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })); });
  assert.deepEqual(JSON.parse((await ask(token))[1]).result.tools, [{ name: 'a' }]); assert.equal((await ask('wrong'))[0], 401); assert.equal((await ask(token, 'null'))[0], 400); hub.close();
});
test.after(() => new Promise(r => setTimeout(r, 300))); // see viewer.test.js
test('one list says which files hold secrets, and code about secrets is not one', () => {
  const { secret, suspect, patterns } = require('../src/secrets');
  for (const f of ['.env', 'a/.env.local', 'prod.env.local', 'x/id_rsa', 'k.pem', 'credentials.json', 'notes/password.txt', 'C:\\a\\.npmrc', 'b/.aws/credentials', 'k.pem.']) assert.ok(secret(f), f);
  for (const f of ['.env.example', 'src/secrets.js', 'password-reset.ts', 'tokenizer.md', 'lecture.pdf']) assert.ok(!secret(f), f);
  assert.ok(suspect('my passwords list.docx')); assert.ok(!suspect('lecture.pdf'));
  assert.equal(patterns('deny')['*credentials.json'], 'deny'); assert.equal(patterns('ask')['*.pem'], 'ask');
});
