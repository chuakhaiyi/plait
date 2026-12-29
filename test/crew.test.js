// Threads that stay on: which one a message belongs to, that it goes back there, and which model a part gets.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crew = require('../src/crew'), custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store');
const ok = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' }, MODELS = { claude: [{ id: 'opus', name: 'Opus 5.6' }, { id: 'sonnet', name: 'Sonnet 5.6' }, { id: 'haiku', name: 'Haiku 5.5' }], chatgpt: [{ id: 'gpt-6-luna', name: 'GPT-6-Luna' }, { id: 'gpt-7-pro', name: 'GPT-7 Pro', cost: 'paid' }] };
function setup(script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-c-')), store = createStore(path.join(dir, 't.db')), runs = [];
  const ais = { info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }), connect(ai, o) { const c = { dead: true, turn: async (text, on) => { const r = { ai, ...o, text }; runs.push(r); await null; return script(r, on, runs.length); }, close() {} }; return c; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } });
  return { store, runs, engine, one: () => store.get('work:' + engine.state().works[0].id), idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } }, end() { engine.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } };
}
const call = async (r, name, a) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }) }); return JSON.parse((await x.text()).match(/data: (.*)/)[1]).result; }, said = async (...a) => (await call(...a)).content[0].text;
const threads = w => w.segs.flatMap(s => s.m).filter(m => m.th);

test('a message is matched to the thread whose work it is about, and to none when it is not', () => {
  const T = (part, q, t, x) => ({ r: 'aside', th: true, ref: part.slice(0, 4), ai: 'claude', part, q, t, ...x }), L = [T('Sources on sleep and memory', 'Find peer reviewed papers about how sleep helps students remember', 'Walker 2017 and Diekelmann 2010 show that slow wave sleep strengthens memory.'), T('Login page styling', 'Restyle the login page', 'Changed the button and spacing in login.css', { files: ['ui/login.css'] }), T('Prices of rival apps', 'Compare what rival note apps cost', 'Notion costs 10 dollars, Obsidian is free.')];
  const of = t => crew.match(t, L).map(m => m.part);
  for (const [t, want] of [['Are any of the sleep papers newer than 2020?', L[0]], ['Make the login button bigger', L[1]], ['Does login.css still work in dark mode? The spacing looks wrong', L[1]], ['Which rival app has the lowest prices for students?', L[2]]]) assert.equal(of(t)[0], want.part, t);
  for (const t of ['Thanks, that works', 'Continue', 'Write the introduction of my essay about the French revolution', 'What is the weather in Paris?', 'Publish it']) assert.deepEqual(of(t), [], t);
  const w = { segs: [{ m: [...L, T('Stopped one here', 'x', 'y', { stopped: true }), T('Own helper', 'x', 'y', { own: true })] }] }; assert.equal(crew.able(w).length, 3);
  assert.equal(crew.adds('The user asks: which papers are newer than 2020?', 'Are any papers newer than 2020?'), ''); assert.equal(crew.adds('Keep it short, the exam is tomorrow.', 'Are any papers newer?'), 'Keep it short, the exam is tomorrow.');
  const k = { ...L[1], kind: 'code' }; assert.equal(crew.same({ title: 'Styling of the login page', kind: 'code', files: [] }, [k]), k); assert.equal(crew.same({ title: 'Other', kind: 'code', files: ['UI\\login.css'] }, [k]), k); assert.equal(crew.same({ title: 'Login page styling', kind: 'check', files: [] }, [{ ...k, kind: 'check' }]), null); assert.equal(crew.same({ title: 'Login page tests', kind: 'code', files: [] }, [k]), null);
});

test('your message goes to its thread, the thread answers in the chat, and the lead adds nothing', async () => {
  const s = setup(async (r, on, n) => {
    if (!r.hub) { on.tool?.({ name: 'Read', detail: 'papers.md' }); on.text(/goes on|main chat/.test(r.text) ? 'Yes, two of them.' : 'Found three papers on sleep.\nDONE'); return ok; }
    on.session('s'); if (n === 1) { await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'Find papers on sleep', kind: 'find' }] }); on.text('Here they are.'); return ok; }
    const ref = /id (\w{8})/.exec(r.text)?.[1]; if (ref) { on.tool({ name: 'mcp__plait__pass_on' }); r.got = await said(r, 'pass_on', { thread: ref, note: 'Keep it short.' }); on.text('I passed it on!'); } else on.text('Lead again'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.equal(threads(s.one()).length, 1);
  await s.engine.send({ id, ai: 'claude', text: 'Are any of the sleep papers newer than 2020?' }); await s.idle(); const w = s.one(), m = w.segs.flatMap(x => x.m), t = threads(w)[0], a = m.find(x => x.r === 'again');
  assert.ok(!w.error, w.error); assert.equal(threads(w).length, 1, 'no new thread'); assert.equal(a.pass, true); assert.equal(t.say.find(x => x.of === a.id).t, 'Yes, two of them.'); assert.equal(a.t, 'Yes, two of them.'); const notes = require('../src/handoff').catchUp(w, 'gemini').text; assert.equal(notes.split('Yes, two of them.').length, 2, 'told once'); assert.ok(notes.indexOf('newer than 2020') < notes.indexOf('Yes, two of them.')); assert.ok(!m.some(x => /passed it on/.test(x.t || '')), 'the lead is not heard');
  const back = s.runs.at(-1); assert.ok(!back.hub); assert.match(back.text, /sleep papers newer than 2020/); assert.match(back.text, /Keep it short/); assert.match(back.text, /Found three papers/); assert.match(back.text, /Read papers\.md/);
  await s.engine.send({ id, ai: 'claude', text: 'Thanks' }); await s.idle(); assert.match(s.runs.at(-1).text, /<thread_updates>[\s\S]*Yes, two of them/, 'the lead learns of it with the next message'); assert.equal(s.one().segs[0].m.at(-1).t, 'Lead again'); s.end();
});

test('the lead gives a thread its next task, and a repeated one goes back by itself', async () => {
  let say = [], step = 0; const s = setup(async (r, on) => {
    if (!r.hub) { on.text(`Part ${++step}\nDONE`); return ok; } on.session('s'); if (!/^t\d/m.test(r.text)) { on.text('read'); return ok; }
    const T = threads(s.one()), n = /^t(\d)/m.exec(r.text)[1], task = { 1: { title: 'Login page code', brief: 'Build it', kind: 'code' }, 2: { thread: T[0]?.ref, title: 'x', brief: 'Now the tests', kind: 'code' }, 3: { title: 'Code of the login page', brief: 'Fix it', kind: 'code' }, 4: { title: 'Fresh eyes', brief: 'Check it', kind: 'check' } }[n]; say.push(await said(r, 'run_agents', { tasks: [task] })); on.text('ok'); return ok;
  });
  await s.engine.refresh(); s.engine.settings({ relay: 'off' }); let id; for (const n of [1, 2, 3, 4]) { id = await s.engine.send({ id, ai: 'claude', text: 't' + n }); await s.idle(); }
  const w = s.one(), T = threads(w); assert.equal(T.length, 2, 'two threads for four tasks'); assert.deepEqual(T[0].say.map(x => x.t), ['Now the tests', 'Part 2\nDONE', 'Fix it', 'Part 3\nDONE']); assert.equal(T[0].say[0].by, 'claude'); assert.equal(T[0].t, 'Part 1\nDONE'); assert.match(say[1], new RegExp(`next task\\)\\nPart 2`)); assert.equal(w.segs[0].m.filter(m => m.r === 'again').length, 2); assert.ok(!threads(w).some(t => t.live)); s.end();
});

test('sources and texts use the middle model, hard work the strongest, and a model can be named', async () => {
  const out = []; const s = setup(async (r, on) => { if (!r.hub) { on.text('x\nDONE'); return ok; } on.session('s'); if (r.text.includes('reports')) return on.text('k'), ok; for (const t of [{ ai: 'self', kind: 'find' }, { ai: 'self', kind: 'code' }, { ai: 'self', kind: 'hard' }, { ai: 'self', kind: 'bulk' }, { kind: 'write', model: 'haiku' }, { kind: 'write', model: 'GPT-6-Luna' }, { kind: 'write', model: 'GPT-7 Pro' }, { kind: 'write', model: 'Grok 9' }]) out.push(await said(r, 'run_agents', { tasks: [{ title: `Part ${out.length} ${t.kind} ${t.model || ''}`, brief: 'b', ...t }] })); on.text('ok'); return ok; });
  await s.engine.refresh(); s.engine.settings({ models: { claude: 'opus' }, relay: 'allow' }); await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle();
  assert.deepEqual(s.runs.filter(r => !r.hub).map(r => [r.ai, r.model]), [['claude', 'sonnet'], ['claude', 'opus'], ['claude', 'opus'], ['claude', 'haiku'], ['claude', 'haiku'], ['chatgpt', 'gpt-6-luna']]); assert.match(out[6], /No model "GPT-7 Pro"/); assert.match(out[7], /Sonnet 5\.6/); s.end();
});

test('when the AI of a thread is gone, another takes the role over', async () => {
  let ref; const s = setup(async (r, on, n) => { if (!r.hub) { on.text(`${r.ai} here\nDONE`); return ok; } on.session('s'); if (n === 1) await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'Find papers', kind: 'find', ai: 'chatgpt' }] }); else await said(r, 'pass_on', { thread: ref }); on.text('ok'); return ok; });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); ref = threads(s.one())[0].ref; assert.equal(threads(s.one())[0].ai, 'chatgpt'); s.engine.settings({ off: { chatgpt: true } });
  await s.engine.send({ id, ai: 'claude', text: 'and now?' }); await s.idle(); const t = threads(s.one())[0]; assert.equal(t.ai, 'claude'); assert.match(t.say.at(-1).t, /claude here/); s.end();
});

test('a thread talking directly with the user can send its conclusion straight to the main chat via send_to_main', async () => {
  let offered = null, handoffReply = '', dupReply = '';
  const listTools = async r => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools.map(t => t.name); };
  const s = setup(async (r, on, n) => {
    if (n === 1) { on.session('s'); await call(r, 'run_agents', { tasks: [{ title: 'Architecture plan', brief: 'Plan the ACP refactor', kind: 'ideas' }] }); on.text('Plan thread opened.'); return ok; }
    if (n === 2) { assert.equal(r.hub, null); on.text('Initial plan ready.\nDONE'); return ok; }
    if (n === 3) {
      // Direct user reply in the thread gets a hub with ONLY send_to_main.
      assert.ok(r.hub);
      offered = await listTools(r);
      const [first, second] = await Promise.all([
        said(r, 'send_to_main', { message: 'Implement src/acp.js and track OpenCode in upkeep.js.' }),
        said(r, 'send_to_main', { message: 'Duplicate should be ignored.' }),
      ]);
      handoffReply = first;
      dupReply = second;
      on.text('Sent the plan to the main chat.');
      return ok;
    }
    // Main chat automatically picks up the handoff right after the thread turn ends.
    on.session('s');
    on.text('Implemented src/acp.js and upkeep.js.');
    return ok;
  });
  await s.engine.refresh();
  const id = await s.engine.send({ ai: 'claude', text: 'plan it' });
  await s.idle();
  const ref = threads(s.one())[0].ref;
  await s.engine.tell(id, ref, 'Tell the main chat to implement our conclusion');
  await s.idle();
  assert.deepEqual(offered, ['send_to_main']);
  assert.match(handoffReply, /Sent to the main chat/);
  assert.match(dupReply, /Already sent/);
  const w = s.one(), msgs = w.segs.flatMap(x => x.m), handoffMsg = msgs.find(m => m.r === 'you' && m.from);
  assert.ok(handoffMsg, 'handoff message recorded in main chat');
  assert.equal(handoffMsg.from.ref, ref);
  assert.equal(handoffMsg.from.part, 'Architecture plan');
  assert.equal(handoffMsg.t, 'Implement src/acp.js and track OpenCode in upkeep.js.');
  assert.equal(threads(w)[0].say.at(-1).sent, true);
  const mainRun = s.runs.at(-1);
  assert.match(mainRun.text, /sent from the thread "Architecture plan"/);
  assert.ok(!/pass_on/.test(mainRun.text), 'must not bounce handoff back to thread');
  assert.equal(msgs.at(-1).t, 'Implemented src/acp.js and upkeep.js.');
  // Manual toMain from UI when idle also starts the main chat directly and marks root sent.
  await s.engine.toMain(id, ref, 'Follow-up from thread button', 'root');
  await s.idle();
  assert.equal(threads(s.one())[0].sent, true);
  assert.equal(s.one().segs.flatMap(x => x.m).filter(m => m.from).length, 2);
  s.end();
});

test('talking to an older thread sends only a surgical patch instead of re-sending every message after it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-patch-')), store = createStore(path.join(dir, 't.db')), events = [];
  const ais = { info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { await null; if (!o.hub || o.thread) { on.text('Thread reply\nDONE'); return ok; } on.session('s'); if (text.includes('open thread')) await call({ hub: o.hub }, 'run_agents', { tasks: [{ title: 'Old thread', brief: 'Inspect gauge', kind: 'find' }] }); on.text('Main answer'); return ok; }, close() {} }; } };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'work') events.push(d); if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } });
  await engine.refresh();
  const id = await engine.send({ ai: 'claude', text: 'open thread' });
  await (async () => { while (engine.state().busy.length) await new Promise(r => setTimeout(r, 10)); })();
  // Add many subsequent main-chat messages after the thread.
  for (let i = 0; i < 12; i++) {
    await engine.send({ id, ai: 'claude', text: 'later message ' + i });
    while (engine.state().busy.length) await new Promise(r => setTimeout(r, 10));
  }
  const ref = threads(store.get('work:' + id))[0].ref;
  events.length = 0;
  await engine.tell(id, ref, 'Why 200K?');
  while (engine.state().busy.length) await new Promise(r => setTimeout(r, 10));
  const patched = events.filter(e => e.patch?.length);
  assert.ok(patched.length >= 1, 'emitted surgical thread patch');
  for (const e of patched) {
    assert.equal(e.patch.length, 1);
    assert.equal(e.patch[0].item.ref, ref);
    assert.ok(e.from[1] >= 20, `from should stay at end of chat, got ${e.from}`);
    assert.equal(e.segs.reduce((n, s) => n + s.m.length, 0), 0, 'must not re-send intervening messages');
  }
  engine.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});
