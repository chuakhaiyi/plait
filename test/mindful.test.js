const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), { createVault } = require('../src/vault'), custom = require('../src/custom');
const nap = ms => new Promise(r => setTimeout(r, ms)), done = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
function app(t, script) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-m-')), cwd = path.join(dir, 'bio'), store = createStore(path.join(dir, 't.db')), got = []; fs.mkdirSync(cwd);
  fs.writeFileSync(path.join(cwd, 'plants.md'), '# Turgor pressure\n\nTurgor pressure pushes the membrane against the cell wall.\n'); fs.writeFileSync(path.join(cwd, 'genes.md'), '# Histone acetylation\n\nHistone acetylation opens the chromatin.\n');
  store.set('settings', { spaces: [{ id: 'a', name: 'Biology', folder: cwd }] });
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), find: () => 'x', connect: (ai, o) => ({ async turn(text, on) { got.push(text); on.session('s1'); on.text(script?.(got.length, o) || 'ok'); return done; }, close() {} }) };
  const engine = createEngine({ store, ais, custom, createHub, createVault, patience: 60000, keys: { get() {}, set() {} }, data: dir, root: path.join(dir, 'files'), web: { open() {}, page() {}, isLocal: () => false }, emit() {} });
  t.after(async () => { await engine.close(); await nap(200); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* still open */ } });
  const idle = async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 800) throw new Error('stuck'); await nap(10); } };
  return { engine, got, cwd, async say(text, id) { const x = await engine.send({ id, sp: 'a', ai: 'claude', text }); await idle(); return x; }, async known() { for (let i = 0; i < 300; i++) { const m = await engine.memory('a', i === 0); if (m?.stats.files === 2) return; await nap(20); } throw new Error('no memory'); } };
}
test('the memory is searched for every message, and nothing is said twice', async t => {
  const a = app(t); await a.known(); const id = await a.say('Explain turgor pressure'); assert.match(a.got[0], /<space_memory[\s\S]*plants\.md/); assert.ok(a.got[0].length < 260, 'a line or two, not a lecture');
  await a.say('More about turgor pressure', id); assert.doesNotMatch(a.got[1], /space_memory/, 'known already');
  await a.say('And what does histone acetylation do?', id); assert.match(a.got[2], /<space_memory[\s\S]*genes\.md/, 'later in the chat too'); assert.doesNotMatch(a.got[2], /plants\.md/);
  fs.writeFileSync(path.join(a.cwd, 'plants.md'), '# Turgor pressure\n\nTurgor pressure falls in dry soil.\n'); await nap(50); await a.say('Is turgor pressure lower now?', id); assert.match(a.got[3], /plants\.md[\s\S]*dry soil/, 'it changed, so it is news');
  await a.say('/compact turgor pressure', id); assert.doesNotMatch(a.got[4], /space_memory/);
});
test('small talk costs nothing, however long it goes on', async t => {
  const a = app(t); await a.known(); let id; for (let i = 0; i < 7; i++) id = await a.say('ok thanks', id); assert.deepEqual(a.got, Array(7).fill('ok thanks'));
});
test('the early part of a long chat is found again', async t => {
  const a = app(t, n => n === 1 ? 'Agreed. The quokka experiment uses 37 tanks with salted gravel.' : 'ok'); await a.known(); const id = await a.say('Plan the quokka experiment tanks'); for (let i = 0; i < 8; i++) await a.say('go on', id);
  for (let i = 0; !(await a.engine.memory('a', i === 0))?.stats.chats; i++) { if (i > 1500) throw new Error('the chat was not learned'); await nap(20); } await a.say('How many tanks did the quokka experiment use?', id); assert.match(a.got.at(-1), /<space_memory[\s\S]*37 tanks/);
});
test('a thread searches the memory itself, and cannot save to it or use the other tools', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-mt-')), cwd = path.join(dir, 'bio'), store = createStore(path.join(dir, 't.db')), seen = [], rpc = async (hub, method, params) => { const r = await fetch(hub.url, { method: 'POST', headers: { authorization: `Bearer ${hub.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), x = await r.text(); return JSON.parse(x.includes('data: ') ? x.split('data: ').at(-1) : x).result; };
  fs.mkdirSync(cwd); fs.writeFileSync(path.join(cwd, 'plants.md'), '# Turgor pressure\n\nTurgor pressure pushes the membrane against the cell wall.\n'); store.set('settings', { relay: 'allow', spaces: [{ id: 'a', name: 'Biology', folder: cwd }] });
  const call = (hub, name, args) => rpc(hub, 'tools/call', { name, arguments: args });
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), find: () => 'x', connect: (ai, o) => ({ close() {}, async turn(text, on) {
    if (o.consult) { const x = { consult: o.consult, system: o.system, hub: !!o.hub }; seen.push(x); if (o.hub) { x.tools = (await rpc(o.hub, 'tools/list')).tools.map(y => y.name); x.found = await call(o.hub, 'recall', { query: 'turgor pressure' }); x.note = await call(o.hub, 'remember', { text: 'Half an idea' }); x.run = await call(o.hub, 'run_agents', { tasks: [] }); x.main = await call(o.hub, 'send_to_main', { message: 'x' }); } on.text('Report. DONE'); return done; }
    on.session('s1'); if (/start/.test(text)) { await call(o.hub, 'run_agents', { tasks: [{ title: 'Look', brief: 'Find it', kind: 'find' }, { title: 'Look too', brief: 'Find more', kind: 'check' }] }); await call(o.hub, 'ask_ai', { ai: 'gemini', question: 'What is it?' }); } on.text('ok'); return done; } }) };
  const e = createEngine({ store, ais, custom, createHub, createVault, patience: 60000, keys: { get() {}, set() {} }, data: dir, root: path.join(dir, 'files'), web: { open() {}, page() {}, isLocal: () => false }, emit() {} });
  t.after(async () => { await e.close(); await nap(200); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* still open */ } });
  for (let i = 0; i < 300; i++) { const m = await e.memory('a', i === 0); if (m?.stats.files === 1) break; await nap(20); } for (const x of ['claude', 'chatgpt', 'gemini']) await e.refresh(x); const idle = async () => { for (let i = 0; e.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await nap(10); } };
  await e.send({ sp: 'a', ai: 'claude', text: 'start' }); await idle(); const L = seen.filter(x => x.consult === 'agent'), q = seen.find(x => x.consult === 'ask'); assert.equal(L.length, 2);
  for (const x of L) { assert.deepEqual(x.tools, ['recall', 'read_files']); assert.match(x.found.content[0].text, /plants\.md/); for (const y of [x.note, x.run, x.main]) assert.equal(y.isError, true); assert.match(x.system, /use recall before/); assert.doesNotMatch(x.system, /Use remember/); }
  assert.equal(q.hub, false, 'a plain question to another AI stays without tools'); assert.equal((await e.memory('a')).nodes.filter(n => n.kind === 'note').length, 0);
  seen.length = 0; await e.settings({ ...e.state().settings, spaces: [{ id: 'a', name: 'Biology', folder: cwd, memory: false }] }); assert.equal(e.state().settings.spaces[0].memory, false); await e.send({ sp: 'a', ai: 'claude', text: 'start' }); await idle(); assert.ok(seen.length && seen.every(x => !x.tools?.includes('recall') && !/use recall/.test(x.system)), 'turned off for the space');
});
