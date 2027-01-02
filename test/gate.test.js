const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { gate, gated, marked, ask } = require('../src/gate'), { createEngine } = require('../src/engine'), { createStore } = require('../src/store'), { createHub } = require('../src/hub');
const nap = ms => new Promise(r => setTimeout(r, ms)), long = 'It does one thing on the page. ' + 'More about it. '.repeat(40);
const L = [...['click', 'type', 'navigate', 'close', 'hover', 'drag', 'wait'].map(n => ({ from: 'Browser', name: `browser__${n}`, description: long, inputSchema: { type: 'object', properties: { target: { type: 'string', description: long }, button: { enum: ['left', 'right'] } }, required: ['target'] } })), { from: 'My own', name: 'mine__close', description: 'Close.', inputSchema: { type: 'object' } }];

test('tools for a browser or programs wait behind one small tool, except where the AI has a good search of its own', () => {
  for (const ai of ['claude', 'gemini']) { assert.equal(gate(ai, L).length, L.length); assert.equal(gate(ai, L)[0].from, undefined); }
  for (const ai of ['chatgpt', 'x1']) { const g = gate(ai, L); assert.deepEqual(g.map(t => t.name), ['more_tools']); assert.deepEqual(g[0].inputSchema.properties.from.enum, ['Browser', 'My own']); assert.ok(JSON.stringify(g).length * 4 < JSON.stringify(L).length); assert.ok(gated(ai, L)); }
  assert.deepEqual(gate('x1', []), []); assert.deepEqual(gate('x1', L.slice(-1)).map(t => t.name), ['mine__close'], 'a few small ones are simply listed'); assert.ok(!gated('x1', L.slice(-1)));
  const all = marked('claude', [{ name: 'recall' }, { name: 'browser__click' }], L); assert.equal(all[0]._meta['anthropic/alwaysLoad'], true); assert.equal(all[1]._meta, undefined); assert.equal(marked('gemini', all, L), all);
});
test('looking is short, and what is used wrongly is explained', () => {
  const said = ask(L, { do: 'look', from: 'browser' }); assert.match(said, /browser__click\(target: string, button\?: left\|right\)/); assert.doesNotMatch(said, /mine__close/); assert.ok(said.length < JSON.stringify(L).length / 3);
  assert.match(ask(L, { do: 'look' }), /Browser, My own/); assert.match(ask(L, { do: 'look', tool: 'click' }), /"required":\["target"\]/);
  assert.deepEqual(ask(L, { do: 'use', tool: 'Click', input: '{"target":"e1"}' }), { name: 'browser__click', input: { target: 'e1' } });
  assert.throws(() => ask(L, { do: 'use', tool: 'click', input: {} }), /needs target/); assert.throws(() => ask(L, { do: 'use', tool: 'close' }), /More than one/); assert.throws(() => ask(L, { do: 'use', tool: 'fly' }), /no tool "fly"/); assert.throws(() => ask(L, { do: 'use' }), /no tool/); assert.throws(() => ask(L, { do: 'use', tool: 'click', input: [1] }), /object/);
});
test('a tool reached this way still asks the user first, and the chat names what was really done', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-g-')), store = createStore(path.join(dir, 't.db')), SERVER = `let b='';process.stdin.on('data',d=>{b+=d;for(let i;(i=b.indexOf('\\n'))>=0;){const j=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(j.id===undefined)continue;const result=j.method==='tools/list'?{tools:Array.from({length:9},(_,i)=>({name:'step_'+i,description:'${'x'.repeat(900)}',inputSchema:{type:'object',properties:{a:{type:'string'}}}}))}:j.method==='tools/call'?{content:[{type:'text',text:'did '+j.params.name+' '+j.params.arguments.a}]}:{capabilities:{}};process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:j.id,result})+'\\n')}})`;
  const got = [], asked = []; let yes = true;
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [{ id: 'm', name: 'm' }], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, close() {}, async turn(_, on) {
    const rpc = async (method, params) => { const x = await fetch(o.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + o.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), y = await x.text(); return JSON.parse(y.slice(y.indexOf('{'))).result; }, use = (a, id) => { on.tool({ id, name: 'plait: more tools', detail: '' }); return rpc('tools/call', { name: 'more_tools', arguments: a }); };
    const names = (await rpc('tools/list', {})).tools.map(x => x.name); got.push(names.filter(n => /step|more_tools/.test(n)).length); if (names.includes('more_tools')) got.push((await use({ do: 'look', from: 'Mine' }, '1')).content[0].text, (await use({ do: 'use', tool: 'step_3', input: { a: 'hi' } }, '2')).content[0].text); on.text('ok'); return { ok: true, model: 'm', tokens: { in: 1, out: 1 } }; } }) };
  const e = createEngine({ store, ais, custom: { info: async () => ({ state: 'none', models: [] }) }, createHub, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'f'), emit(k, d) { if (k === 'asks') d.forEach(a => { asked.push(a); e.answer(a.id, { ok: yes }); }); } });
  t.after(async () => { await e.close?.(); try { store.close?.(); fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may hold it a little longer */ } });
  await e.refresh(); fs.writeFileSync(path.join(dir, 's.js'), SERVER); e.saveServer({ name: 'Mine', text: `node "${path.join(dir, 's.js')}"` }); const [srv] = e.state().settings.mcp; for (let i = 0; e.state().servers[srv.id].state === 'checking'; i++) { assert.ok(i < 500); await nap(20); }
  const idle = async () => { await nap(30); for (let i = 0; e.state().busy.length && i < 900; i++) await nap(10); };
  const id = await e.send({ ai: 'chatgpt', text: 'go' }); await idle();
  assert.equal(got[0], 1); assert.match(got[1], /step_3\(a\?: string\)/); assert.equal(got[2], 'did step_3 hi'); assert.ok(asked.some(a => /Mine: step 3/.test(a.name)), 'asked under its real name');
  const steps = store.get('work:' + id).segs.flatMap(s => s.m).filter(m => m.r === 'tool').map(m => [m.name, m.t]); assert.deepEqual(steps, [['plait: more tools', 'Mine'], ['Mine: step_3', '']]);
  got.length = 0; yes = false; await e.send({ ai: 'chatgpt', text: 'go' }); await idle(); assert.match(got[2], /said no/);
  got.length = 0; await e.send({ ai: 'claude', text: 'go' }); await idle(); assert.equal(got[0], 9);
});
