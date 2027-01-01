const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { readClaude, listClaude } = require('../src/claude-files'), { createSync } = require('../src/sync');

function store() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-sync-')), dir = path.join(root, 'D--x'), file = path.join(dir, 'S1.jsonl'); fs.mkdirSync(path.join(dir, 'S1', 'subagents'), { recursive: true }); let n = 0;
  const row = (type, parent, content, more = {}) => { const uuid = 'u' + ++n; fs.appendFileSync(file, JSON.stringify({ parentUuid: parent, isSidechain: false, type, message: { role: type, content }, uuid, timestamp: new Date(n * 1000).toISOString(), entrypoint: 'claude-desktop', cwd: 'D:\\x', ...more }) + '\n'); return uuid; };
  return { root, dir, file, row, end: () => fs.rmSync(root, { recursive: true, force: true }) };
}
test('only what the person and the AI said is read, along the branch that was kept', () => {
  const s = store(), a = s.row('user', null, 'hello é'), b = s.row('assistant', a, [{ type: 'thinking', thinking: 'x' }]), c = s.row('assistant', b, [{ type: 'text', text: 'hi' }]);
  s.row('user', c, 'edited away'); const d = s.row('user', c, 'kept <system-reminder>no</system-reminder>'), e = s.row('assistant', d, [{ type: 'tool_use', name: 'Read', input: { p: 'z'.repeat(6e5) } }]);
  const f = s.row('user', e, [{ type: 'tool_result', content: 'no' }], { toolUseResult: {} }), g = s.row('user', f, 'no', { isMeta: true }), h = s.row('user', g, '<task-notification>no', { promptSource: 'system' }); s.row('assistant', h, [{ type: 'text', text: 'done' }]);
  assert.deepEqual(readClaude(s.file).items.map(x => [x.r, x.t]), [['you', 'hello é'], ['ai', 'hi'], ['you', 'kept'], ['ai', 'done']]);
  const k = s.row('system', null, '', { subtype: 'compact_boundary' }), k2 = s.row('user', k, 'summary', { isCompactSummary: true }); s.row('user', k2, 'after');
  assert.deepEqual(readClaude(s.file).items.map(x => x.t), ['hello é', 'hi', 'kept', 'done', 'after']); s.end();
});
test('automatic runs and helpers are not listed, broken lines are skipped', () => {
  const s = store(); s.row('user', null, 'x'); fs.appendFileSync(s.file, '{"type":"custom-title","customTitle":"T \\"q\\""}\n{"half":');
  fs.writeFileSync(path.join(s.dir, 'S1', 'subagents', 'a.jsonl'), '{}\n'); fs.writeFileSync(path.join(s.dir, 'S2.jsonl'), '{"type":"user","entrypoint":"sdk-cli","cwd":"D:\\\\x"}\n');
  const l = listClaude({ root: s.root }); assert.deepEqual(l.map(x => [x.title, x.cwd]), [['T "q"', 'D:\\x']]); assert.equal(listClaude({ root: path.join(s.root, 'none') }).length, 0); s.end();
});
test('a chat that changes outside Plait is announced, and Plait\'s own sessions are left out', async () => {
  const s = store(), a = s.row('user', null, 'one'), grew = [], mine = new Set(); let now = [];
  const sync = createSync({ ais: {}, projects: s.root, own: () => mine, changed: (_, l) => { now = l; }, grew: (_, id) => grew.push(id) }), until = async f => { for (let i = 0; !f(); i++) { if (i > 300) throw new Error('too slow'); await new Promise(r => setTimeout(r, 20)); } };
  sync.use({ claude: true }); await until(() => now.length === 1); assert.deepEqual((await sync.read('claude', 'S1')).map(m => m.t), ['one']);
  await new Promise(r => setTimeout(r, 150)); s.row('assistant', a, [{ type: 'text', text: 'two' }]); await until(() => grew.length); assert.deepEqual((await sync.read('claude', 'S1')).map(m => m.t), ['one', 'two']);
  mine.add('S1'); s.row('user', a, 'three'); await until(() => !now.length); await assert.rejects(sync.read('claude', 'S1'), /no longer there/); sync.close(); s.end();
});
test('export files from Claude and ChatGPT, zipped or not', () => {
  const { readExport } = require('../src/import'), zlib = require('node:zlib'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-exp-')), f = path.join(dir, 'x.zip');
  const data = JSON.stringify([{ uuid: 'u', name: 'Bio', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z', chat_messages: [{ sender: 'human', text: 'hi', created_at: '2026-01-01T00:00:00Z' }, { sender: 'assistant', text: '', content: [{ type: 'text', text: 'yo' }] }] },
    { id: 'g', title: 'Chem', create_time: 1, update_time: 2, current_node: 'c', mapping: { a: { message: { author: { role: 'user' }, create_time: 1, content: { content_type: 'text', parts: ['q'] } }, parent: null }, b: { message: { author: { role: 'assistant' }, content: { parts: ['old'] } }, parent: 'a' }, c: { message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['new'] } }, parent: 'a' } } }]);
  const name = Buffer.from('conversations.json'), z = zlib.deflateRawSync(data), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(8, 8); h.writeUInt16LE(name.length, 26);
  const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50); d.writeUInt16LE(8, 10); d.writeUInt32LE(z.length, 20); d.writeUInt16LE(name.length, 28); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt32LE(46 + name.length, 12); e.writeUInt32LE(30 + name.length + z.length, 16);
  fs.writeFileSync(f, Buffer.concat([h, name, z, d, name, e])); const L = readExport(f);
  assert.deepEqual(L.map(c => [c.id, c.t, c.m.map(m => m.t)]), [['web:claude:u', 'Bio', ['hi', 'yo']], ['web:chatgpt:g', 'Chem', ['q', 'new']]]); assert.equal(L[1].at, 2000);
  fs.writeFileSync(path.join(dir, 'x.json'), '[{"a":1}]'); assert.throws(() => readExport(path.join(dir, 'x.json')), /No Claude or ChatGPT/); fs.rmSync(dir, { recursive: true });
});
test('updates: compares versions, refuses a download with the wrong fingerprint, accepts the right one', async () => {
  const { createUpdater, newer } = require('../src/update'), crypto = require('node:crypto'); assert.ok(newer('1.10.0', '1.9.9')); assert.ok(!newer('1.0.0', '1.0.0')); assert.ok(!newer('0.9.0', '1.0.0'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-up-')), good = 'sha256:' + crypto.createHash('sha256').update('app').digest('hex'); let digest = 'sha256:' + '0'.repeat(64), said = [];
  const asked = [], get = async url => { asked.push(url); return url.includes('/download/') ? new Response('app') : Response.json({ tag_name: 'v1.1.0', assets: [{ name: 'Plait-Setup-1.1.0.exe', size: 3, digest }] }); };
  const u = createUpdater({ repo: 'a/b', version: '1.0.0', dir, tell: x => said.push(x.state), get });
  await u.check(); assert.equal(u.now.state, 'error'); assert.match(u.now.error, /fingerprint/); assert.deepEqual(fs.readdirSync(dir), []); assert.equal(u.install(), false);
  digest = good; await u.check(); assert.equal(u.now.state, 'ready'); fs.writeFileSync(path.join(dir, 'Plait-Setup-1.1.0.exe'), 'bad'); assert.equal(u.install(), false);
  assert.deepEqual(asked.slice(-2), ['https://api.github.com/repos/a/b/releases/latest', 'https://github.com/a/b/releases/download/v1.1.0/Plait-Setup-1.1.0.exe']); assert.deepEqual(fs.readdirSync(dir), ['Plait-Setup-1.1.0.exe']);
  await u.check(); assert.equal(u.now.state, 'ready'); fs.rmSync(path.join(dir, 'Plait-Setup-1.1.0.exe')); assert.equal(u.install(true), false); // removed by an antivirus before the update ran
  const none = createUpdater({ version: '1.0.0', dir, tell() {}, get: async () => new Response('', { status: 429 }) }); await none.check(); assert.match(none.now.error, /limiting/); await none.check(true); assert.deepEqual(none.now, {}); fs.rmSync(dir, { recursive: true });
});
