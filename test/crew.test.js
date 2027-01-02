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
// The tools an AI was given, and whether it is a thread that you wrote to yourself.
const names = async r => { if (!r.hub) return []; const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools.map(t => t.name); }, direct = async r => !!r.consult && (await names(r)).includes('send_to_main');
const threads = w => w.segs.flatMap(s => s.m).filter(m => m.th);

test('a message is matched to the thread whose work it is about, and to none when it is not', () => {
  const T = (part, q, t, x) => ({ r: 'aside', th: true, ref: part.slice(0, 4), ai: 'claude', part, q, t, ...x }), L = [T('Sources on sleep and memory', 'Find peer reviewed papers about how sleep helps students remember', 'Walker 2017 and Diekelmann 2010 show that slow wave sleep strengthens memory.'), T('Login page styling', 'Restyle the login page', 'Changed the button and spacing in login.css', { files: ['ui/login.css'] }), T('Prices of rival apps', 'Compare what rival note apps cost', 'Notion costs 10 dollars, Obsidian is free.')];
  const of = t => crew.match(t, L).map(m => m.part);
  for (const [t, want] of [['Are any of the sleep papers newer than 2020?', L[0]], ['Make the login button bigger', L[1]], ['Does login.css still work in dark mode? The spacing looks wrong', L[1]], ['Which rival app has the lowest prices for students?', L[2]]]) assert.equal(of(t)[0], want.part, t);
  for (const t of ['Thanks, that works', 'Continue', 'Write the introduction of my essay about the French revolution', 'What is the weather in Paris?', 'Publish it']) assert.deepEqual(of(t), [], t);
  // A long report shares common words with almost anything. That alone does not make a message its business.
  const long = T('How the project coordinator works', 'Research the feature', 'It can push files to GitHub, delete a folder, keep pictures in the project and fix the message box and settings of the app.'), far = [...L, long], talk = Array.from({ length: 10 }, (_, i) => `Look at the project again, part ${i}`);
  for (const t of ['Delete pasted pictures 5 to 9 from the project folder. Push this to GitHub', 'Fix the message box and the settings of the app']) assert.deepEqual(crew.match(t, far, talk), [], t); assert.equal(crew.match('Does the coordinator of that research work without a goal?', far)[0], long);
  const w = { segs: [{ m: [...L, T('Stopped one here', 'x', 'y', { stopped: true }), T('Own helper', 'x', 'y', { own: true })] }] }; assert.equal(crew.able(w).length, 3);
  assert.equal(crew.adds('The user asks: which papers are newer than 2020?', 'Are any papers newer than 2020?'), ''); assert.equal(crew.adds('Keep it short, the exam is tomorrow.', 'Are any papers newer?'), 'Keep it short, the exam is tomorrow.');
  const k = { ...L[1], kind: 'code' }; assert.equal(crew.same({ title: 'Styling of the login page', kind: 'code', files: [] }, [k]), k); assert.equal(crew.same({ title: 'Other', kind: 'code', files: ['UI\\login.css'] }, [k]), k); assert.equal(crew.same({ title: 'Login page styling', kind: 'check', files: [] }, [{ ...k, kind: 'check' }]), null); assert.equal(crew.same({ title: 'Login page tests', kind: 'code', files: [] }, [k]), null);
});

test('your message goes to its thread, the thread answers in the chat, and the lead adds nothing', async () => {
  const s = setup(async (r, on, n) => {
    if (r.consult) { on.tool?.({ name: 'Read', detail: 'papers.md' }); on.text(/goes on|main chat/.test(r.text) ? 'Yes, two of them.' : 'Found three papers on sleep.\nDONE'); return ok; }
    on.session('s'); if (n === 1) { await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'Find papers on sleep', kind: 'find' }] }); on.text('Here they are.'); return ok; }
    const ref = /id (\w{8})/.exec(r.text)?.[1]; if (ref) { on.tool({ name: 'mcp__plait__pass_on' }); r.got = await said(r, 'pass_on', { thread: ref, note: 'Keep it short.' }); on.text('I passed it on!'); } else on.text('Lead again'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); assert.equal(threads(s.one()).length, 1);
  await s.engine.send({ id, ai: 'claude', text: 'Are any of the sleep papers newer than 2020?' }); await s.idle(); const w = s.one(), m = w.segs.flatMap(x => x.m), t = threads(w)[0], a = m.find(x => x.r === 'again');
  assert.ok(!w.error, w.error); assert.equal(threads(w).length, 1, 'no new thread'); assert.equal(a.pass, true); assert.equal(t.say.find(x => x.of === a.id).t, 'Yes, two of them.'); assert.equal(a.t, 'Yes, two of them.'); const notes = require('../src/handoff').catchUp(w, 'gemini').text; assert.equal(notes.split('Yes, two of them.').length, 2, 'told once'); assert.ok(notes.indexOf('newer than 2020') < notes.indexOf('Yes, two of them.')); assert.ok(!m.some(x => /passed it on/.test(x.t || '')), 'the lead is not heard');
  const back = s.runs.at(-1); assert.ok(back.consult); assert.match(back.text, /sleep papers newer than 2020/); assert.match(back.text, /Keep it short/); assert.match(back.text, /Found three papers/); assert.match(back.text, /Read papers\.md/);
  await s.engine.send({ id, ai: 'claude', text: 'Thanks' }); await s.idle(); assert.match(s.runs.at(-1).text, /<thread_updates>[\s\S]*Yes, two of them/, 'the lead learns of it with the next message'); assert.equal(s.one().segs[0].m.at(-1).t, 'Lead again'); s.end();
});

test('the lead gives a thread its next task, and a repeated one goes back by itself', async () => {
  let say = [], step = 0; const s = setup(async (r, on) => {
    if (r.consult) { on.text(`Part ${++step}\nDONE`); return ok; } on.session('s'); if (!/^t\d/m.test(r.text)) { on.text('read'); return ok; }
    const T = threads(s.one()), n = /^t(\d)/m.exec(r.text)[1], task = { 1: { title: 'Login page code', brief: 'Build it', kind: 'code' }, 2: { thread: T[0]?.ref, title: 'x', brief: 'Now the tests', kind: 'code' }, 3: { title: 'Code of the login page', brief: 'Fix it', kind: 'code' }, 4: { title: 'Fresh eyes', brief: 'Check it', kind: 'check' } }[n]; say.push(await said(r, 'run_agents', { tasks: [task] })); on.text('ok'); return ok;
  });
  await s.engine.refresh(); s.engine.settings({ relay: 'off' }); let id; for (const n of [1, 2, 3, 4]) { id = await s.engine.send({ id, ai: 'claude', text: 't' + n }); await s.idle(); }
  const w = s.one(), T = threads(w); assert.equal(T.length, 2, 'two threads for four tasks'); assert.deepEqual(T[0].say.map(x => x.t), ['Now the tests', 'Part 2\nDONE', 'Fix it', 'Part 3\nDONE']); assert.equal(T[0].say[0].by, 'claude'); assert.equal(T[0].t, 'Part 1\nDONE'); assert.match(say[1], new RegExp(`next task\\)\\nPart 2`)); assert.equal(w.segs[0].m.filter(m => m.r === 'again').length, 2); assert.ok(!threads(w).some(t => t.live)); s.end();
});

test('sources and texts use the middle model, hard work the strongest, and a model can be named', async () => {
  const out = []; const s = setup(async (r, on) => { if (r.consult) { on.text('x\nDONE'); return ok; } on.session('s'); if (r.text.includes('reports')) return on.text('k'), ok; for (const t of [{ ai: 'self', kind: 'find' }, { ai: 'self', kind: 'code' }, { ai: 'self', kind: 'hard' }, { ai: 'self', kind: 'bulk' }, { kind: 'write', model: 'haiku' }, { kind: 'write', model: 'GPT-6-Luna' }, { kind: 'write', model: 'GPT-7 Pro' }, { kind: 'write', model: 'Grok 9' }]) out.push(await said(r, 'run_agents', { tasks: [{ title: `Part ${out.length} ${t.kind} ${t.model || ''}`, brief: 'b', ...t }] })); on.text('ok'); return ok; });
  await s.engine.refresh(); s.engine.settings({ models: { claude: 'opus' }, relay: 'allow' }); await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle();
  assert.deepEqual(s.runs.filter(r => r.consult).map(r => [r.ai, r.model]), [['claude', 'sonnet'], ['claude', 'opus'], ['claude', 'opus'], ['claude', 'haiku'], ['claude', 'haiku'], ['chatgpt', 'gpt-6-luna']]); assert.match(out[6], /No model "GPT-7 Pro"/); assert.match(out[7], /Sonnet 5\.6/); s.end();
});

test('when the AI of a thread is gone, another takes the role over', async () => {
  let ref; const s = setup(async (r, on, n) => { if (r.consult) { on.text(`${r.ai} here\nDONE`); return ok; } on.session('s'); if (n === 1) await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'Find papers', kind: 'find', ai: 'chatgpt' }] }); else await said(r, 'pass_on', { thread: ref }); on.text('ok'); return ok; });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); ref = threads(s.one())[0].ref; assert.equal(threads(s.one())[0].ai, 'chatgpt'); s.engine.settings({ off: { chatgpt: true } });
  await s.engine.send({ id, ai: 'claude', text: 'and now?' }); await s.idle(); const t = threads(s.one())[0]; assert.equal(t.ai, 'claude'); assert.match(t.say.at(-1).t, /claude here/); s.end();
});

test('a thread talking directly with the user can send its conclusion straight to the main chat via send_to_main', async () => {
  let offered = null, handoffReply = '', dupReply = '';
  const listTools = async r => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }); return (await x.json()).result.tools.map(t => t.name); };
  const s = setup(async (r, on, n) => {
    if (n === 1) { on.session('s'); await call(r, 'run_agents', { tasks: [{ title: 'Architecture plan', brief: 'Plan the ACP refactor', kind: 'ideas' }] }); on.text('Plan thread opened.'); return ok; }
    if (n === 2) { assert.deepEqual(await names(r), ['read_files']); on.text('Initial plan ready.\nDONE'); return ok; }
    if (n === 3) {
      // Direct user reply in the thread gets send_to_main, and no tools that start others.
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
  assert.deepEqual(offered, ['read_files', 'send_to_main']);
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
  const ais = { info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, turn: async (text, on) => { await null; if (o.consult) { on.text('Thread reply\nDONE'); return ok; } on.session('s'); if (text.includes('open thread')) await call({ hub: o.hub }, 'run_agents', { tasks: [{ title: 'Old thread', brief: 'Inspect gauge', kind: 'find' }] }); on.text('Main answer'); return ok; }, close() {} }; } };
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

test('background team stops cleanly on lead failure or Stop without overwriting chat data, and finishes on normal lead end', async () => {
  let mode = 'normal', agentStarted = false, leadTurn1Done = false, agentClosed = 0, finishAgent = null, seenReports = '';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-bg-')), store = createStore(path.join(dir, 't.db'));
  const ais = {
    info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }),
    connect(ai, o) {
      let endAgent = null;
      const isLead = !o.consult;
      return {
        dead: true,
        ...(isLead && { steer: async () => false }),
        turn: async (text, on) => {
          await null;
          if (!isLead) {
            agentStarted = true;
            if (mode === 'normal') { await new Promise(go => { finishAgent = go; }); on.text('Agent report.\nDONE'); return ok; }
            return new Promise(resolve => { endAgent = resolve; });
          }
          on.session('s');
          if (text.includes('<agent_reports>')) { seenReports = text; on.text('All done.'); return ok; }
          if (text.includes('after fail')) { on.text('Recovered cleanly.'); return ok; }
          await call({ hub: o.hub }, 'run_agents', { tasks: [{ title: 'Bg worker', brief: 'do work', kind: 'find', ai: 'self' }] });
          for (let i = 0; !agentStarted && i < 200; i++) await new Promise(r => setTimeout(r, 5));
          if (mode === 'fail') return { ok: false, error: 'Lead crashed' };
          on.text('Started.');
          leadTurn1Done = true;
          return ok;
        },
        close() { if (!isLead && endAgent) { agentClosed++; const fn = endAgent; endAgent = null; fn({ ok: false, error: 'Stopped.' }); } },
      };
    },
  };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } });
  const idle = async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } };
  await engine.refresh();
  // Normal lead end lets background team finish and deliver reports.
  const id1 = await engine.send({ ai: 'claude', text: 'normal run' });
  for (let i = 0; !finishAgent && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  finishAgent();
  await idle();
  assert.match(seenReports, /Agent report\./);
  assert.equal(store.get('work:' + id1).segs[0].m.at(-1).t, 'All done.');
  assert.equal(agentClosed, 0);
  // Lead failure aborts background team and does not overwrite later chat data.
  mode = 'fail'; agentStarted = false; agentClosed = 0;
  const id2 = await engine.send({ ai: 'claude', text: 'fail run' });
  await idle();
  assert.equal(agentClosed, 1, 'agent process closed on lead failure');
  assert.equal(store.get('work:' + id2).error, 'Lead crashed');
  await engine.send({ id: id2, ai: 'claude', text: 'after fail' });
  await idle();
  assert.equal(store.get('work:' + id2).segs[0].m.at(-1).t, 'Recovered cleanly.');
  // User Stop ends background team and unblocks waiting lead.
  mode = 'stop'; agentStarted = false; leadTurn1Done = false; agentClosed = 0;
  const id3 = await engine.send({ ai: 'claude', text: 'stop run' });
  for (let i = 0; (!agentStarted || !leadTurn1Done) && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  await new Promise(r => setTimeout(r, 10));
  engine.stop(id3);
  await idle();
  assert.equal(agentClosed, 1, 'agent process closed on Stop');
  engine.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('reply clears live on steered replies and drains queued m.later messages', async () => {
  let release1 = null, steerCount = 0, directTurn = 0, opened = 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-rep-')), store = createStore(path.join(dir, 't.db'));
  const ais = {
    info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }),
    connect(ai, o) {
      let curOn = null;
      const isDirect = !!o.consult && opened++ > 0; // the first one is its task, the next ones are yours
      return {
        dead: true,
        ...(isDirect && {
          steer: async (text, heard) => {
            steerCount++;
            if (steerCount === 1) { heard(); curOn?.text('Steered answer.'); return true; }
            return false;
          },
        }),
        turn: async (text, on) => {
          curOn = on; await null;
          if (!o.consult) { on.session('s'); await call({ hub: o.hub }, 'run_agents', { tasks: [{ title: 'Worker', brief: 'init', kind: 'find', ai: 'self' }] }); on.text('Opened.'); return ok; }
          if (!isDirect) { on.text('Initial report.\nDONE'); return ok; }
          directTurn++;
          if (directTurn === 1) { on.text('First part.'); await new Promise(go => { release1 = go; }); return ok; }
          on.text(text.includes('queued later msg') ? 'Drained answer.' : 'Unexpected.');
          return ok;
        },
        close() {},
      };
    },
  };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } });
  const idle = async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } };
  await engine.refresh();
  const id = await engine.send({ ai: 'claude', text: 'open' }); await idle();
  const ref = threads(store.get('work:' + id))[0].ref;
  await engine.tell(id, ref, 'first direct');
  for (let i = 0; !release1 && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  await engine.tell(id, ref, 'steered msg');
  await engine.tell(id, ref, 'queued later msg');
  release1();
  await idle();
  const t = threads(store.get('work:' + id))[0];
  assert.ok(t.say.every(x => !x.live), 'no steered reply left live: true');
  assert.ok(!t.later?.length, 'm.later drained');
  assert.ok(t.say.some(x => x.r === 'ai' && x.t === 'Steered answer.'), 'steered reply kept');
  assert.ok(t.say.some(x => x.r === 'ai' && x.t === 'Drained answer.'), 'queued m.later message answered');
  assert.ok(t.say.every(x => !x.error));
  engine.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('replying to a thread in an earlier segment emits deltas with that segment and message index', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-seg-')), store = createStore(path.join(dir, 't.db')), deltas = [];
  const ais = {
    info: async a => ({ state: 'ready', windows: [], commands: [], models: MODELS[a] || [], mcp: [], plugins: [] }),
    connect: (ai, o) => ({
      dead: true,
      turn: async (text, on) => {
        await null;
        if (await direct(o)) { on.text('Live delta text'); return ok; }
        if (o.consult) { on.text('Init.\nDONE'); return ok; }
        on.session('s');
        if (ai === 'claude') await call({ hub: o.hub }, 'run_agents', { tasks: [{ title: 'Early thread', brief: 'b', kind: 'find', ai: 'self' }] });
        on.text('Main reply');
        return ok;
      },
      close() {},
    }),
  };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit(t, d) { if (t === 'delta') deltas.push(d); if (t === 'asks') d.forEach(a => engine.answer(a.id, { ok: true })); } });
  const idle = async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); } };
  await engine.refresh();
  const id = await engine.send({ ai: 'claude', text: 'open thread' }); await idle();
  await engine.send({ id, ai: 'chatgpt', text: 'switch to second segment' }); await idle();
  const w0 = store.get('work:' + id), m = threads(w0)[0], mIdx = w0.segs[0].m.indexOf(m);
  assert.equal(w0.segs.length, 2);
  assert.ok(mIdx >= 0);
  deltas.length = 0;
  await engine.tell(id, m.ref, 'follow up'); await idle();
  assert.ok(deltas.length >= 1, 'emitted live deltas');
  assert.equal(deltas[0].s, 0, 'delta targets segment 0');
  assert.equal(deltas[0].m, mIdx, 'delta targets thread index in segment 0');
  assert.equal(deltas[0].t, 'Live delta text');
  engine.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('queueing a thread reply during h.shut preserves thread and routes it to the thread', async () => {
  let releaseMain = null, releaseSide = null, mainTurn = 0;
  const s = setup(async (r, on) => {
    if (r.consult && !await direct(r)) { on.text('Init.\nDONE'); return ok; }
    if (r.consult) {
      if (r.text.includes('side turn')) { await new Promise(go => { releaseSide = go; }); on.text('Side done.'); return ok; }
      on.text('Thread 2 got queued reply.');
      return ok;
    }
    on.session('s');
    mainTurn++;
    if (mainTurn === 1) {
      await call(r, 'run_agents', { tasks: [{ title: 'Thread A', brief: 'a', kind: 'find', ai: 'self' }, { title: 'Thread B', brief: 'b', kind: 'find', ai: 'self' }] });
      on.text('Ready.'); return ok;
    }
    if (mainTurn === 2) { await new Promise(go => { releaseMain = go; }); on.text('Main done.'); return ok; }
    on.text('Unexpected main.'); return ok;
  });
  await s.engine.refresh();
  const id = await s.engine.send({ ai: 'claude', text: 'setup two' }); await s.idle();
  const [tA, tB] = threads(s.one());
  await s.engine.send({ id, ai: 'claude', text: 'hold main' });
  for (let i = 0; !releaseMain && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  await s.engine.tell(id, tA.ref, 'side turn');
  for (let i = 0; !releaseSide && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  // Finish main while side thread A keeps h alive with h.shut === true.
  releaseMain();
  await new Promise(r => setTimeout(r, 30));
  await s.engine.tell(id, tB.ref, 'queued during shut');
  releaseSide();
  await s.idle();
  const w = s.one(), [, bAfter] = threads(w);
  assert.ok(bAfter.say?.some(x => x.r === 'ai' && x.t === 'Thread 2 got queued reply.'), 'queued reply ran inside Thread B');
  assert.ok(!w.segs.flatMap(x => x.m).some(m => m.r === 'you' && m.t === 'queued during shut'), 'did not leak thread reply into main chat');
  s.end();
});

test('send_to_main targets live AI reply, falls back from removed AI, and rolls back sent on error', async () => {
  let waitConcurrent = null, firstReply = '', dupReply = '', mainTurn = 0, threadTurn = 0;
  const s = setup(async (r, on) => {
    if (r.consult && !await direct(r)) { on.text('Initial plan.\nDONE'); return ok; }
    if (r.consult) {
      if (++threadTurn === 1) {
        on.text('Done handing off.');
        await new Promise(go => { waitConcurrent = go; });
        firstReply = await said(r, 'send_to_main', { message: 'Ship the fix.' });
        dupReply = await said(r, 'send_to_main', { message: 'Duplicate.' });
        return ok;
      }
      on.text('Drained note reply.');
      return ok;
    }
    on.session('s');
    if (++mainTurn === 1) {
      await call(r, 'run_agents', { tasks: [{ title: 'Planner', brief: 'plan', kind: 'ideas', ai: 'self' }] });
      on.text('Opened.'); return ok;
    }
    on.text('Main handled: ' + r.ai);
    return ok;
  });
  await s.engine.refresh();
  const id = await s.engine.send({ ai: 'claude', text: 'start work' }); await s.idle();
  const ref = threads(s.one())[0].ref;
  await s.engine.tell(id, ref, 'hand it off');
  for (let i = 0; !waitConcurrent && i < 200; i++) await new Promise(r => setTimeout(r, 5));
  // Concurrent tell appends { r: 'you' } to m.say before send_to_main runs.
  await s.engine.tell(id, ref, 'concurrent user note');
  waitConcurrent();
  await s.idle();
  assert.match(firstReply, /Sent to the main chat/);
  assert.match(dupReply, /Already sent/);
  const t1 = threads(s.one())[0];
  assert.equal(t1.say.find(x => x.r === 'ai' && x.t === 'Done handing off.').sent, true, 'marked live AI reply sent');
  assert.equal(t1.say.find(x => x.r === 'you' && x.t === 'concurrent user note').sent, undefined, 'did not mark user message sent');
  // Fallback when last segment's custom AI was removed.
  const cid = s.engine.addProvider({ name: 'TempAI', kind: 'opencode', hue: 100 });
  await s.engine.refresh(cid);
  await s.engine.send({ id, ai: cid, text: 'use temp ai' }); await s.idle();
  assert.equal(s.one().segs.at(-1).ai, cid);
  s.engine.dropProvider(cid);
  await s.engine.toMain(id, ref, 'Fallback handoff', 'root'); await s.idle();
  assert.equal(threads(s.one())[0].sent, true);
  assert.equal(s.one().segs.at(-1).ai, 'claude', 'fell back to ready AI after provider removal');
  // Rollback sent when send() fails.
  const idx = threads(s.one())[0].say.findLastIndex(x => x.r === 'ai' && !x.sent);
  assert.ok(idx >= 0);
  s.engine.settings({ off: { claude: true, chatgpt: true, gemini: true } });
  await assert.rejects(s.engine.toMain(id, ref, 'Will fail', idx), /turned off/);
  assert.equal(threads(s.one())[0].say[idx].sent, undefined, 'rolled back sent after error');
  s.end();
});

test('one thread answer sent by hand does not swallow the ones before it', async () => {
  let n = 0; const s = setup(async (r, on) => {
    if (!r.consult && /^go$/m.test(r.text)) { on.session('s'); await call(r, 'run_agents', { tasks: [{ title: 'Sleep', brief: 'Find papers', kind: 'find' }] }); }
    on.text(/talks to you directly/.test(r.text) ? `Reply ${++n}.` : 'ok'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); const ref = threads(s.one())[0].ref;
  for (const q of ['first question', 'second question']) { await s.engine.tell(id, ref, q); await s.idle(); }
  const m = () => threads(s.one())[0], base = m().told; assert.equal(base, 0, 'talking to a thread leaves the main AI unaware');
  await s.engine.toMain(id, ref, 'Reply 2.', 3); await s.idle();
  const got = s.runs.at(-1).text.match(/<thread_updates>[^]*<\/thread_updates>/)?.[0] || ''; assert.match(got, /Reply 1\./, 'the unsent one goes along'); assert.doesNotMatch(got, /Reply 2\./, 'the sent one is not told twice'); assert.equal(m().told, 4);
  await s.engine.send({ id, ai: 'claude', text: 'thanks' }); await s.idle(); assert.doesNotMatch(s.runs.at(-1).text, /<thread_updates>/); s.end();
});

test('a thread put away only leaves your list: the AI still knows it, gives it work, and then it comes back', async () => {
  const s = setup(async (r, on) => {
    if (r.consult) { on.text('Found it.\nDONE'); return ok; } on.session('s');
    if (/^go$/m.test(r.text)) await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'Find papers on sleep', kind: 'find' }, { title: 'Prices of rivals', brief: 'Compare the prices', kind: 'find' }] });
    if (/^again$/m.test(r.text)) r.got = await said(r, 'run_agents', { tasks: [{ title: 'Papers on sleep', brief: 'More papers', kind: 'find' }] });
    on.text('ok'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); const refs = threads(s.one()).map(m => m.ref), at = s.engine.state().works[0].at;
  assert.equal(s.engine.putAway(id, refs), 2); assert.equal(s.engine.putAway(id, refs), 0, 'only once'); assert.ok(threads(s.one()).every(m => m.away && m.t)); assert.equal(s.engine.state().works[0].at, at, 'the chat does not move up'); assert.equal(crew.able(s.one()).length, 2);
  await s.engine.send({ id, ai: 'claude', text: 'again' }); await s.idle(); assert.match(s.runs.find(r => r.got).got, /thread \w{8}, next task/); assert.equal(threads(s.one()).length, 2, 'no new thread'); assert.deepEqual(threads(s.one()).map(m => !!m.away), [false, true]);
  assert.equal(s.engine.putAway(id, [refs[1]], false), 1); assert.equal(s.engine.putAway(id, refs), 2);
  await s.engine.tell(id, refs[0], 'One more question'); await s.idle(); assert.ok(!threads(s.one())[0].away, 'writing to it brings it back'); assert.throws(() => s.engine.putAway(id, ['nope']), /no longer/); s.end();
});

test('before a new thread opens for work an earlier one knows, the lead is asked once', async () => {
  const s = setup(async (r, on) => {
    if (r.consult) { on.text('Slow wave sleep strengthens memory in students.\nDONE'); return ok; } on.session('s');
    if (/^go$/m.test(r.text)) await call(r, 'run_agents', { tasks: [{ title: 'Papers on sleep and memory', brief: 'Find papers about how sleep helps students remember', kind: 'find' }] });
    if (/^more$/m.test(r.text)) { const T = [{ title: 'Newer sleep papers', brief: 'Look for newer papers about sleep and how students remember', kind: 'find' }, { title: 'Bus times', brief: 'When the last bus leaves', kind: 'find' }]; r.got = [await said(r, 'run_agents', { tasks: T })]; r.count = threads(s.one()).length; r.got.push(await said(r, 'run_agents', { tasks: T })); }
    on.text('ok'); return ok;
  });
  await s.engine.refresh(); const id = await s.engine.send({ ai: 'claude', text: 'go' }); await s.idle(); const ref = threads(s.one())[0].ref; s.engine.putAway(id, [ref]);
  await s.engine.send({ id, ai: 'claude', text: 'more' }); await s.idle(); const r = s.runs.find(r => r.got); assert.match(r.got[0], /^Nothing is started yet/); assert.ok(r.got[0].includes(ref)); assert.doesNotMatch(r.got[0], /Bus times/); assert.equal(r.count, 1);
  assert.doesNotMatch(r.got[1], /Nothing is started/, 'the lead decides'); assert.equal(threads(s.one()).length, 3); s.end();
});

test('an AI that joins later is told of the threads, also of the ones put away', () => {
  const long = 'Something about the essay that takes room. '.repeat(400), m = [{ r: 'you', t: 'go' }, { r: 'aside', th: true, ref: 'aaaa1111', ai: 'claude', part: 'Papers on sleep', q: 'q', t: 'Found.', away: 5 }]; for (let i = 0; i < 40; i++) m.push({ r: 'you', t: long }, { r: 'ai', t: long });
  assert.match(require('../src/handoff').catchUp({ id: 'w', t: 'Essay', files: [], sessions: {}, segs: [{ ai: 'claude', m }] }, 'gemini').text, /Threads \(each keeps[^\n]*Papers on sleep[^\n]*aaaa1111/);
});
