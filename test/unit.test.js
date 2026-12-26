const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { catchUp, compose, command, brief, title, register } = require('../src/lib');
const { createEngine } = require('../src/engine'), { createHub, tools } = require('../src/hub'), { createStore } = require('../src/store');
const custom = require('../src/custom');
const { refusal, claudeWindows, codexWindows, agyWindows } = require('../src/ais');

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
  assert.match(c.text, /four/); assert.doesNotMatch(c.text, /xxx/); assert.match(c.text, /older messages were left out/);
  w.segs[1].m[1].t = 'y'.repeat(500); assert.equal(catchUp(w, 'gemini', Infinity, 60).count, 1);
});
test('commands', () => {
  assert.deepEqual(command('@gemini is it so?'), { cmd: 'ask', ai: 'gemini', text: 'is it so?' });
  assert.deepEqual(command('/ask ChatGPT, why'), { cmd: 'ask', ai: 'chatgpt', text: 'why' });
  assert.deepEqual(command('/compare a\nb'), { cmd: 'compare', text: 'a\nb' });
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
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { const c = { dead: !more.warm, async turn(text, on) { const r = { ai, ...o, text }; runs.push(r); await null; return script(r, on, runs.length); }, close() { c.dead = true; } }; opened.push(c); return c; } }, secret = {};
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
  assert.equal(said[0], 401); assert.equal(said[1], 4); assert.equal(said[2].content[0].text, '42');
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
  assert.deepEqual(s.runs.map(r => [r.ai, !!r.consult]), [['chatgpt', true], ['gemini', true], ['claude', false]]); assert.match(s.runs[2].text, /^best\?[\s\S]*from chatgpt[\s\S]*from gemini/); s.end();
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
  const w = s.engine.remove(id); assert.deepEqual(s.engine.find('photo'), [[]]); s.engine.restore(w); assert.deepEqual(s.engine.find('photo'), [[id]]); s.engine.wipe(); assert.equal(s.engine.state().works.length, 0);
  s.store.set('work:old', { id: 'old', t: 'Before', files: [], sessions: {}, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'cells' }] }] }); const again = createStore(path.join(s.dir, 't.db')); assert.deepEqual(again.find('cell'), ['old']); assert.equal(again.get('head:old').last, 'cells'); again.close(); s.end();
});
test('a team: approved once, at most two agents per AI, and a failed part moves to another chosen AI', async () => {
  let now = 0, top = 0, out, card; const s = setup(async (r, on) => {
    if (r.consult) { now++; top = Math.max(top, now); await new Promise(x => setTimeout(x, 30)); now--; if (r.ai === 'gemini') return { ok: false, error: 'broken' }; on.text('did ' + r.text); return ok; }
    const q = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ id: 1, method: 'tools/call', params: { name: 'run_agents', arguments: { tasks: [{ ai: 'gemini', title: 'A', brief: 'a' }, { ai: 'self', title: 'B', brief: 'b' }, { ai: 'self', title: 'C', brief: 'c' }, { ai: 'chatgpt', title: 'D', brief: 'd' }] } } }) });
    out = JSON.parse((await q.text()).match(/data: (.*)/)[1]).result; on.text('merged'); return ok;
  }); await s.engine.refresh(); setup.onAsk = (e, a) => { card = a; e.answer(a.id, { ok: true }); };
  await s.engine.send({ ai: 'claude', text: '/swarm big job' }); await s.idle();
  assert.match(s.runs[0].text, /You lead a team[\s\S]*Task:\nbig job/); assert.equal(card.kind, 'team'); assert.equal(card.tasks.length, 4); assert.ok(top <= 4);
  assert.match(out.content[0].text, /## A \((Claude|ChatGPT)\)\ndid a[\s\S]*## B \(Claude\)\ndid b[\s\S]*## D \(ChatGPT\)\ndid d/); assert.equal(s.runs[1].consult, 'agent');
  setup.onAsk = (e, a) => e.answer(a.id, { ok: false }); await s.engine.send({ ai: 'claude', text: '/swarm again' }); await s.idle(); assert.equal(out.isError, true);
  s.engine.settings({ relay: 'off' }); await s.engine.send({ ai: 'claude', text: '/swarm x' }); await s.idle(); assert.match(JSON.stringify(s.engine.state().works), /turned off in Settings/); setup.onAsk = null; s.end();
});
test('your own skills: one AI gets the instructions only, a team skill also gets the lead', async () => {
  const s = setup((r, on) => { on.text('x'); return ok; }); await s.engine.send({ ai: 'claude', text: '/quiz cells' }); await s.idle(); await s.engine.send({ ai: 'claude', text: '/council is it?' }); await s.idle();
  assert.match(s.runs[0].text, /^Quiz me[\s\S]*cells$/); assert.match(s.runs[1].text, /^You lead a team[\s\S]*is it\?$/); assert.equal(s.runs[0].light, true); s.end();
});
