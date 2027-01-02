const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), custom = require('../src/custom');
const { HANDS, entry, renew, kin, compactTool, compactResult, checkToolUpdates } = require('../src/hands'), { SERVICES, useOwn } = require('../src/connect');
const nap = ms => new Promise(r => setTimeout(r, ms)), done = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
function app(t, script, more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-h-')), store = createStore(path.join(dir, 't.db')); more.before?.(store, dir); const runs = [], events = [];
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), find: () => 'x', connect: (ai, o) => ({ async turn(text, on) { runs.push(o); return script({ ...o, text }, on, runs.length); }, close() {} }) };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get() {}, set() {} }, data: dir, root: path.join(dir, 'files'), web: more.web || { open() {}, page() {}, isLocal: () => false }, programs: more.programs || { has: () => true, github: {} }, emit: (k, d) => events.push([k, d]) });
  t.after(() => { engine.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still open */ } });
  return { engine, store, dir, runs, events, idle: async () => { for (let i = 0; engine.state().busy.length; i++) { if (i > 400) throw new Error('stuck'); await nap(10); } } };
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
    (Default)    REG_SZ    "C:\Program Files\Mozilla Firefox\firefox.exe"
    (Default)    REG_SZ    C:\Users\me\Helium\chrome.exe,0
    (Default)    REG_SZ    "C:\Program Files\Brave\brave.exe" --x
    (Default)    REG_SZ    "C:\Users\me\AppData\Local\Vivaldi\Application\vivaldi.exe"
    (Default)    REG_SZ    "C:\Users\me\AppData\Local\Programs\Opera\opera.exe"
    (Default)    REG_SZ    brave.exe`), ['C:\\Users\\me\\Helium\\chrome.exe', 'C:\\Program Files\\Brave\\brave.exe', 'C:\\Users\\me\\AppData\\Local\\Vivaldi\\Application\\vivaldi.exe', 'C:\\Users\\me\\AppData\\Local\\Programs\\Opera\\opera.exe']);
  const had = HANDS.browser.lacks; HANDS.browser.lacks = () => 'none was found'; t.after(() => { HANDS.browser.lacks = had; }); const a = app(t, async () => done);
  await assert.rejects(a.engine.setHands('browser'), /none was found/); assert.equal(a.engine.state().settings.mcp.length, 0);
});
test('computer-control compaction trims schemas, strips Playwright echoes, deduplicates snapshots, and removes Windows flash/boilerplate', () => {
  assert.equal(HANDS.windows.env.WINDOWS_MCP_DISABLE_FLASH, '1');
  assert.ok(HANDS.windows.args().includes('--no-control'));
  assert.ok(HANDS.windows.hide.includes('ControlStatus'));
  assert.ok(HANDS.mine.args().includes('--background'));
  const t = compactTool({ name: 'browser_click', description: 'Perform click on a web page. ' + 'Extra verbose filler sentence. '.repeat(12), inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'Exact target element reference from the page snapshot. ' + 'More detail. '.repeat(8) } } } });
  assert.ok(t.description.length <= 161); assert.ok(t.inputSchema.properties.ref.description.length <= 86);
  const st = {}, raw = '### Ran Playwright code\n```js\nawait page.click();\n```\n### Page state\n- generic [ref=e1]:\n- button "Go" [ref=e2]\n';
  const r1 = compactResult('browser', { content: [{ type: 'text', text: raw }] }, st);
  assert.doesNotMatch(r1.content[0].text, /Ran Playwright code|generic \[ref=e1\]/); assert.match(r1.content[0].text, /button "Go"/);
  const r2 = compactResult('browser', { content: [{ type: 'text', text: raw }] }, st);
  assert.match(r2.content[0].text, /Page unchanged/);
  const rw = compactResult('windows', { content: [{ type: 'text', text: 'Coordinate Space: desktop\nScreenshot Backend: d3d\nScreenshot Coordinate Scale: 1.5 — multiply every pixel by 1.5 before calling Click.\nDone' }] });
  assert.doesNotMatch(rw.content[0].text, /Coordinate Space|Screenshot Backend/); assert.match(rw.content[0].text, /Scale: 1\.5x/);
});
test('setting up a computer tool asks before it installs, hides what runs code, emits hands overlay events, offers window_bg, and one yes covers its steps in a chat', async t => {
  const had = { ...HANDS.windows }; Object.assign(HANDS.windows, { command: process.execPath, args: () => ['-e', SERVER] }); t.after(() => Object.assign(HANDS.windows, had));
  let has = false; const did = [], said = []; const a = app(t, async (r, on) => { const rpc = async (method, params) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: `Bearer ${r.hub.token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), y = await x.text(); return JSON.parse(y.slice(y.indexOf('{'))).result; }, names = (await rpc('tools/list')).tools.map(y => y.name), name = names.find(n => /click/i.test(n)), call = async () => (await rpc('tools/call', { name, arguments: {} })).content[0].text; assert.ok(names.includes('window_bg')); said.push(await call(), await call()); on.text('ok'); return done; }, { programs: { has: () => has, install: async w => { did.push(w); has = true; }, github: {} } });
  assert.deepEqual(await a.engine.setHands('windows'), { need: 'uv' }); assert.equal(a.engine.state().settings.mcp.length, 0); assert.deepEqual(did, []);
  assert.deepEqual(await a.engine.setHands('windows', true), { ok: true, tools: 1 }); assert.deepEqual(did, ['uv']); assert.deepEqual(a.engine.state().servers['hands-windows'].tools, ['Click']);
  await a.engine.send({ ai: 'claude', text: 'go' }); for (let i = 0; !a.engine.state().asks.length && i < 200; i++) await nap(10); const q = a.engine.state().asks[0]; assert.equal(q.scope, 'hands'); a.engine.answer(q.id, { ok: true, always: true });
  await a.idle(); assert.deepEqual(said, ['clicked false', 'clicked false']);
  const hs = a.events.filter(([k]) => k === 'hands').map(([, d]) => d.on); assert.ok(hs.includes(true) && hs.at(-1) === false);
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
// The smallest PDF with a line of text.
const PDF = t => { const c = `BT /F1 12 Tf 50 700 Td (${t}) Tj ET`; return Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj\n4 0 obj<</Length ${c.length}>>stream\n${c}\nendstream endobj\ntrailer<</Root 1 0 R>>`); };
test('any AI can download a PDF with open_page(save) and install a GitHub skill for All AIs after approval', async t => {
  const skillsMod = require('../src/skills'), hadGH = skillsMod.fromGitHub;
  skillsMod.fromGitHub = async link => ({ name: 'paper-notes', about: 'Summarize papers', team: false, prompt: 'Read carefully from ' + link });
  t.after(() => { skillsMod.fromGitHub = hadGH; });
  const got = [];
  const a = app(t, async (r, on) => {
    const rpc = async (method, params) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: `Bearer ${r.hub.token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), y = await x.text(); return JSON.parse(y.slice(y.indexOf('{'))).result; };
    got.push((await rpc('tools/call', { name: 'open_page', arguments: { url: 'https://arxiv.org/pdf/2401.00001', save: true } })).content[0].text);
    got.push((await rpc('tools/call', { name: 'install_skill', arguments: { url: 'https://github.com/org/repo/tree/main/paper-notes' } })).content[0].text);
    on.text('done'); return done;
  }, { web: { open() {}, page: async () => ({ title: '', url: '', status: 200, text: '', links: [] }), fetch: async () => ({ url: 'https://arxiv.org/pdf/2401.00001', status: 200, type: 'application/pdf', isPdf: true, name: '2401.00001.pdf', buffer: PDF('Abstract: Quantum quokkas.') }), isLocal: async () => false } });
  const id = await a.engine.send({ ai: 'chatgpt', text: 'download paper and add skill' });
  // Approve download, then approve skill install
  for (let n = 0; n < 2; n++) { for (let i = 0; !a.engine.state().asks.length && i < 200; i++) await nap(10); a.engine.answer(a.engine.state().asks[0].id, { ok: true }); }
  await a.idle();
  assert.match(got[0], /Saved in the working folder as 2401\.00001\.pdf/);
  assert.match(got[0], /Quantum quokkas/);
  assert.ok(fs.existsSync(path.join(a.engine.folder(id), '2401.00001.pdf')));
  assert.match(got[1], /All AIs skills/);
  assert.ok(a.engine.state().settings.skills.some(s => s.name === 'paper-notes'));
});
test('external tools check npm and PyPI for updates and apply upgrades cleanly', async t => {
  const had = { ...HANDS.windows }; Object.assign(HANDS.windows, { command: process.execPath, args: ver => ['-e', SERVER, `windows-mcp==${ver || '0.9.1'}`] }); t.after(() => Object.assign(HANDS.windows, had));
  const fakeFetch = async url => ({
    ok: true,
    json: async () => url.includes('npmjs.org') ? { version: '0.0.99' } : { info: { version: '0.9.5' } },
  });
  const direct = await checkToolUpdates([entry('browser'), entry('windows'), { id: 'm1', name: 'my-mcp', command: 'npx', args: ['-y', '@acme/mcp@0.0.50'], on: true }], {}, fakeFetch);
  assert.equal(direct.state, 'ready');
  assert.equal(direct.count, 3);
  assert.equal(direct.items['hands-browser'].latest, '0.0.99');
  assert.equal(direct.items['hands-windows'].latest, '0.9.5');
  assert.equal(direct.items.m1.latest, '0.0.99');

  const a = app(t, async () => done, { web: { open() {}, page() {}, isLocal: () => false, netFetch: fakeFetch } });
  await a.engine.setHands('windows', true);
  const res = await a.engine.checkToolUpdates(false);
  assert.equal(res.count, 1);
  assert.equal(a.engine.state().toolUpdates.items['hands-windows'].latest, '0.9.5');
  const up = await a.engine.updateTool('hands-windows');
  assert.deepEqual(up, { ok: true, version: '0.9.5' });
  assert.equal(a.engine.state().toolUpdates.count, 0);
  assert.equal(a.engine.state().settings.handVers.windows, '0.9.5');
  assert.ok(a.engine.state().settings.mcp[0].args.includes('windows-mcp==0.9.5'));
});
test.after(() => new Promise(r => setTimeout(r, 300)));
