const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { createConnect, SERVICES, service } = require('../src/connect'), { createEngine } = require('../src/engine'), { createStore } = require('../src/store'), { createHub } = require('../src/hub'), { createVault } = require('../src/vault'), { createLive } = require('../src/live'), custom = require('../src/custom');
const sleep = ms => new Promise(r => setTimeout(r, ms)), till = async (f, what = 'waited too long') => { for (let i = 0; i < 500; i++) { const x = await f(); if (x) return x; await sleep(20); } throw new Error(what); };

// A service with its own sign-in, as the real ones work.
async function fake(t, more = {}) {
  const s = { good: 'a1', refresh: 'r1', n: 1, renewed: 0, gone: [], calls: [], codes: new Map() }, body = r => new Promise(ok => { let b = ''; r.on('data', d => { b += d; }).on('end', () => ok(b)); });
  const server = http.createServer(async (q, r) => {
    const u = new URL(q.url, s.at), b = await body(q), json = (n, x, h) => r.writeHead(n, { 'content-type': 'application/json', ...h }).end(JSON.stringify(x));
    if (u.pathname === '/.well-known/oauth-protected-resource/mcp') return json(200, { resource: s.at + '/mcp', authorization_servers: [s.at] });
    if (u.pathname === '/.well-known/oauth-authorization-server') return json(200, { issuer: s.at, authorization_endpoint: s.at + '/authorize', token_endpoint: s.at + '/token', registration_endpoint: s.at + '/register', revocation_endpoint: s.at + '/revoke', code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'] });
    if (u.pathname === '/register') return json(201, { client_id: 'c1', redirect: JSON.parse(b).redirect_uris });
    if (u.pathname === '/revoke') { s.gone.push(new URLSearchParams(b).get('token')); return json(200, {}); }
    if (u.pathname === '/token') {
      const f = new URLSearchParams(b); if (f.get('grant_type') === 'authorization_code') { const c = s.codes.get(f.get('code')); if (!c || crypto.createHash('sha256').update(f.get('code_verifier')).digest('base64url') !== c) return json(400, { error: 'invalid_grant' }); }
      else { if (f.get('refresh_token') !== s.refresh || more.noRenew?.()) return json(400, { error: 'invalid_grant' }); s.renewed++; s.n++; s.good = 'a' + s.n; s.refresh = 'r' + s.n; }
      return json(200, { access_token: s.good, refresh_token: s.refresh, expires_in: 3600 });
    }
    if (u.pathname === '/mcp') {
      if (q.headers.authorization !== 'Bearer ' + s.good) return json(401, {}, { 'www-authenticate': `Bearer resource_metadata="${s.at}/.well-known/oauth-protected-resource/mcp"` });
      const j = JSON.parse(b); s.calls.push(j.method); if (j.id === undefined) return r.writeHead(202).end();
      return json(200, { jsonrpc: '2.0', id: j.id, result: j.method === 'initialize' ? { capabilities: {} } : j.method === 'tools/list' ? { tools: [{ name: 'find_page', description: 'Find a page', inputSchema: { type: 'object', properties: { q: {} } } }] } : { content: [{ type: 'text', text: 'Page about ' + j.params.arguments.q }] } });
    }
    r.writeHead(404).end();
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); s.at = `http://127.0.0.1:${server.address().port}`; t.after(() => { server.closeAllConnections(); server.close(); });
  // The person in the browser: allows it, or not.
  s.browser = async (url, yes = true) => { const u = new URL(url), code = crypto.randomUUID(); s.codes.set(code, u.searchParams.get('code_challenge')); const back = new URL(u.searchParams.get('redirect_uri')); back.searchParams.set('state', u.searchParams.get('state')); yes ? back.searchParams.set('code', code) : back.searchParams.set('error', 'access_denied'); return (await fetch(back)).text(); };
  return s;
}

test('signing in to a service: allowed, refused, a wrong answer, and stopped', async t => {
  const s = await fake(t); let last;
  const x = await createConnect({ open: u => { last = u; s.browser(u); } }).signIn(s.at + '/mcp'); assert.deepEqual([x.access, x.refresh, x.client], ['a1', 'r1', 'c1']); assert.ok(x.until > Date.now());
  assert.match(last, /code_challenge_method=S256/); await assert.rejects(createConnect({ open: u => s.browser(u, false) }).signIn(s.at + '/mcp'), /did not allow/);
  const stop = new AbortController(); let answered; await assert.rejects(createConnect({ open: async u => { const b = new URL(new URL(u).searchParams.get('redirect_uri')); await new Promise(ok => http.get({ host: b.hostname, port: b.port, path: '//' }, r => { assert.equal(r.statusCode, 400); r.resume(); ok(); })); b.searchParams.set('code', 'stolen'); b.searchParams.set('state', 'other'); answered = (await fetch(b)).status; stop.abort(); } }).signIn(s.at + '/mcp', stop.signal), /Stopped/); assert.equal(answered, 404);
});
test('every app has a mark and an address, and nobody reaches one that is closed', () => {
  const marks = fs.readFileSync(path.join(__dirname, '../ui/logos.js'), 'utf8'); assert.equal(new Set(SERVICES.map(s => s.id)).size, SERVICES.length);
  for (const s of SERVICES) { assert.ok(marks.includes(`\n  ${s.id}: `), s.id); assert.ok(s.url ? s.url.startsWith('https://') : service(s.via)?.url || s.closed, s.id); }
});

function app(t, script, more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-apps-')), store = createStore(path.join(dir, 't.db')), secret = {}, events = [], out = { events, secret, dir, asks: [] };
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { return { async turn(text, on) { await null; return script({ ai, ...o, text }, on); }, close() {} }; } };
  out.engine = createEngine({ store, ais, custom, createHub, createVault: more.vault, keys: { get: p => secret[p.id], set: (p, k) => { secret[p.id] = k; } }, data: dir, root: path.join(dir, 'files'), web: { open: u => out.open?.(u), page() {}, isLocal: () => false, see() {} }, programs: more.programs || {},
    emit: (k, d) => { events.push([k, d]); if (k === 'asks') d.forEach(a => out.onAsk?.(a)); } });
  out.idle = () => till(() => !out.engine.state().busy.length, 'stuck'); t.after(async () => { out.engine.close(); await sleep(150); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }); return out;
}
const callHub = async (r, args) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'apps', arguments: args } }) }), t = await x.text(); return JSON.parse(t.split('data: ')[1]).result; };
const done = { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };

test('an AI asks for an app in the chat, waits for the sign-in, and goes on. The token renews itself and never shows', async t => {
  let bad = false; const s = await fake(t, { noRenew: () => bad }), n = service('notion'), was = n.url; n.url = s.at + '/mcp'; t.after(() => { n.url = was; }); const got = [];
  const a = app(t, async (r, on) => { got.push(await callHub(r, { do: 'look', app: 'Notion', why: 'read your plan' })); got.push(await callHub(r, { do: 'use', app: 'notion', tool: 'find_page', input: { q: 'cells' } })); on.text('x'); return done; });
  a.open = u => s.browser(u); const shown = []; a.onAsk = x => { shown.push([x.kind, x.wait || false]); if (!x.wait) a.engine.answer(x.id, { ok: true }); };
  await a.engine.send({ ai: 'claude', text: 'look it up' }); await a.idle();
  assert.match(got[0].content[0].text, /find_page/); assert.equal(got[1].content[0].text, 'Page about cells'); assert.deepEqual(shown[0], ['connect', false]); assert.ok(shown.some(x => x[0] === 'connect' && x[1])); assert.equal(shown.at(-1)[0], 'tool');
  const m = a.engine.state().settings.mcp[0]; assert.deepEqual([m.app, m.on, a.engine.state().servers[m.id].state], ['notion', true, 'ready']);
  s.good = 'other'; got.length = 0; await a.engine.send({ ai: 'chatgpt', text: 'again' }); await a.idle(); assert.equal(got[1].content[0].text, 'Page about cells'); assert.equal(s.renewed, 1);
  // The service ended the sign-in: the same card asks again, and the question is still answered.
  s.good = 'other'; bad = true; shown.length = 0; const open = a.open; a.open = u => { bad = false; s.good = 'a9'; open(u); }; got.length = 0; await a.engine.send({ ai: 'gemini', text: 'again' }); await a.idle(); assert.ok(shown.some(x => x[0] === 'connect')); assert.equal(got[1].content[0].text, 'Page about cells');
  const all = JSON.stringify([a.events, a.engine.state()]); for (const x of ['a1', 'r1', 'a9'].map(x => `"${x}"`)) assert.ok(!all.includes(x) && !all.includes('Bearer')); assert.ok(a.secret['app:notion']);
  await a.engine.dropApp('notion'); assert.ok(!a.secret['app:notion']); assert.equal(a.engine.state().settings.mcp.length, 0); assert.equal(s.gone.length, 1);
});
test('not now is remembered, unless the user asks for the app', async t => {
  const got = []; let asked = false; const a = app(t, async (r, on) => { got.push(await callHub(r, { do: 'connect', app: 'Canva', why: 'a poster', asked })); on.text('x'); return done; });
  let cards = 0; a.onAsk = x => { cards++; a.engine.answer(x.id, { ok: false }); }; const id = await a.engine.send({ ai: 'claude', text: '1' }); await a.idle(); await a.engine.send({ id, ai: 'chatgpt', text: '2' }); await a.idle(); assert.equal(cards, 1); assert.ok(got.every(g => g.isError)); assert.match(got[1].content[0].text, /chose not to/);
  asked = true; await a.engine.send({ id, ai: 'claude', text: 'connect canva' }); await a.idle(); assert.equal(cards, 2);
});
test('stopping the answer ends a sign-in that is under way', async t => {
  const s = await fake(t), n = service('todoist'), was = n.url; n.url = s.at + '/mcp'; t.after(() => { n.url = was; }); const a = app(t, async (r, on) => { await callHub(r, { do: 'connect', app: 'Todoist' }); on.text('x'); return done; });
  a.onAsk = x => { if (!x.wait) a.engine.answer(x.id, { ok: true }); }; let opened = 0; a.open = () => { opened++; }; const id = await a.engine.send({ ai: 'claude', text: 'x' }); await till(() => opened); assert.equal(a.engine.state().signing.todoist.stage, 'browser'); a.engine.stop(id); await a.idle(); await till(() => !Object.keys(a.engine.state().signing).length); assert.equal(a.engine.state().settings.mcp.length, 0);
});
test('GitHub signs in through its own program, which is installed only after a yes', async t => {
  const s = await fake(t), n = service('github'), was = n.url; n.url = s.at + '/mcp'; t.after(() => { n.url = was; }); const did = []; let has = false, token = '';
  const a = app(t, async () => done, { programs: { has: () => has, install: async w => { did.push('install ' + w); has = true; }, github: { token: async () => token, login: async say => { say('ABCD-1234'); did.push('login'); token = 'a1'; } } } });
  assert.deepEqual(await a.engine.connectApp('github'), { need: 'gh', no: undefined }); assert.deepEqual(did, []); assert.deepEqual(await a.engine.connectApp('github', true), { ok: true }); assert.deepEqual(did, ['install gh', 'login']); assert.ok(a.events.some(([k, d]) => k === 'signing' && d.github?.code === 'ABCD-1234'));
  assert.ok(!a.secret['app:github']); assert.equal(a.engine.state().servers['app-github'].state, 'ready');
});

test('live: changes are told together, noise is not, and a moved folder is looked through', async t => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'live-'))), got = [], L = createLive({ changed: (id, p) => { got.push(p && p.map(x => path.relative(dir, x)).sort()); }, calm: 80, rest: 200 }); t.after(() => { L.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  assert.deepEqual(L.use([['s', dir]]), ['s']); assert.deepEqual(L.use([['s', dir]]), []);
  let n0 = 0; await till(() => { if (!got.length && n0++ % 20 === 0) fs.writeFileSync(path.join(dir, 'first.md'), 'x' + n0); return got.length; }); await sleep(400); got.length = 0; // it watches now, however long its thread took to start
  for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(dir, 'a.md'), 'x' + i); fs.writeFileSync(path.join(dir, 'b.md'), 'x'); fs.mkdirSync(path.join(dir, 'node_modules')); fs.writeFileSync(path.join(dir, 'node_modules', 'c.js'), 'x'); await till(() => got.length); await sleep(200); assert.deepEqual(got, [['a.md', 'b.md']]);
  got.length = 0; for (let i = 0; i < 400; i++) fs.writeFileSync(path.join(dir, `n${i}.md`), 'x'); await till(() => got.includes(null)); await sleep(1500); got.length = 0; const other = fs.mkdtempSync(path.join(os.tmpdir(), 'live2-')); fs.writeFileSync(path.join(other, 'z.md'), 'x'); fs.renameSync(other, path.join(dir, 'in')); await till(() => got.includes(null));
  L.use([]); await sleep(200); got.length = 0; fs.writeFileSync(path.join(dir, 'late.md'), 'x'); await sleep(250); assert.deepEqual(got, []);
});
test('the memory of the space in front follows its files without being asked', async t => {
  let text; const a = app(t, async (r, on) => { const x = await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'recall', arguments: { query: 'photosynthesis chlorophyll' } } }) }); text = await x.text(); on.text('x'); return done; }, { vault: createVault });
  const dir = path.join(a.dir, 'files', 'Bio'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'one.md'), '# One\n\nCells divide.\n'); a.engine.settings({ spaces: [{ id: 's1', name: 'Bio', folder: fs.realpathSync.native(dir), icon: 'leaf', h: 1 }] });
  a.engine.front('s1'); const files = async () => (await a.engine.memory('s1')).nodes.filter(n => n.kind === 'file').map(n => n.label).sort().join(); await till(async () => await files() === 'one.md'); a.events.length = 0;
  const from = Date.now(); fs.writeFileSync(path.join(dir, 'two.md'), '# Two\n\nPhotosynthesis needs chlorophyll.\n'); await till(async () => await files() === 'one.md,two.md'); const took = Date.now() - from; assert.ok(a.events.some(e => e[0] === 'memory')); t.diagnostic(`known after ${took} ms`); assert.ok(took < 5000, `${took} ms`); fs.rmSync(path.join(dir, 'one.md')); await till(async () => await files() === 'two.md');
  fs.writeFileSync(path.join(dir, 'three.md'), '# Three\n\nMore photosynthesis and chlorophyll b.\n'); await a.engine.send({ ai: 'claude', text: 'hi', sp: 's1' }); await a.idle(); assert.match(text, /three\.md/);
  await till(async () => (await a.engine.memory('s1')).nodes.some(n => n.kind === 'chat'));
});
test('a helper uses the apps that are connected, and each thread asks by itself. It connects none, and who only looks gets none', async t => {
  const s = await fake(t), n = service('notion'), was = n.url; n.url = s.at + '/mcp'; t.after(() => { n.url = was; }); const got = {}, run = (r, name, args) => fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }).then(x => x.text());
  const list = async r => JSON.parse(await (await fetch(r.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + r.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })).text()).result.tools;
  const use = (r, q) => callHub(r, { do: 'use', app: 'Notion', tool: 'find_page', input: { q } });
  const a = app(t, async (r, on) => {
    if (r.consult) {
      if (/side question/.test(r.text)) { got.side = r.hub; on.text('x'); return done; }
      const k = /part (one|two)/.exec(r.text)[1]; got[k] = { tool: (await list(r)).find(x => x.name === 'apps'), system: r.system, look: await callHub(r, { do: 'look', app: 'notion' }), first: await use(r, k), again: await use(r, k), other: await callHub(r, { do: 'use', app: 'Canva' }), connect: await callHub(r, { do: 'connect', app: 'Notion' }) }; on.text('Report\nDONE'); return done;
    }
    if (/helpers/.test(r.text)) await run(r, 'run_agents', { tasks: [{ title: 'Plan reader', brief: 'part one', kind: 'find', ai: 'self' }, { title: 'Plan writer', brief: 'part two', kind: 'write', ai: 'self' }] }); on.text('x'); return done;
  });
  a.open = u => s.browser(u); await a.engine.connectApp('notion'); const asked = [], seen = new Set();
  a.onAsk = x => { if (seen.has(x.id)) return; seen.add(x.id); asked.push(x); a.engine.answer(x.id, x.part === 'Plan writer' ? { ok: false } : { ok: true, always: true }); };
  await a.engine.send({ ai: 'claude', text: 'use helpers' }); await till(() => got.one?.connect && got.two?.connect, 'the helpers did not finish'); await a.idle();
  assert.deepEqual(got.one.tool.inputSchema.properties.do.enum, ['look', 'use']); assert.match(got.one.tool.description, /Notion/); assert.match(got.one.system, /apps \(Notion\)/); assert.match(got.one.look.content[0].text, /find_page/);
  assert.equal(got.one.first.content[0].text, 'Page about one'); assert.equal(got.one.again.content[0].text, 'Page about one'); assert.match(got.two.first.content[0].text, /said no/); assert.ok(got.two.first.isError);
  const tools = asked.filter(x => x.kind === 'tool'); assert.equal(tools.filter(x => x.part === 'Plan reader').length, 1, 'always counts for that thread'); assert.equal(tools.filter(x => x.part === 'Plan writer').length, 2, 'and not for the other one');
  for (const x of [got.one, got.two]) { assert.match(x.other.content[0].text, /only the main chat/); assert.match(x.connect.content[0].text, /connected already/); } assert.ok(!asked.some(x => x.kind === 'connect'));
  const id = a.engine.state().works[0].id; await a.engine.send({ id, ai: 'claude', text: '/btw side question' }); await till(() => 'side' in got, 'no side answer'); await a.idle(); assert.ok(!got.side, 'a question on the side gets no tools');
});
