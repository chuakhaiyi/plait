// What an AI at an address can do besides files: commands that keep running, a plan the user sees, and searching the web.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { createBackground, MOST } = require('../src/background'), custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), { doing } = require('../ui/doing');
// A command under our control: say(text) prints, end(ok) ends it.
function stage() { const L = []; return { L, run: (cmd, cwd, secs, born, heard) => new Promise(done => { let out = ''; const j = { cmd, secs, say(t) { out += t; heard(); }, end(ok = true) { done({ ok, out }); }, halted: false }; born(() => { j.halted = true; done({ ok: false, out: out + '\nStopped.' }); }, () => out); L.push(j); }) }; }
const last = j => j.messages.at(-1).content;
async function provider(answer, run) {
  const seen = [], srv = http.createServer((q, a) => { let b = ''; q.on('data', d => { b += d; }).on('end', async () => { if (q.url.endsWith('/models')) return a.end('{"data":[{"id":"m","context_length":100000}]}'); const j = JSON.parse(b); seen.push(j); const r = await answer(j, seen.length); a.end(['data: ' + JSON.stringify({ choices: [{ delta: { content: r.text || null, tool_calls: r.calls?.map(([name, args], i) => ({ index: i, id: `c${seen.length}_${i}`, function: { name, arguments: JSON.stringify(args) } })) } }] }), 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}', 'data: [DONE]', ''].join('\n\n')); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-b-')); try { await run({ seen, dir, url: `http://127.0.0.1:${srv.address().port}/v1` }); } finally { srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}

test('a command in the background is seen, waited for, told about once and stopped with its chat', async () => {
  const s = stage(), told = [], B = createBackground({ run: s.run, changed: L => told.push(L) }), one = B.of('w1', 'x'), other = B.of('w2', 'x');
  const start = one.start('npm run dev', '.'); s.L[0].say('ready on 3000'); assert.match(await start, /Started in the background as b1[\s\S]*ready on 3000/); assert.equal(s.L[0].secs, Infinity); assert.equal(B.list()[0].tail, 'ready on 3000');
  const wait = one.check({ id: 'B1', wait: 60, until: 'compiled' }); s.L[0].say('\nCompiled'); assert.match(await wait, /still running[\s\S]*Compiled/); await assert.rejects(other.check({ id: 'b1' }), /no command b1/); assert.match(one.still(), /b1 npm run dev/); assert.equal(one.news(), '');
  s.L[0].end(false); await new Promise(r => setImmediate(r)); assert.match(one.news(), /b1, npm run dev, is over\. It has ended with a fault/); assert.equal(one.news(), ''); assert.deepEqual(told.at(-1), []);
  const again = one.start('watch', '.'), far = other.start('far', '.'); await Promise.all([again, far]); assert.match(await one.check({ id: 'b2', stop: true }), /It was stopped/); B.drop('w2'); assert.ok(s.L[2].halted); assert.equal(one.news(), ''); B.close();
});
test('stopping an answer ends only what that answer started, and there is a most', async () => {
  const s = stage(), B = createBackground({ run: s.run }); await B.of('w', 'x').start('old', '.'); const now = B.of('w', 'x'); await Promise.all(Array.from({ length: MOST - 1 }, () => now.start('new', '.'))); await assert.rejects(now.start('more', '.'), /run in the background already/); now.drop(); assert.deepEqual(s.L.map(j => j.halted), [false, ...Array(MOST - 1).fill(true)]); B.close(); assert.ok(s.L[0].halted);
});
test('a real server starts, answers and is gone after it is stopped', { skip: process.platform !== 'win32' }, async () => {
  const B = createBackground(), me = B.of('w', 'x'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-b-')); fs.writeFileSync(path.join(dir, 's.js'), "const s=require('http').createServer((q,a)=>a.end('up')).listen(0,'127.0.0.1',()=>console.log('port '+s.address().port))");
  let out = await me.start('node s.js', dir); if (!/port \d+/.test(out)) out = await me.check({ id: 'b1', wait: 60, until: 'port' }); const port = /port (\d+)/.exec(out)[1], ask = () => new Promise(r => http.get(`http://127.0.0.1:${port}`, x => { x.resume(); r(true); }).on('error', () => r(false)));
  assert.equal(await ask(), true); await me.check({ id: 'b1', stop: true }); let up = true; for (let i = 0; up && i < 50; i++) { await new Promise(r => setTimeout(r, 100)); up = await ask(); } assert.equal(up, false); B.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});
test('a command goes on after an answer that ended by itself, and not after one you stopped', async () => {
  let dropped = 0; const jobs = { start: async () => 'Started in the background as b1.', news: () => '', still: () => '', drop: () => dropped++ }, on = { text() {}, ask: async () => ({ ok: true }) };
  await provider(async (j, n) => { if (n === 1) return { calls: [['run_command', { command: 'serve', background: true }]] }; if (n === 3) await new Promise(r => setTimeout(r, 300)); return { text: 'ok' }; }, async m => {
    const o = { provider: { name: 'P', url: m.url }, model: 'm', room: 50000, cwd: m.dir, text: 'go', jobs }, a = custom.run(o, on); assert.ok((await a.done).ok); a.stop(); assert.equal(dropped, 0); const b = custom.run(o, on); setTimeout(b.stop, 100); assert.equal((await b.done).ok, false); assert.equal(dropped, 1);
  });
});
test('a plan is shown, and one with open steps is brought up once', async () => {
  const plans = []; await provider((j, n) => n === 1 ? { calls: [['update_plan', { steps: [{ text: 'Read', state: 'done' }, { text: 'Write', state: 'in_progress' }] }]] } : { text: n === 2 ? 'Here.' : 'Yes, all done.' }, async m => {
    const r = await custom.run({ provider: { name: 'P', url: m.url }, model: 'm', room: 50000, cwd: m.dir, text: 'go' }, { text() {}, plan: L => plans.push(L), ask: async () => ({ ok: true }) }).done; assert.ok(r.ok, r.error);
    assert.deepEqual(plans, [[{ t: 'Read', state: 'done' }, { t: 'Write', state: 'now' }]]); assert.match(last(m.seen[1]), /1 of 2 done/); assert.match(last(m.seen[2]), /open steps: Write/); assert.equal(m.seen.length, 3);
  });
});
test('an AI at an address searches the web, sees why when it cannot, and is asked about as you set it', async () => {
  let fail = false; const asked = []; await provider((j, n) => n % 2 ? { calls: [['web_search', { query: 'sleep and memory' }]] } : { text: 'done' }, async m => {
    const store = createStore(path.join(m.dir, 't.db')); store.set('settings', { custom: [{ id: 'x1', name: 'Mine', url: m.url, hue: 1 }], order: ['x1'], relay: 'off' }); const ais = { info: async () => ({ state: 'missing', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect() { throw new Error('no'); } };
    const web = { isLocal: async () => false, search: async q => { asked.push(q); if (fail) throw new Error('The search site did not answer this time.'); return [{ title: 'Sleep', url: 'https://a.org/x', text: 'It helps.' }]; } };
    const e = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: m.dir, root: path.join(m.dir, 'f'), web, emit(t, d) { if (t === 'asks') d.forEach(a => e.answer(a.id, { ok: false })); } }), idle = async () => { for (let i = 0; e.state().busy.length && i < 900; i++) await new Promise(r => setTimeout(r, 10)); };
    await e.refresh(); const id = await e.send({ ai: 'x1', text: 'go' }); await idle(); assert.match(last(m.seen[1]), /1\. Sleep\nhttps:\/\/a\.org\/x\nIt helps/); const step = store.get('work:' + id).segs[0].m.find(x => x.r === 'tool'); assert.deepEqual([doing(step).kind, step.t], ['web', 'sleep and memory']);
    fail = true; await e.send({ id, ai: 'x1', text: 'again' }); await idle(); assert.match(last(m.seen[3]), /did not answer this time/); e.settings({ web: 'ask' }); await e.send({ id, ai: 'x1', text: 'third' }); await idle(); assert.match(last(m.seen[5]), /user said no/); assert.equal(asked.length, 2);
    e.settings({ web: 'off' }); await e.send({ id, ai: 'x1', text: 'fourth' }); await idle(); assert.ok(!m.seen[6].tools.some(t => t.function.name === 'web_search')); e.close();
  });
});
test('an AI with a harness of its own gets none of the tools a harness brings', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-b-')), store = createStore(path.join(dir, 't.db')), got = {}; store.set('settings', { custom: [{ id: 'oc', name: 'OpenCode', url: '', kind: 'opencode', hue: 1 }], order: ['claude', 'chatgpt', 'gemini', 'oc'] });
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [{ id: 'm', name: 'm' }], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, async turn(_, on) { const r = await fetch(o.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + o.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), t = await r.text(); got[ai] = JSON.parse(t.match(/data: (.*)/)?.[1] || t).result.tools.map(x => x.name); on.session('s'); on.text('ok'); return { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; }, close() {} }) };
  const e = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'f'), web: { isLocal: async () => false, search: async () => [] }, emit() {} }); await e.refresh();
  for (const ai of ['claude', 'chatgpt', 'gemini', 'oc']) { await e.send({ ai, text: 'go' }); for (let i = 0; e.state().busy.length && i < 900; i++) await new Promise(r => setTimeout(r, 10)); }
  const T = require('../src/tools'), own = [...T.FILES, T.LOOK, T.RUN, T.CHECK, T.PLAN].map(t => t.function.name).concat('web_search'); assert.equal(Object.keys(got).length, 4); for (const [ai, L] of Object.entries(got)) { assert.deepEqual(L.filter(n => own.includes(n)), [], ai); assert.ok(L.includes('ask_ai') && L.includes('open_page'), ai); } e.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

test('Claude waits for a command it left running, you can write meanwhile, and older news is no answer', async () => {
  const { EventEmitter } = require('node:events'), { PassThrough } = require('node:stream'), { connect } = require('../src/ais'), child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), errors: '', exitCode: null, signalCode: null });
  const got = { text: '', rest: 0, runs: [] }, tick = () => new Promise(r => setTimeout(r, 15)), say = async (...L) => { for (const x of L) child.stdout.write(JSON.stringify(x) + '\n'); await tick(); };
  const c = connect('claude', { cwd: '.', spawn: () => child, kill: () => child.emit('close') }); let r = null; c.turn('build it', { text: d => { got.text += d; }, rest: () => got.rest++, running: L => got.runs.push(L) }).then(x => { r = x; });
  const user = t => ({ type: 'user', isReplay: true, message: { content: t } }), done = (t, origin) => ({ type: 'result', subtype: 'success', result: t, usage: {}, ...(origin && { origin: { kind: 'task-notification' } }) }), tasks = (...L) => ({ type: 'system', subtype: 'background_tasks_changed', tasks: L });
  await say(done('Old news.', true)); assert.equal(r, null, 'the end of older news is not the end of this answer');
  const out = path.join(os.tmpdir(), `plait-${process.pid}.output`); fs.writeFileSync(out, 'step 1\nstep 2\n');
  await say(user('build it'), tasks({ task_id: 'b1', task_type: 'local_bash', description: 'Build', start_time: 5 }), { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: `Command running in background with ID: b1. Output is being written to: ${out}. You will be notified.` }] } }, done('Started.'));
  assert.equal(r, null); assert.equal(got.rest, 1); assert.deepEqual(got.runs.at(-1).map(x => [x.id, x.cmd, x.at, x.file()]), [['b1', 'Build', 5, out]]);
  let heard = false; assert.equal(await c.steer('how far?', () => { heard = true; }), true); await say(user('how far?'), done('Half.')); assert.equal(heard, true); assert.equal(r, null, 'it still waits after your message'); assert.match(got.text, /Half/);
  const lists = [], B = createBackground({ changed: L => lists.push(L) }); B.show('w', 'claude', got.runs.at(-1)); assert.equal(lists.at(-1)[0].tail, 'step 1\nstep 2'); assert.equal(B.any('w'), true); assert.equal(B.of('w', 'x').still(), '', 'another AI does not take it for its own');
  await say(tasks(), done('Built.', true)); assert.equal(r.ok, true); assert.match(got.text, /Built/); assert.deepEqual(got.runs.at(-1), []); B.show('w', 'claude', got.runs.at(-1)); assert.equal(B.any('w'), false); B.close(); fs.rmSync(out); c.close();
});

test('every AI without a program that waits for itself goes on when its command ends, and you can write meanwhile', { skip: process.platform !== 'win32' }, async () => {
  const turns = {}, asked = []; let url = '', key = 0;
  await provider(j => { key++; const n = key; (turns.x1 ||= []).push(last(j)); return n === 1 ? { calls: [['run_command', { command: 'Start-Sleep 5; "built it"', background: true }]] } : { text: `said ${n}` }; }, async m => {
    url = m.url; const store = createStore(path.join(m.dir, 't.db')); store.set('settings', { custom: [{ id: 'oc', name: 'OpenCode', url: '', kind: 'opencode', hue: 1 }, { id: 'x1', name: 'Mine', url, hue: 1 }], order: ['chatgpt', 'oc', 'x1'] });
    const call = async (o, a) => { const r = await fetch(o.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + o.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'background_command', arguments: a } }) }), t = await r.text(); return t; };
    const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [{ id: 'm', name: 'm' }], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, close() {}, async turn(text, on) { const L = turns[ai] ||= []; L.push(text); on.session('s'); if (L.length === 1) { on.tool({ id: 't', name: 'plait: background command', detail: 'Start-Sleep 5; "built it"' }); L.tool = await call(o, { do: 'start', command: 'Start-Sleep 5; "built it"' }); } on.text(`said ${L.length}`); return { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; } }) };
    const e = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: m.dir, root: path.join(m.dir, 'f'), web: { isLocal: async () => false, search: async () => [] }, emit(t, d) { if (t === 'asks') d.forEach(a => { asked.push(a); e.answer(a.id, { ok: true }); }); } }), until = async f => { for (let i = 0; !f() && i < 2000; i++) await new Promise(r => setTimeout(r, 10)); assert.ok(f()); }; await e.refresh(); try {
    for (const ai of ['chatgpt', 'opencode', 'x1']) {
      const id = await e.send({ ai: ai === 'opencode' ? 'oc' : ai, text: 'build' }), now = () => e.doingNow().find(x => x.id === id); await until(() => now()?.rest); assert.equal(e.state().procs[0].cmd, 'Start-Sleep 5; "built it"', ai);
      await e.send({ id, ai: ai === 'opencode' ? 'oc' : ai, text: 'how far?' }); await until(() => now()?.rest && store.get('work:' + id).segs[0].m.some(x => x.t === 'how far?')); await until(() => !e.state().busy.length);
      const L = turns[ai]; assert.ok(L.at(-1).includes('built it') && /is over\. It has ended without a fault/.test(L.at(-1)), ai); assert.ok(L.some(t => /how far\?/.test(t)), ai); assert.equal(L.filter(t => /is over\./.test(t)).length, 1, ai);
      const w = store.get('work:' + id).segs[0].m; assert.ok(w.some(x => x.r === 'tool' && x.name === 'PowerShell' && /built it/.test(x.t)), ai); assert.equal(w.findLast(x => x.r === 'ai').live, undefined); assert.deepEqual(e.state().procs, []);
    }
    assert.match(turns.chatgpt.tool, /Started in the background as b1\. When it ends you are told/); assert.ok(asked.filter(a => a.name === 'PowerShell in the background').length === 3);
    // A server is not waited for, and stopping an answer that only waits ends its command.
    turns.chatgpt.length = 0; ais.connect = (ai, o) => ({ dead: true, close() {}, async turn(t, on) { on.session('s2'); await call(o, { do: 'start', command: 'Start-Sleep 60', stays: !/wait/.test(t) }); on.text('up'); return { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; } });
    const s = await e.send({ ai: 'chatgpt', text: 'serve' }); await until(() => !e.state().busy.length); assert.equal(e.state().procs[0].stays, true); e.stopProc(e.state().procs[0].id); await until(() => !e.state().procs.length);
    await e.send({ id: s, ai: 'chatgpt', text: 'wait' }); await until(() => e.doingNow()[0]?.rest); e.stop(s); await until(() => !e.state().busy.length && !e.state().procs.length); } finally { e.close(); await new Promise(r => setTimeout(r, 1500)); }
  });
});

test('an automation gives up on a command that never ends, the AI hears why, and an ordinary chat waits on', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-b-')), store = createStore(path.join(dir, 't.db')), told = [], done = []; let again = false;
  const start = o => fetch(o.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + o.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'background_command', arguments: { do: 'start', command: 'Start-Sleep 90' } } }) }).then(r => r.text());
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, close() {}, async turn(t, on) { told.push(t); on.session('s'); if (again || !/Plait stopped it/.test(t)) await start(o); on.text('ok'); return { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; } }) };
  const e = createEngine({ store, ais, custom, createHub, hang: { quiet: 1, most: 1e9, grace: 1e9 }, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'f'), emit(t, d) { if (t === 'asks') d.forEach(a => e.answer(a.id, { ok: true })); if (t === 'done' && d.kind === 'error') done.push(d); } });
  const wait = async f => { for (let i = 0; !f() && i < 2000; i++) { await new Promise(r => setTimeout(r, 10)); } assert.ok(f()); }, rest = id => e.doingNow().find(x => x.id === id)?.rest, ticks = async f => { for (let i = 0; !f() && i < 400; i++) { e.tick(); await new Promise(r => setTimeout(r, 50)); } assert.ok(f()); };
  try {
    await e.refresh(); const chat = await e.send({ ai: 'chatgpt', text: 'build' }); await wait(() => rest(chat)); for (let i = 0; i < 4; i++) { e.tick(); await new Promise(r => setTimeout(r, 20)); } assert.ok(rest(chat), 'you are there and can stop it yourself'); e.stop(chat); await wait(() => !e.state().busy.length);
    const a = e.saveAuto({ name: 'Nightly', when: {}, steps: [{ ai: 'chatgpt', text: 'build' }], on: true }); let id = await e.runAuto(a); await wait(() => rest(id)); await ticks(() => !e.state().busy.length);
    assert.match(told.at(-1), /Plait stopped it, because it had printed nothing new/); const w = store.get('work:' + id); assert.ok(!w.error); assert.ok(w.segs[0].m.some(m => m.r === 'note' && /stopped a command/.test(m.t))); assert.deepEqual(e.state().procs, []);
    again = true; id = await e.runAuto(a); await ticks(() => !e.state().busy.length); assert.match(store.get('work:' + id).error, /its command did not end/); assert.equal(done.length, 1); await wait(() => !e.state().procs.length);
  } finally { e.close(); await new Promise(r => setTimeout(r, 1500)); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});
test('time without news counts, and a command that prints goes on until the longest time', async () => {
  const s = stage(), B = createBackground({ run: s.run }), one = B.of('w', 'x'), o = { quiet: 30, most: 100, grace: 20 }; await Promise.all([one.start('talks', '.'), one.start('serve', '.', true)]); const look = say => { if (say) s.L[0].say(say); return B.overdue('w', 10, o); };
  assert.deepEqual([look('a'), look(), look(), look('b'), look(), look('c'), look('d'), look('e'), look('f')], Array(9).fill('')); assert.equal(look('g'), 'long'); await new Promise(r => setImmediate(r)); assert.match(one.news(), /had run for/); assert.equal(s.L[1].halted, false, 'a server is not waited for, so it stays');
  let why = ''; B.show('w', 'claude', [{ id: 'q', cmd: 'quiet', at: 1, stop: t => { why = t; } }]); assert.deepEqual([look(), look(), look(), look()], ['', '', '', 'quiet']); assert.match(why, /nothing new/); assert.deepEqual([look(), look()], ['', 'stuck']); B.close();
});
