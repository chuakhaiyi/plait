const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../src/vault-read'), V = require('../src/vault-rank');

function query(text, strict = false) {
  const all = new Set(R.words(text).flatMap(R.terms));
  const dict = new Map([...all].map((t, i) => [t, i])), ix = { df: new Uint32Array(all.size).fill(1), B: 1, alts: new Map() };
  return V.question({ dict, names: [...all] }, ix, text, strict);
}
const part = (label, text, id = label) => ({ d: { t: 'f', p: `${id}.js` }, a: 1, b: text.split('\n').length, label, kind: 'symbol', first: true, text });

test('multilingual function and question words stay weak, while English and code terms survive', () => {
  for (const w of ['porque', 'pourquoi', 'nicht', 'kenapa', 'почему']) {
    const q = query(`${w} caching`); assert.ok(q.G.some(g => g.t === 'cach'), w); const ask = q.G.find(g => g.t === R.terms(w)[0]); if (ask) assert.equal(ask.w, .2, w);
    assert.ok(query(w, true).G.every(g => g.t !== R.terms(w)[0]), `strict ${w}`);
  }
  for (const w of ['什么', '怎么', '为什么', 'どこ', 'どう', '무엇', '어떻게']) {
    const q = query(`${w} 卡尔文循环`); assert.ok(q.G.some(g => g.t === '卡尔'), w); assert.ok(q.G.some(g => g.w === .2), w);
    assert.ok(query(w, true).G.length === 0, `strict ${w}`);
  }
  const mixedStrict = query('卡尔文循环需要什么', true);
  assert.ok(mixedStrict.G.some(g => g.t === '卡尔'), 'strict keeps content CJK terms');
  assert.ok(mixedStrict.G.every(g => g.t !== '什么'), 'strict drops CJK question word');
  for (const w of ['ini', 'sin', 'war', 'set', 'map', 'log']) assert.ok(R.terms(w).includes(w), `${w} remains indexed`);
});

test('qualified symbol tails match without prefix dilution but full qualified queries remain discriminating', () => {
  for (const label of ['AuthService.verify', 'AuthService.verifyToken', 'ns::Auth::verifyToken']) {
    const q = query(label.includes('verifyToken') ? 'verifyToken' : 'verify');
    assert.ok(V.rank({ dict: new Map(), names: [] }, q, [part(label, 'unrelated body')])[0], label);
  }
  const q = query('AuthService verifyToken'), found = V.rank({ dict: new Map(), names: [] }, q, [part('AuthService.verifyToken', 'unrelated', 'exact'), part('Other.verifyToken', 'unrelated', 'other')]);
  assert.equal(found[0].label, 'AuthService.verifyToken');
});

test('rationale comments are extracted from common source formats', () => {
  const cases = [
    ['// WHY: cache avoids duplicate work', 'WHY', 'cache avoids duplicate work'],
    ['// WHY: retain the invariant', 'WHY', 'retain the invariant'],
    ['/* NOTE: keep this stable */', 'NOTE', 'keep this stable'],
    ['# WHY: preserve order', 'WHY', 'preserve order'],
    ['-- CAVEAT: only on restart', 'CAVEAT', 'only on restart'],
    ['<!-- IMPORTANT: do not retry -->', 'IMPORTANT', 'do not retry']
  ];
  for (const [line, tag, text] of cases) assert.deepEqual(R.rationale(`ordinary\n${line}`), [{ line: 2, tag, text }]);
});

test('WHY rationale increases part rank and makes lines() choose the rationale', () => {
  const whyText = 'function refresh() {\n  // WHY: cache refresh prevents stale results\n  return run();\n}';
  const plainText = 'function refresh() {\n  // cache refresh prevents stale results\n  return run();\n}';
  const q = query('why cache refresh');
  const ranked = V.rank({ dict: new Map(), names: [] }, q, [part('ordinary', plainText, 'plain'), part('reason', whyText, 'reason')]);
  assert.equal(ranked[0].label, 'reason');
  const lines = V.lines(q, ranked[0], 1); assert.match(lines.L.slice(lines.from, lines.to + 1).join('\n'), /\/\/ WHY:/);
});
