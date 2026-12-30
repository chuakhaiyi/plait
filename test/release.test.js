// A release must not get past a failed test. git, GitHub, the build and the website are played here.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { release, newer } = require('../build/release');
function setup(t, { fail = 0, dirty = '', loose = '', digest = 'sha256:H', touch = '' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-rel-')); t.after(() => fs.rmSync(root, { recursive: true, force: true })); fs.mkdirSync(path.join(root, 'site')); const put = (f, s) => fs.writeFileSync(path.join(root, f), s), read = f => fs.readFileSync(path.join(root, f), 'utf8');
  put('package.json', '{"version":"1.0.0"}'); put('package-lock.json', '{}'); put('site/common.js', "const VERSION = '1.0.0', HASH = 'old';"); put('n.md', 'New'); const did = []; let tests = 0, built = false;
  const io = { root, say() {}, nap: async () => {}, hash: () => 'H', get: async () => read('site/common.js'),
    sh(c) { did.push(c); if (c === 'npm test' && ++tests === fail) throw new Error('a test failed'); if (c.startsWith('npm version')) put('package.json', '{"version":"1.1.0"}'); if (c === 'npm run build') built = true; },
    out(p, a) { const c = [p, ...a].join(' '); did.push(c); return a[0] === 'branch' ? 'main' : a[0] === 'status' ? (built ? `M package.json\n M site/common.js${touch && `\n M ${touch}`}` : dirty) : a[0] === 'ls-files' ? loose : a[0] === 'rev-list' ? '0' : c.startsWith('gh release list') ? '[{"tagName":"v1.0.0"}]' : c.startsWith('gh release view') ? JSON.stringify({ assets: [{ digest }] }) : ''; } };
  return { did, read, go: x => release({ version: '1.1.0', notes: path.join(root, 'n.md'), ...x }, io), out: () => did.filter(c => /push|commit|release create|wrangler|clone/.test(c)) };
}
test('a failed test stops the release before anything leaves the computer, and the version goes back', async t => {
  for (const fail of [1, 2]) { const s = setup(t, { fail }); await assert.rejects(s.go(), /a test failed/); assert.deepEqual(s.out(), []); assert.equal(s.did.filter(c => c === 'npm test').length, fail, 'not tried again'); assert.match(s.read('package.json'), /1\.0\.0/); assert.match(s.read('site/common.js'), /'old'/); }
});
test('it publishes only after both test runs, and checks what arrived', async t => {
  const s = setup(t); assert.equal((await s.go()).published, true); const at = f => s.did.findIndex(c => f.test(c)), last = s.did.lastIndexOf('npm test'); assert.equal(s.did.filter(c => c === 'npm test').length, 2);
  assert.ok(at(/run build/) < last && last < at(/^git commit/) && at(/^git push/) < at(/release create/) && at(/release create/) < at(/wrangler/)); assert.match(s.read('site/common.js'), /VERSION = '1\.1\.0', HASH = 'H'/);
  const w = setup(t, { digest: 'sha256:other' }); await assert.rejects(w.go(), /not the one that was tested/); assert.ok(!w.did.some(c => /wrangler/.test(c)));
});
test('no release with loose ends, and --check publishes nothing', async t => {
  for (const [x, re] of [[{ dirty: ' M src/a.js' }, /Commit your changes/], [{ loose: 'src/new.js' }, /no commit yet/], [{ touch: 'src/a.js' }, /changed during/]]) { const s = setup(t, x); await assert.rejects(s.go(), re); assert.deepEqual(s.out(), []); }
  const s = setup(t); await assert.rejects(s.go({ version: '1.0.0' }), /not newer/); await assert.rejects(s.go({ notes: 'none.md' }), /release notes/); assert.equal((await s.go({ check: true })).published, false); assert.deepEqual(s.out(), []); assert.match(s.read('package.json'), /1\.0\.0/); assert.ok(newer('1.10.0', '1.9.9'));
});
