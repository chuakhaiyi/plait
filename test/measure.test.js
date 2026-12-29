// What is written down about each compaction, and that no chat text is ever in it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createMeasure, KEY, MAX, BEFORE, AFTER } = require('../src/measure'), { createStore } = require('../src/store');

// Keeps JSON like the real one, so a change that was not saved shows.
function memory(start = {}) { const kv = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)])); return { kv, get: (k, other) => kv.has(k) ? JSON.parse(kv.get(k)) : other, set: (k, v) => { kv.set(k, JSON.stringify(v)); } }; }
const t = (n, cached = 0, out = 0) => ({ in: n + cached, cached, out }), one = x => ({ workId: 'w1', at: 'claude', ai: 'claude', model: 'claude-opus-4-7', window: 200000, why: 'auto', from: 130000, to: 9000, ...x });

test('each kind of compaction is written down with every number', () => {
  const store = memory(), m = createMeasure(store), start = Date.now();
  m.turn('w1', 'claude', { in: 1000, cached: 900, out: 50 });
  const made = m.fold(one()); m.fold(one({ why: 'hand', ai: 'chatgpt', at: 'chatgpt' })); m.fold(one({ why: 'own', ai: 'gemini', at: 'gemini' }));
  const L = m.list(); assert.deepEqual(L.map(r => r.why), ['auto', 'hand', 'own']); assert.deepEqual(L.map(r => r.ai), ['claude', 'chatgpt', 'gemini']); assert.deepEqual(L[0], made);
  const { at, ...rest } = L[0]; assert.ok(at >= start && at <= Date.now());
  assert.deepEqual(rest, { ai: 'claude', model: 'claude-opus-4-7', window: 200000, why: 'auto', from: 130000, to: 9000, before: [150], after: [], lookups: 0 });
  assert.deepEqual(L[1].before, [], 'another AI has its own numbers'); assert.deepEqual(store.get(KEY), L);
});
test('missing and strange values become safe ones', () => {
  const m = createMeasure(memory()); m.fold({ workId: 'w1', at: 'x', why: 'other', window: NaN, from: Infinity, to: -5 }); m.fold(one({ from: '1200.6', to: 10.4 }));
  const [{ at, ...a }, b] = m.list(); assert.deepEqual(a, { ai: '', model: '', window: 0, why: 'auto', from: 0, to: 0, before: [], after: [], lookups: 0 }); assert.deepEqual([b.from, b.to], [1201, 10]);
});
test('only the last messages before a compaction count, and the next one starts afresh', () => {
  const m = createMeasure(memory()); for (let i = 1; i <= BEFORE + 3; i++) m.turn('w1', 'claude', t(i));
  assert.deepEqual(m.fold(one()).before, Array.from({ length: BEFORE }, (_, i) => i + 4));
  assert.deepEqual(m.fold(one()).before, []); m.turn('w1', 'claude', t(70)); m.turn('w1', 'claude', t(80)); assert.deepEqual(m.fold(one()).before, [70, 80]);
});
test('messages without a token count are left out, and cached tokens are not counted', () => {
  const m = createMeasure(memory()); for (const x of [undefined, null, {}, { in: 0, cached: 0, out: 0 }, { in: NaN }]) m.turn('w1', 'claude', x);
  m.turn('w1', 'claude', { in: 500, cached: 400, out: 20 }); m.turn('w1', 'claude', { out: 7 }); m.turn('w1', 'claude', { in: 10, cached: 90, out: 5 });
  assert.deepEqual(m.fold(one()).before, [120, 7, 0]); m.turn('w1', 'claude', null); m.turn('w1', 'claude', { in: 0, cached: 0, out: 0 }); assert.deepEqual(m.list()[0].after, []);
});
test('the messages after a compaction and their lookups are followed for a while, then no more', () => {
  const m = createMeasure(memory()); m.lookup('w1', 'claude'); assert.deepEqual(m.list(), []);
  m.fold(one()); m.lookup('w1', 'claude'); m.lookup('w1', 'chatgpt'); m.lookup('w2', 'claude'); m.turn('w2', 'claude', t(999)); m.turn('w1', 'chatgpt', t(999));
  for (let i = 1; i < AFTER; i++) m.turn('w1', 'claude', t(i));
  m.lookup('w1', 'claude'); assert.equal(m.list()[0].lookups, 2, 'still in the last message'); m.turn('w1', 'claude', t(AFTER));
  m.lookup('w1', 'claude'); m.turn('w1', 'claude', t(555)); const [r] = m.list(); assert.deepEqual(r.after, Array.from({ length: AFTER }, (_, i) => i + 1)); assert.equal(r.lookups, 2);
});
test('after a second compaction the new one is followed', () => {
  const m = createMeasure(memory()); m.fold(one()); m.turn('w1', 'claude', t(10)); m.lookup('w1', 'claude'); m.fold(one({ why: 'hand' })); m.turn('w1', 'claude', t(20)); m.lookup('w1', 'claude'); m.lookup('w1', 'claude');
  const [a, b] = m.list(); assert.deepEqual([a.after, a.lookups], [[10], 1]); assert.deepEqual([b.before, b.after, b.lookups], [[10], [20], 2]);
});
test('two chats are followed side by side', () => {
  const m = createMeasure(memory()); m.fold(one()); m.fold(one({ workId: 'w2' })); m.turn('w1', 'claude', t(1)); m.turn('w2', 'claude', t(2)); m.lookup('w1', 'claude');
  assert.deepEqual(m.list().map(r => [r.after, r.lookups]), [[[1], 1], [[2], 0]]);
});
test('the records are still there after a restart, and new ones are added to them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-m-')), file = path.join(dir, 't.db'); let store = createStore(file);
  try {
    let m = createMeasure(store); m.fold(one()); m.turn('w1', 'claude', t(10)); m.lookup('w1', 'claude'); const was = m.list(); store.close();
    store = createStore(file); m = createMeasure(store); assert.deepEqual(m.list(), was);
    m.turn('w1', 'claude', t(20)); m.lookup('w1', 'claude'); m.fold(one({ why: 'hand' })); const L = m.list(); assert.equal(L.length, 2); assert.deepEqual(L[0], was[0]); assert.deepEqual([L[1].why, L[1].before], ['hand', [20]]);
  } finally { store.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});
test('the oldest records leave when there are too many, also ones that are still followed', () => {
  const m = createMeasure(memory()); for (let i = 1; i <= MAX + 5; i++) m.fold(one({ workId: 'c' + i, from: i }));
  let L = m.list(); assert.equal(L.length, MAX); assert.deepEqual([L[0].from, L.at(-1).from], [6, MAX + 5]);
  m.turn('c1', 'claude', t(3)); m.lookup('c1', 'claude'); m.turn('c6', 'claude', t(4)); L = m.list(); assert.equal(L.length, MAX); assert.deepEqual([L[0].from, L[0].after, L[0].lookups], [6, [4], 0]);
  const old = createMeasure(memory({ [KEY]: Array.from({ length: MAX + 9 }, (_, i) => ({ from: i })) })); assert.equal(old.list().length, MAX); old.fold(one()); assert.equal(old.list().length, MAX); assert.equal(old.list()[0].from, 10);
});
test('a record that cannot be read does not stop Plait', () => { const m = createMeasure(memory({ [KEY]: { broken: true } })); assert.deepEqual(m.list(), []); m.fold(one()); assert.equal(m.list().length, 1); });
test('what is kept in memory has a limit: the chat used longest ago is forgotten', () => {
  const m = createMeasure(memory()); m.turn('first', 'claude', t(1)); m.turn('second', 'claude', t(2)); for (let i = 0; i < 298; i++) m.turn('x' + i, 'claude', t(1));
  m.turn('first', 'claude', t(3)); m.turn('new', 'claude', t(1)); assert.deepEqual(m.fold(one({ workId: 'second' })).before, []); assert.deepEqual(m.fold(one({ workId: 'first' })).before, [1, 3]);
});
test('no chat text and no chat id is ever kept', () => {
  const store = memory(), m = createMeasure(store), extra = { text: 'SECRET words', t: 'SECRET words', title: 'SECRET title', file: 'SECRET.docx', notes: 'SECRET notes' };
  m.turn('SECRET-work', 'claude', { ...t(5), ...extra }); m.fold({ ...one({ workId: 'SECRET-work' }), ...extra }); m.turn('SECRET-work', 'claude', { ...t(6), ...extra }); m.lookup('SECRET-work', 'claude', 'SECRET words');
  assert.deepEqual([...store.kv.keys()], [KEY], 'nothing is written anywhere else'); assert.doesNotMatch(store.kv.get(KEY), /SECRET/);
  const [r] = m.list(); assert.deepEqual(Object.keys(r).sort(), ['after', 'ai', 'at', 'before', 'from', 'lookups', 'model', 'to', 'why', 'window']); assert.deepEqual([r.before, r.after, r.lookups], [[5], [6], 1]);
});
test('a deleted chat is no longer followed, but what was measured stays', () => {
  const m = createMeasure(memory()); m.fold(one()); m.fold(one({ workId: 'w10' })); m.turn('w1', 'claude', t(5)); m.turn('w10', 'claude', t(6)); m.drop('w1');
  m.turn('w1', 'claude', t(7)); m.lookup('w1', 'claude'); m.turn('w10', 'claude', t(8)); assert.deepEqual(m.list().map(r => [r.after, r.lookups]), [[[5], 0], [[6, 8], 0]], 'w10 is another chat');
  assert.deepEqual(m.fold(one()).before, [7]); assert.equal(m.list().length, 3);
});
test('everything can be cleared, and the list handed out is a copy', () => {
  const store = memory(), m = createMeasure(store); m.fold(one()); m.list().push('x'); m.list().length = 0; assert.equal(m.list().length, 1);
  m.turn('w1', 'claude', t(5)); m.clear(); assert.deepEqual(store.get(KEY), []); m.turn('w1', 'claude', t(6)); m.lookup('w1', 'claude'); assert.deepEqual(m.list(), []); assert.deepEqual(m.fold(one()).before, [6]);
});
