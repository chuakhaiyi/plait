'use strict';
const crypto = require('node:crypto');
const KINDS = new Set(['fact', 'decision', 'dead_end']);

function normalizeKind(value) {
  const k = String(value ?? '').trim().toLowerCase().replace(/-/g, '_').replace(/\s+/g, '_');
  return KINDS.has(k) && k !== 'fact' ? k : undefined;
}
function normalizeAbout(S, value, tidy, path) {
  let about = tidy(String(value || '')).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (about && S.root && path.isAbsolute(about)) about = S.rel ? S.rel(about) : tidy(path.relative(S.root, about));
  about = about ? path.posix.normalize(about).replace(/^\.\//, '').replace(/\/$/, '') : '';
  return !about || /^[a-z]:/i.test(about) || about === '.' || about === '..' || about.startsWith('../') || path.isAbsolute(about) || about.length > 400 ? '' : about;
}

function addNote(S, note, { mask, clip, tidy, path }) {
  const text = mask(clip(note.text, 1200)).trim();
  if (!text) throw new Error('Write what to remember.');
  const about = normalizeAbout(S, note.about, tidy, path);
  const kind = normalizeKind(note.kind);
  const target = typeof note.supersedes === 'string' ? note.supersedes.trim() : '';
  const active = S.notes.filter(x => !x.supersededBy);
  if (!target) {
    const same = active.find(x => x.text === text && x.about === about && (x.kind || '') === (kind || ''));
    if (same) return { note: same, duplicate: true, superseded: [], evicted: [] };
  }
  let old = target ? active.find(x => x.id === target) || null : null;
  if (target && !old && target.length >= 4) {
    let matches = active.filter(x => x.text.toLowerCase().includes(target.toLowerCase()));
    if (about && matches.length > 1) { const same = matches.filter(x => x.about.toLowerCase() === about.toLowerCase()); if (same.length) matches = same; }
    if (matches.length > 1) throw new Error(`Nothing was remembered: "${clip(target, 60)}" fits ${matches.length} notes. Call remember again with the id of the one to replace: ${matches.slice(-6).map(x => `${x.id} ("${clip(x.text, 70)}")`).join('; ')}`);
    old = matches[0] || null;
  }
  const n = { id: crypto.randomUUID().slice(0, 12), text, by: clip(note.by, 40), work: note.work || '', about,
    was: (S.fileOf ? S.fileOf(about) : S.docs.get('f:' + about))?.h || '', at: Date.now(), ...(kind && { kind }) };
  const superseded = [];
  if (old) {
    old.supersededBy = n.id; old.supersededAt = n.at; n.supersedes = old.id; superseded.push(old.id);
  }
  S.notes.push(n);
  const evicted = [];
  while (S.notes.length > 1000) {
    let i = S.notes.findIndex(x => !!x.supersededBy);
    if (i < 0) i = 0;
    const [gone] = S.notes.splice(i, 1);
    if (!gone.supersededBy) evicted.push(gone.id);
  }
  return { note: n, duplicate: false, superseded, evicted, replaced: old || null };
}

function dropNote(S, id) {
  const i = S.notes.findIndex(x => x.id === id);
  if (i < 0) return { dropped: false, restored: [] };
  S.notes.splice(i, 1);
  const restored = [];
  for (const x of S.notes) if (x.supersededBy === id) {
    delete x.supersededBy; delete x.supersededAt; restored.push(x);
  }
  return { dropped: true, restored };
}
function activeNotes(S) { return [...S.notes.filter(x => !x.supersededBy)].reverse(); }
function formatNoteWhere(d, ago, NICE) {
  const lead = d.kind === 'dead_end' ? 'dead end, remembered' : 'remembered';
  return `${lead} ${ago(d.at)}${d.by ? ` by ${NICE[d.by] || d.by}` : ''}${d.about ? ` about ${d.about}` : ''} (note ${d.p})`;
}
function formatNoteBrisk(d) {
  return `${d.kind === 'dead_end' ? 'dead end remembered' : 'remembered'}${d.about ? ` about ${d.about}` : ''}`;
}
function formatNoteMapSub(d, ago, NICE) {
  const who = NICE[d.by] || d.by || 'You';
  const lead = d.kind === 'dead_end' ? 'Dead end · ' : d.kind === 'decision' ? 'Decision · ' : '';
  return `${lead}${who}, ${ago(d.at)}`;
}
module.exports = { KINDS, addNote, dropNote, activeNotes, formatNoteWhere, formatNoteBrisk, formatNoteMapSub };
