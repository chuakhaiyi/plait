const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), where = require('../src/where');
test('what setup was told is found again, and nonsense is ignored', () => {
  const home = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'plait-w-')), 'Plait'); assert.deepEqual(where.read(home), { app: '', data: '', files: '', first: null });
  const x = { app: path.resolve('/a/Plait'), data: path.resolve('/b/Plait'), files: path.resolve('/c/Plait'), first: { update: true } }; where.write(home, x); assert.deepEqual(where.read(home), x);
  fs.writeFileSync(path.join(home, 'where.json'), '{"data":"..\\\\x","app":5}'); assert.equal(where.read(home).data, ''); assert.equal(where.read(home).app, '');
  assert.equal(where.ours(path.resolve('/d/Stuff')), path.resolve('/d/Stuff/Plait')); assert.equal(where.ours(path.resolve('/d/plait')), path.resolve('/d/plait'));
});
test('one folder for everything never blocks the way', () => {
  const p = x => path.resolve(x), { split, apart, holds } = where, fine = x => !holds(x.app, x.data) && !holds(x.app, x.files) && x.data !== x.files;
  assert.ok(fine(split(p('/d/Plait'))));
  assert.deepEqual(apart({ app: p('/d/plait'), data: p('/d/plait'), files: p('/d/plait') }), split(p('/d/plait')));
  for (const x of [{ app: p('/d/plait'), data: p('/d/plait'), files: p('/docs') }, { app: p('/d/plait'), data: p('/d/plait/convo'), files: p('/d/plait/f') }, { app: p('/a'), data: p('/b'), files: p('/b') }]) assert.ok(fine(apart(x)), JSON.stringify(apart(x)));
  assert.deepEqual(apart({ ...split(p('/d/plait')), files: p('/d/plait') }), split(p('/d/plait')));
  const kept = apart({ app: p('/d/plait'), data: p('/d/plait'), files: p('/docs') }, true); assert.equal(kept.app, p('/d/plait')); assert.ok(fine(kept));
  const own = { app: p('/a'), data: p('/b'), files: p('/c') }; assert.deepEqual(apart(own), own);
});
