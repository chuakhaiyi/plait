// The window must go on answering while Plait looks at a folder, and what holds it up is noted.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const changes = require('../src/changes'), { step, watchStalls } = require('../src/stall');
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plait-look-')), wait = ms => new Promise(r => setTimeout(r, ms));

test('a folder is looked at beside the window, and what changed is found', async () => {
  const d = folder(); for (let i = 0; i < 1500; i++) fs.writeFileSync(path.join(d, `f${i}.txt`), 'line\n'.repeat(400) + i); fs.writeFileSync(path.join(d, 'gone.txt'), 'x');
  const t = performance.now(), w = changes.watch(d), held = performance.now() - t; assert.ok(held < 60, `it held the window up for ${held} ms`);
  const before = await w.ready; assert.equal(before.size, 1501); assert.equal(before.get('gone.txt').text, 'x');
  fs.writeFileSync(path.join(d, 'f3.txt'), 'new'); fs.writeFileSync(path.join(d, 'more.txt'), 'a\nb'); fs.rmSync(path.join(d, 'gone.txt'));
  const L = (await w.end()).map(c => [c.f, c.how]).sort(); assert.deepEqual(L, [['f3.txt', 'edit'], ['gone.txt', 'gone'], ['more.txt', 'new']]); fs.rmSync(d, { recursive: true });
});
test('two chats in one folder keep their own looks', async () => {
  const d = folder(); fs.writeFileSync(path.join(d, 'a.txt'), '1'); const one = changes.watch(d); await one.ready;
  fs.writeFileSync(path.join(d, 'a.txt'), '22'); const two = changes.watch(d); await two.ready; fs.writeFileSync(path.join(d, 'b.txt'), '1');
  assert.deepEqual((await two.end()).map(c => c.f), ['b.txt']); assert.deepEqual((await one.end()).map(c => c.f).sort(), ['a.txt', 'b.txt']); fs.rmSync(d, { recursive: true });
});
test('a folder with too many files is left alone before any is read', async () => {
  const d = folder(); for (let i = 0; i < 3001; i++) fs.writeFileSync(path.join(d, i + '.txt'), ''); const real = fs.readFileSync; let read = 0; fs.readFileSync = (...a) => { read++; return real(...a); };
  try { assert.equal(changes.look(d), null); assert.equal(read, 0); } finally { fs.readFileSync = real; } const w = changes.watch(d); assert.equal(await w.ready, null); assert.deepEqual(await w.end(), []); fs.rmSync(d, { recursive: true });
});
test('a stall is noted with the step that caused it', async () => {
  const kv = {}, stop = watchStalls({ store: { get: (k, o) => kv[k] ?? o, set: (k, v) => { kv[k] = v; } }, every: 20, most: 150 }); await wait(60);
  step('slow step', () => { const t = Date.now(); while (Date.now() - t < 300); }); await wait(80); stop();
  assert.equal(kv.stalls.length, 1); assert.equal(kv.stalls[0].ran[0][0], 'slow step'); assert.ok(kv.stalls[0].ms >= 150);
});
