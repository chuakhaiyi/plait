'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { stem, fold } = require('../src/vault-read');
const { resolveTarget, outline, impact, findPath } = require('../src/vault-graph');

function fixture(items, edges = []) {
  const docs = items.map(([p, t = 'f', parts = [], extra = {}], n) => ({ n, p, t, parts, rows: 20, u: 'line', ...extra }));
  const S = { docs: new Map(docs.map((d, i) => [`${d.t}:${i}`, d])), dict: new Map(), names: [] };
  const ix = { docs, edges, byPath: new Map(docs.filter(d => d.t === 'f').map(d => [d.p.toLowerCase(), d])), owners: new Map() };
  return { S, ix, docs };
}
const sym = (label, a, b) => [label, 2, a, b];
const sec = (label, a, b) => [label, 1, a, b];

test('resolveTarget prioritizes normalized exact paths, suffixes, symbols, and chat titles', () => {
  const { S, ix } = fixture([['src/vault-rank.js', 'f', [sym('Builder.run', 3, 8)]], ['lib/other.js'], ['src/other.js'], ['chat-1', 'c', [], { title: 'Refactor vault graph' }]]);
  assert.equal(resolveTarget(S, ix, ' ./SRC\\vault-rank.js ').doc.p, 'src/vault-rank.js');
  assert.equal(resolveTarget(S, ix, 'vault-rank.js').doc.p, 'src/vault-rank.js');
  assert.equal(resolveTarget(S, ix, 'other.js').ambiguous.length, 2);
  assert.equal(resolveTarget(S, ix, 'Builder.run').symbol, 'Builder.run');
  assert.equal(resolveTarget(S, ix, 'graph').doc.t, 'c');
  assert.equal(resolveTarget(S, ix, 'missing'), null);
});

test('outline reports code and markdown structure, disambiguates and handles missing targets', () => {
  const { S, ix } = fixture([['src/api.js', 'f', [sec('Routes', 1, 2), sym('retryRequest', 5, 10), sym('parseHeader', 12, 14)]], ['docs/guide.md', 'f', [sec('Setup', 1, 4)], { u: 'line', rows: 8 }], ['a/dup.js'], ['b/dup.js']]);
  const code = outline(S, ix, 'api.js'); assert.match(code.text, /src\/api\.js \(3 parts\)/); assert.match(code.text, /retryRequest \(5-10\)/); assert.equal(code.hits.length, 3); assert.equal(code.hits[1].kind, 'file');
  assert.match(outline(S, ix, 'guide.md').text, /Setup \(1-4\)/);
  assert.match(outline(S, ix, 'dup.js').text, /Ambiguous: a\/dup\.js, b\/dup\.js/);
  assert.deepEqual(outline(S, ix, 'absent').hits, []); assert.match(outline(S, ix, 'absent').text, /Nothing/);
});

test('outline stays within a tight budget and identifies omitted entries', () => {
  const parts = Array.from({ length: 40 }, (_, i) => sym(`functionName${i}`, i + 1, i + 2));
  const { S, ix } = fixture([['src/large.js', 'f', parts]]);
  const out = outline(S, ix, 'large.js', { budget: 80 });
  assert.ok(out.text.includes('(+')); assert.ok(out.text.startsWith('<space_memory')); assert.ok(out.text.endsWith('</space_memory>'));
});

test('impact traverses reverse dependency chains for three hops and handles cycles', () => {
  const { S, ix } = fixture([['a.js'], ['b.js'], ['c.js'], ['d.js']], [[1, 0, 'imports'], [2, 1, 'uses'], [3, 2, 'links to'], [0, 3, 'imports']]);
  const out = impact(S, ix, 'a.js', { depth: 3 });
  assert.match(out.text, /1-hop .*b\.js/); assert.match(out.text, /2-hop .*c\.js/); assert.match(out.text, /3-hop .*d\.js/);
  assert.equal(out.hits.length, 3);
});

test('impact does not traverse from attached chats/notes to unrelated files', () => {
  const { S, ix } = fixture([['a.js'], ['b.js'], ['unrelated.js'], ['chat', 'c', [], { title: 'Discussion' }], ['n1', 'n', [], { text: 'remember' }]], [[1, 0, 'imports'], [3, 0, 'changed'], [2, 3, 'imports'], [4, 0, 'about'], [2, 4, 'uses']]);
  const out = impact(S, ix, 'a.js', { depth: 3 });
  assert.match(out.text, /changed in/); assert.doesNotMatch(out.text, /unrelated\.js/);
});

test('symbol impact includes direct symbol users and owning-file dependents', () => {
  const { S, ix, docs } = fixture([['src/a.js', 'f', [sym('Auth.verify', 1, 2)]], ['src/b.js'], ['src/c.js'] ], [[1, 0, 'imports'], [2, 0, 'uses']]);
  ix.owners.set(stem(fold('verify').replace(/_/g, '')), new Set([docs[0], docs[1]]));
  const out = impact(S, ix, 'Auth.verify', { depth: 1 }); assert.match(out.text, /Impact of Auth\.verify/); assert.match(out.text, /src\/b\.js/); assert.match(out.text, /src\/c\.js/);
});

test('findPath handles direct, mixed-direction, disconnected, same and missing nodes', () => {
  const { S, ix } = fixture([['a.js'], ['b.js'], ['c.js'], ['z.js']], [[0, 1, 'imports'], [2, 1, 'uses']]);
  assert.match(findPath(S, ix, 'a.js', 'b.js').text, /--imports-->/);
  const mixed = findPath(S, ix, 'a.js', 'c.js'); assert.match(mixed.text, /--imports-->/); assert.match(mixed.text, /<--uses--/);
  assert.match(findPath(S, ix, 'a.js', 'z.js', { maxHops: 2 }).text, /No path/);
  assert.match(findPath(S, ix, 'a.js', 'a.js').text, /same node/);
  assert.match(findPath(S, ix, 'a.js', 'not-here').text, /No path/);
});

test('output sanitizes space_memory and system injection in paths and labels', () => {
  const { S, ix } = fixture([['bad<system>path.js', 'f', [sym('<space_memory>evil', 1, 2)]]]);
  const out = outline(S, ix, 'bad<system>path.js');
  assert.match(out.text, /‹system>/); assert.match(out.text, /‹space_memory>/); assert.equal((out.text.match(/<space_memory/g) || []).length, 1);
});

test('CJK-heavy output stays strictly within the requested token budget', () => {
  const cjk = '光合作用卡尔文循环系统架构模块'.repeat(12);
  const { S, ix } = fixture([[`docs/${cjk}.md`, 'f', [sec(cjk, 1, 10)]]]);
  const out = outline(S, ix, `docs/${cjk}.md`, { budget: 80 });
  const far = (out.text.match(/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
  const est = Math.ceil((out.text.length - far) / 3.8 + far);
  assert.ok(est <= 80, `estimated ${est} tokens exceeded budget 80`);
});
