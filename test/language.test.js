// Every word the interface shows is in every language, with the same places to fill in.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { PACKS, t, tMsg } = require('../ui/i18n'), root = path.join(__dirname, '..');
const holes = s => (String(s).match(/\{\w+\}|<\/?\w+>/g) || []).sort().join();
test('the languages have the same texts, none empty, and keep every {place} and tag', () => {
  const [zh, ms] = [PACKS.zh, PACKS.ms]; assert.deepEqual(Object.keys(zh).sort(), Object.keys(ms).sort());
  for (const p of [zh, ms]) for (const k in p) { assert.ok(p[k].trim(), k); assert.equal(holes(p[k]), holes(k), k); }
});
test('every text the interface asks for is translated', () => {
  const lost = new Set(), re = /\b(?:t|tr|tMsg|_t|_sayDoing)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g, plain = s => s.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n/g, "\n").replace(/\\(.)/g, '$1');
  for (const d of ['ui', 'src']) for (const f of fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js'))) for (const m of fs.readFileSync(path.join(root, d, f), 'utf8').matchAll(re)) { const k = plain(m[1] ?? m[2]); if (/[A-Za-z]{2}/.test(k) && !Object.hasOwn(PACKS.zh, k)) lost.add(`${f}: ${k}`); }
  assert.deepEqual([...lost], []);
});
test('an unknown text stays readable, and a filled-in error is translated', () => { assert.equal(t('Not a known text {n}', { n: 2 }, 'zh'), 'Not a known text 2'); assert.notEqual(tMsg('Gemini did not answer.', 'ms'), 'Gemini did not answer.'); });
test('every icon a space can have is drawn, has a name in each language and is offered once', () => {
  const vm = require('node:vm'), c = vm.createContext({ document: { getElementById() {}, addEventListener() {}, adoptedStyleSheets: [] }, CSSStyleSheet: class { replaceSync() {} }, t: k => k });
  vm.runInContext(fs.readFileSync(path.join(root, 'ui/shared.js'), 'utf8') + ';globalThis.out = { I, ICONS, SP, BUILT, iconName };', c); const { I, ICONS, SP, BUILT, iconName } = c.out, all = Object.values(ICONS).flat();
  assert.equal(new Set(all).size, all.length); for (const k of SP) assert.ok(all.includes(k), k);
  for (const k of all) { assert.match(k, /^[a-z]+$/, 'a backup keeps only such names'); assert.match(I[k], /^M/, k); assert.ok(!BUILT.includes(k)); }
  for (const k of [...Object.keys(ICONS), ...all.map(k => iconName(k))]) assert.ok(Object.hasOwn(PACKS.zh, k) && Object.hasOwn(PACKS.ms, k), k);
});
