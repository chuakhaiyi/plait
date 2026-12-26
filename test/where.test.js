const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), where = require('../src/where');
test('what setup was told is found again, and nonsense is ignored', () => {
  const home = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'plait-w-')), 'Plait'); assert.deepEqual(where.read(home), { app: '', data: '', files: '', first: null });
  const x = { app: path.resolve('/a/Plait'), data: path.resolve('/b/Plait'), files: path.resolve('/c/Plait'), first: { update: true } }; where.write(home, x); assert.deepEqual(where.read(home), x);
  fs.writeFileSync(path.join(home, 'where.json'), '{"data":"..\\\\x","app":5}'); assert.equal(where.read(home).data, ''); assert.equal(where.read(home).app, '');
  assert.equal(where.ours(path.resolve('/d/Stuff')), path.resolve('/d/Stuff/Plait')); assert.equal(where.ours(path.resolve('/d/plait')), path.resolve('/d/plait'));
});
