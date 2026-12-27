// The website copies its icons and colours from the app. This fails when one of them changes alone.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('the website draws the same icons and cords as the app', () => {
  const app = read('ui/shared.js'), site = read('site/icons.js').split('\n').slice(3).filter(Boolean);
  assert.ok(site.length > 20); for (const line of site) assert.ok(app.includes(line), 'not in ui/shared.js: ' + line.slice(0, 80));
});
test('the website uses the colours, depth and motion of the app', () => {
  const app = read('ui/style.css'), site = read('site/plait.css'), names = ['ground', 'sheet', 'lift', 'well', 'accent', 'ink', 'soft', 'claude', 'chatgpt', 'gemini', 's1', 's2', 's3', 'edge', 'spring', 'out'];
  for (const n of names) { const of = css => [...css.matchAll(new RegExp(`--${n}:([^;]+);`, 'g'))].map(m => m[1]).slice(0, 2); assert.deepEqual(of(site), of(app), n); }
});
test('every file the website names is there', () => {
  for (const p of ['index.html', 'design.html', 'download.html']) for (const [, f] of read('site/' + p).matchAll(/(?:src|href)="([^"#:]+)(?:#[^"]*)?"/g)) assert.ok(fs.existsSync(path.join(__dirname, '../site', f)), f);
});
test('the website offers this version, with the fingerprint of the built installer', t => {
  const js = read('site/common.js'), { version } = require('../package.json'); assert.equal(js.match(/VERSION = '([^']+)'/)[1], version);
  const exe = path.join(__dirname, `../dist/Plait-Setup-${version}.exe`); if (!fs.existsSync(exe)) return t.skip('no installer built');
  assert.equal(js.match(/HASH = '([^']+)'/)[1], require('node:crypto').createHash('sha256').update(fs.readFileSync(exe)).digest('hex'));
});
