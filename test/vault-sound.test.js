// The memory keeps what it should, and nothing else: private files, notes written at once, renamed files, links between files.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createVault } = require('../src/vault'), { mask } = require('../src/vault-read');
async function space(files, fn) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-vs-')), cwd = path.join(at, 'work'), dir = path.join(at, 'memory');
  const put = (p, t) => { const f = path.join(cwd, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); }; for (const [p, t] of Object.entries(files)) put(p, t);
  const v = createVault({ dir, read: id => chats.find(c => c.id === id) }), chats = []; try { await v.update({ id: 's', cwd, works: chats, keep: [], shelf: [] }); await fn({ v, cwd, dir, put, chats }); } finally { await v.close(); fs.rmSync(at, { recursive: true, force: true }); }
}
const asks = async (v, q, o) => (await v.ask('s', q, { hits: true, ...o }));

test('private files stay out, also when their name has an underscore', () => space({ 'aws_credentials.json': 'walrusone', 'db_password.txt': 'walrusone', 'app_secrets.yaml': 'walrusone', 'prod.env': 'walrusone', 'main.tfvars': 'walrusone', 'tokenizer.md': 'walrusone' }, async ({ v }) => {
  assert.deepEqual((await asks(v, 'walrusone')).hits.map(h => h.path), ['tokenizer.md']); assert.match(mask('AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'), /hidden/);
}));
test('many notes at once are all kept', () => space({ 'a.md': 'x' }, async ({ v, dir }) => {
  await Promise.all(Array.from({ length: 25 }, (_, i) => v.note('s', { text: `Fact number ${i}` }))); assert.equal((await v.notes('s')).length, 25); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 's.notes.json'), 'utf8')).length, 25);
}));
test('notes that cannot be read now are not written over', () => space({ 'a.md': 'x' }, async ({ v, dir }) => {
  const f = path.join(dir, 'other.notes.json'); fs.mkdirSync(f, { recursive: true }); await assert.rejects(v.note('other', { text: 'new' }), /cannot be read/); fs.rmdirSync(f); fs.writeFileSync(f, JSON.stringify([{ id: 'old1', text: 'An old fact' }])); await v.note('other', { text: 'new' }); assert.deepEqual((await v.notes('other')).map(n => n.text), ['new', 'An old fact']);
}));
test('a word that was only said in code of a chat is found', () => space({ 'a.md': 'x' }, async ({ v, cwd, chats }) => {
  chats.push({ id: 'c1', t: 'Server', at: 5, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'How do I set it up?' }, { r: 'ai', t: 'Like this.\n```js\nserver.idleTimeoutMs = 5\n```\nDone.' }] }] }); await v.update({ id: 's', cwd, works: chats, keep: [], shelf: [] });
  const r = await asks(v, 'idleTimeoutMs'); assert.equal(r.hits[0]?.path, 'c1'); assert.match(r.text, /idleTimeoutMs = 5/);
}));
test('TypeScript and Python imports are links', () => space({ 'src/core.ts': 'export const verifyToken = 1', 'src/app.ts': "import { verifyToken } from './core.js'", 'pkg/utils.py': 'def helperOne(): pass', 'pkg/sub/a.py': 'from ..utils import helperOne', 'other/utils.py': 'x = 1' }, async ({ v }) => {
  assert.match((await asks(v, 'src/core.ts', { mode: 'impact' })).text, /imported by src\/app\.ts/); assert.match((await asks(v, 'pkg/utils.py', { mode: 'impact' })).text, /imported by pkg\/sub\/a\.py/); assert.doesNotMatch((await asks(v, 'other/utils.py', { mode: 'impact' })).text, /a\.py/);
}));
test('structure is as it is on the disk now, for full paths too, and a doubtful name is said', () => space({ 'src/a.js': 'function parseThing() {}', 'lib/b.js': 'function parseThing() {}', 'src/c.js': 'function oldOne() {}' }, async ({ v, cwd, put }) => {
  put('src/c.js', 'function brandNewOne() {}\n'); assert.match((await asks(v, path.join(cwd, 'src/c.js'), { mode: 'outline' })).text, /brandNewOne/); assert.match((await asks(v, 'parseThing', { mode: 'outline' })).text, /Ambiguous.*lib\/b\.js/); assert.match((await asks(v, 'parseThing', { mode: 'path', to: 'c.js' })).text, /Ambiguous/);
}));
test('a folder that is no longer given is forgotten', () => space({ 'a.md': 'walrustwo' }, async ({ v }) => { await v.update({ id: 's', cwd: '', works: [], keep: [], shelf: [] }); assert.equal((await v.stats('s')).files, 0); }));
