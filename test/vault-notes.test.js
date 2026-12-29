'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { KINDS, addNote, dropNote, activeNotes, formatNoteWhere, formatNoteBrisk, formatNoteMapSub } = require('../src/vault-notes');
const tidy = value => path.normalize(value).replace(/\\/g, '/');
const clip = (value, n) => String(value ?? '').slice(0, n);
const opts = { mask: value => String(value).replace(/SECRET-[A-Z]+/g, '[masked]'), clip, tidy, path };
const state = () => ({ root: '/work', docs: new Map([['f:a.md', { h: 'hash-a' }]]), notes: [] });
const add = (S, note) => addNote(S, note, opts);

test('KINDS and adding normalized fact, decision, and dead-end notes', () => {
  assert.deepEqual([...KINDS], ['fact', 'decision', 'dead_end']);
  const S = state();
  assert.equal(add(S, { text: 'fact', kind: 'fact', about: 'a.md' }).note.kind, undefined);
  assert.equal(add(S, { text: 'decision', kind: ' DECISION ' }).note.kind, 'decision');
  for (const kind of ['dead_end', 'dead-end', 'dead end']) assert.equal(add(S, { text: kind, kind }).note.kind, 'dead_end');
  assert.equal(add(S, { text: 'outside', about: '/elsewhere/a.md' }).note.about, '');
  assert.equal(add(S, { text: 'traversal', about: 'sub/../../outside.md' }).note.about, '');
  assert.equal(add(S, { text: 'toolong', about: 'a/'.repeat(210) + 'x.md' }).note.about, '');
  assert.equal(add(S, { text: 'inside', about: '/work/a.md' }).note.about, 'a.md');
  assert.equal(S.notes[0].was, 'hash-a');
});
test('masking and empty text validation', () => {
  assert.equal(add(state(), { text: 'SECRET-KEY' }).note.text, '[masked]');
  assert.throws(() => add(state(), { text: '   ' }), { message: 'Write what to remember.' });
});
test('deduplicates only active notes; superseded text can be added again', () => {
  const S = state(), old = add(S, { text: 'old', about: 'a.md' }).note;
  assert.equal(add(S, { text: 'old', about: 'a.md' }).duplicate, true);
  add(S, { text: 'new', about: 'a.md', supersedes: old.id });
  assert.equal(add(S, { text: 'old', about: 'a.md' }).duplicate, false);
  assert.equal(add(S, { text: 'old', about: 'a.md', kind: 'decision' }).duplicate, false);
});
test('superseding by exact ID and fragment prefers about, never guesses between several; ignores short fragments', () => {
  const S = state();
  const one = add(S, { text: 'Shared phrase alpha', about: 'x.md' }).note;
  const two = add(S, { text: 'Shared phrase beta', about: 'a.md' }).note;
  const preferred = add(S, { text: 'replacement', supersedes: 'Shared phrase', about: 'a.md' });
  assert.equal(preferred.replaced.id, two.id);
  assert.deepEqual(preferred.superseded, [two.id]);
  const recent = add(S, { text: 'Shared phrase gamma', about: 'z.md' }).note;
  assert.throws(() => add(S, { text: 'newest', supersedes: 'shared phrase' }), new RegExp(`fits 2 notes.*${recent.id}`));
  assert.equal(S.notes.some(x => x.text === 'newest'), false);
  assert.equal(add(S, { text: 'newest', supersedes: 'phrase gamma' }).replaced.id, recent.id);
  assert.equal(add(S, { text: 'short', supersedes: 'alp' }).replaced, null);
  assert.equal(add(S, { text: 'exact', supersedes: one.id }).replaced.id, one.id);
});
test('dropNote removes superseder and restores previous note', () => {
  const S = state(), old = add(S, { text: 'old' }).note, next = add(S, { text: 'next', supersedes: old.id }).note;
  assert.deepEqual(dropNote(S, 'missing'), { dropped: false, restored: [] });
  const out = dropNote(S, next.id);
  assert.equal(out.dropped, true); assert.deepEqual(out.restored, [old]);
  assert.equal(old.supersededBy, undefined); assert.equal(old.supersededAt, undefined);
});
test('1000-note cap evicts superseded notes before active; records active evictions', () => {
  const S = state();
  for (let i = 0; i < 1000; i++) S.notes.push({ id: `n${i}`, text: `note ${i}` });
  S.notes[4].supersededBy = 'replacement';
  const result = add(S, { text: 'last' });
  assert.equal(S.notes.length, 1000); assert.equal(S.notes.some(x => x.id === 'n4'), false);
  assert.deepEqual(result.evicted, []);
  const A = state();
  for (let i = 0; i < 1000; i++) A.notes.push({ id: `a${i}`, text: `note ${i}` });
  assert.deepEqual(add(A, { text: 'last' }).evicted, ['a0']); assert.equal(A.notes.length, 1000);
});
test('activeNotes excludes superseded notes and reverses order', () => {
  const S = { notes: [{ id: 'a' }, { id: 'b', supersededBy: 'c' }, { id: 'c' }] };
  assert.deepEqual(activeNotes(S).map(x => x.id), ['c', 'a']);
});
test('formatters preserve where wording and expose note/dead-end labels', () => {
  const ago = () => 'today', NICE = { gemini: 'Gemini' };
  const normal = { t: 'n', p: 'abc123', at: 1, by: 'gemini', about: 'a.md' };
  assert.match(formatNoteWhere(normal, ago, NICE), /remembered today by Gemini about a\.md/);
  assert.match(formatNoteWhere(normal, ago, NICE), /\(note abc123\)/);
  const dead = { ...normal, kind: 'dead_end' };
  assert.match(formatNoteWhere(dead, ago, NICE), /^dead end, remembered today/);
  assert.equal(formatNoteBrisk(dead), 'dead end remembered about a.md');
  assert.equal(formatNoteBrisk(normal), 'remembered about a.md');
  assert.equal(formatNoteMapSub(dead, ago, NICE), 'Dead end · Gemini, today');
  assert.equal(formatNoteMapSub({ ...normal, kind: 'decision' }, ago, NICE), 'Decision · Gemini, today');
  assert.equal(formatNoteMapSub(normal, ago, NICE), 'Gemini, today');
});
