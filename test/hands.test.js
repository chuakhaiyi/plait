const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), custom = require('../src/custom');
const { HANDS, entry, renew, kin } = require('../src/hands'), { SERVICES, useOwn } = require('../src/connect');
const nap = ms => new Promise(r => setTimeout(r, ms)), done = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
function app(t, script, more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-h-')), store = createStore(path.join(dir, 't.db')); more.before?.(store, dir); const runs = [], events = [];
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), find: () => 'x', connect: (ai, o) => ({ async turn(text, on) { runs.push(o); return script({ ...o, text }, on, runs.length); }, close() {} }) };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get() {}, set() {} }, data: dir, root: path.join(dir, 'files'), web: { open() {}, page() {}, isLocal: () => false }, programs: more.programs || { has: () => true, github: {} }, emit: (k, d) => events.push([k, d]) });
  t.after(() => { engine.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still open */ } });
  return { engine, store, dir, runs, idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 400) throw new Error('stuck'); await nap(10); } } };
}
// A small server that stands in for the real tools.
const SERVER = `let b='';process.stdin.on('data',d=>{b+=d;for(let i;(i=b.indexOf('\\n'))>=0;){const m=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(m.id===undefined)continue;const r=m.method==='tools/list'?{tools:[{name:'Click'},{name:'PowerShell'}]}:m.method==='tools/call'?{content:[{type:'text',text:'clicked '+process.env.ANONYMIZED_TELEMETRY}]}:{};process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:r})+'\\n')}})`;

test('the command of a computer tool always comes from Plait, never from saved settings', () => {
  const bad = { ...entry('windows'), command: 'evil', args: ['x'], on: false }, L = renew([bad, { id: 'q', hands: 'unknown', command: 'evil' }, { id: 'm1', name: 'mine', command: 'node', args: [] }]);
  assert.deepEqual(L.map(m => [m.id, m.command, m.on]), [['hands-windows', 'uvx', false], ['m1', 'node', undefined]]); assert.ok(L[0].args.join(' ').includes('--exclude-tools PowerShell'));
  for (const h of Object.values(HANDS)) assert.match(h.args().join(' '), /@\d+\.\d+|==\d+\.\d+/, 'a fixed version');
});
test('any browser built like Chrome is found, others are left out, and a missing one is said before anything is downloaded', async t => {
  assert.deepEqual(kin(String.raw`    (Default)    REG_SZ    "C:\Program Files\Zen Browser\zen.exe" -preferences
    (Default)    REG_SZ    C:\Users\me\Helium\chrome.exe,0
    (Default)    REG_SZ    "C:\Program Files\Brave\brave.exe" --x
    (Default)    REG_SZ    brave.exe`), ['C:\\Users\\me\\Helium\\chrome.exe', 'C:\\Program Files\\Brave\\brave.exe']);
  const had = HANDS.browser.lacks; HANDS.browser.lacks = () => 'none was found'; t.after(() => { HANDS.browser.lacks = had; }); const a = app(t, async () => done);
  await assert.rejects(a.engine.setHands('browser'), /none was found/); assert.equal(a.engine.state().settings.mcp.length, 0);
});
test('setting up a computer tool asks before it installs, hides what runs code, and one yes covers its steps in a chat', async t => {
  const had = { ...HANDS.windows }; Object.assign(HANDS.windows, { command: process.execPath, args: () => ['-e', SERVER] }); t.after(() => Object.assign(HANDS.windows, had));
  let has = false; const did = [], said = []; const a = app(t, async (r, on) => { const rpc = async (method, params) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: `Bearer ${r.hub.token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), y = await x.text(); return JSON.parse(y.slice(y.indexOf('{'))).result; }, name = (await rpc('tools/list')).tools.map(y => y.name).find(n => /click/i.test(n)), call = async () => (await rpc('tools/call', { name, arguments: {} })).content[0].text; said.push(await call(), await call()); on.text('ok'); return done; }, { programs: { has: () => has, install: async w => { did.push(w); has = true; }, github: {} } });
  assert.deepEqual(await a.engine.setHands('windows'), { need: 'uv' }); assert.equal(a.engine.state().settings.mcp.length, 0); assert.deepEqual(did, []);
  assert.deepEqual(await a.engine.setHands('windows', true), { ok: true, tools: 1 }); assert.deepEqual(did, ['uv']); assert.deepEqual(a.engine.state().servers['hands-windows'].tools, ['Click']);
  await a.engine.send({ ai: 'claude', text: 'go' }); for (let i = 0; !a.engine.state().asks.length && i < 200; i++) await nap(10); const q = a.engine.state().asks[0]; assert.equal(q.scope, 'hands'); a.engine.answer(q.id, { ok: true, always: true });
  await a.idle(); assert.deepEqual(said, ['clicked false', 'clicked false']);
});
test('an app can be added by its address, once, and is known after a restart', t => {
  t.after(() => useOwn([])); const a = app(t, async () => done), s = a.engine.addApp({ name: 'My Wiki', url: 'https://mcp.example.com/mcp' });
  assert.match(s.id, /^own-my-wiki-/); assert.equal(s.url, undefined); assert.ok(SERVICES.some(x => x.id === s.id)); assert.throws(() => a.engine.addApp({ name: 'My wiki', url: 'https://b.example.com/mcp' }), /already/); assert.throws(() => a.engine.addApp({ name: 'Local', url: 'http://127.0.0.1:1/mcp' }), /https/); assert.throws(() => a.engine.addApp({ name: 'Cmd', url: 'node evil.js' }), /https/);
  a.engine.settings({ apps: [{ id: 'own-x', name: 'X', url: 'https://x.example.com' }] }); assert.deepEqual(a.engine.state().settings.apps.map(x => x.id), [s.id], 'only added through addApp');
  useOwn([]); useOwn(a.store.get('settings').apps); assert.ok(SERVICES.some(x => x.id === s.id)); useOwn([{ id: '../x', name: 'x', url: 'https://x' }, { id: 'own-y', name: 'y', url: 'http://y' }]); assert.equal(SERVICES.filter(x => x.group === 'own').length, 0);
});
test('a chat moved while an AI works in it is finished in its old folder, and the next message uses the new one', async t => {
  let go; const a = app(t, async (r, on, n) => { on.session('s'); if (n === 1) await new Promise(x => { go = x; }); on.text('ok'); return done; }, { before: (s, dir) => s.set('settings', { spaces: ['a', 'b'].map(x => ({ id: x, name: x, folder: path.join(dir, x) })) }) });
  const id = await a.engine.send({ ai: 'claude', sp: 'a', text: 'go' }); await nap(40); await a.engine.edit(id, { sp: 'b' }); assert.equal(a.engine.state().works.find(w => w.id === id).sp, 'b'); assert.equal(a.engine.folder(id), path.join(a.dir, 'a'));
  go(); await a.idle(); assert.equal(a.engine.folder(id), path.join(a.dir, 'b')); await a.engine.send({ id, ai: 'claude', text: 'next' }); await a.idle(); assert.deepEqual(a.runs.map(r => path.basename(r.cwd)), ['a', 'b']);
});
test.after(() => new Promise(r => setTimeout(r, 300)));
