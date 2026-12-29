// A backup may come from someone else, or be damaged. It is checked, and loses its power to act, before it replaces anything.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { createStore } = require('./store'), { fromBackup } = require('./autos'), { okMode } = require('./fold'), { tame } = require('./board'), routes = require('./routes');

const plain = x => !!x && typeof x === 'object' && !Array.isArray(x), kind = x => Array.isArray(x) ? 'list' : typeof x;
const okId = x => typeof x === 'string' && /^[\w][\w:.-]{0,150}$/.test(x), rows = x => (Array.isArray(x) ? x : []).filter(plain);

// Settings of the wrong kind fall back to the usual ones. Permissions, folders and addresses never come from a backup.
function settingsFrom(s, usual) {
  const out = {}; for (const k in usual) if (k in s && kind(s[k]) === kind(usual[k]) && (typeof s[k] !== 'number' || Number.isFinite(s[k]))) out[k] = s[k];
  for (const k of ['edits', 'relay', 'web', 'screen', 'root', 'startup']) out[k] = usual[k];
  const custom = rows(out.custom).filter(c => okId(c.id) && typeof c.name === 'string').map(({ kind, ...c }) => ({ ...c, hue: Number(c.hue) || 0, ...(kind === 'opencode' && { kind }) })), hues = Object.fromEntries(Object.entries(plain(out.hues) ? out.hues : {}).filter(([k, v]) => okId(k) && Number.isFinite(v))), marks = Object.fromEntries(Object.entries(plain(out.marks) ? out.marks : {}).filter(([k, v]) => okId(k) && typeof v === 'string' && /^[a-z]{1,20}$/.test(v))), off = plain(out.off) ? { ...out.off } : {}; for (const c of custom) off[c.id] = true;
  const compact = okMode(s.compact) ? s.compact : usual.compact, compactOf = Object.fromEntries(Object.entries(plain(s.compactOf) ? s.compactOf : {}).filter(([k, v]) => okId(k) && okMode(v)));
  return { ...out, compact, compactOf, custom, off, hues, marks, mcp: rows(out.mcp).filter(m => okId(m.id) && typeof m.name === 'string').map(m => ({ ...m, on: false })),
    spaces: rows(out.spaces).filter(x => okId(x.id) && typeof x.name === 'string').map(({ folder, shelf, check, auto, ...x }) => ({ ...x, h: Number(x.h) || 0, icon: typeof x.icon === 'string' && /^[a-z]+$/.test(x.icon) ? x.icon : 'leaf' })),
    skills: rows(out.skills).filter(x => typeof x.name === 'string' && typeof x.prompt === 'string').map(x => typeof x.dir === 'string' && /^[\p{L}\p{N}-]+$/u.test(x.dir) ? x : (({ dir, ...y }) => y)(x)),
    labels: (out.labels || usual.labels).filter(x => typeof x === 'string'), order: (out.order || usual.order).filter(okId), keep: rows(out.keep), paths: routes.own(out.paths), restored: true };
}
function workFrom(w) {
  if (!plain(w) || !Array.isArray(w.segs)) return null;
  const text = k => typeof w[k] === 'string' ? w[k] : '', time = k => Number.isFinite(w[k]) ? w[k] : 0;
  const segs = rows(w.segs).filter(s => okId(s.ai)).map(s => ({ ai: s.ai, m: rows(s.m).filter(m => typeof m.r === 'string' && m.r !== 'files').map(m => ({ ...m, t: typeof m.t === 'string' ? m.t : '', ...(m.ai !== undefined && { ai: okId(m.ai) ? m.ai : s.ai }) })) }));
  // A session name is handed to the AI's program, so only names that cannot be read as a switch are kept.
  const sessions = Object.fromEntries(Object.entries(plain(w.sessions) ? w.sessions : {}).filter(([k, s]) => okId(k) && plain(s) && okId(s.id)));
  const { cwd, limit, error, full, link, queue, resume, ...rest } = w;
  return { ...rest, id: okId(w.id) ? w.id : crypto.randomUUID(), t: text('t') || 'Untitled', sp: text('sp'), label: text('label'), due: text('due'), created: time('created'), at: time('at'), files: rows(w.files).filter(f => typeof f.path === 'string' && typeof f.name === 'string'), sessions, segs };
}
// Makes `to` from the backup at `from`, or throws and leaves nothing behind.
function prepare(from, to, usual) {
  const tmp = to + '.part', drop = () => { for (const x of ['', '-wal', '-shm']) fs.rmSync(tmp + x, { force: true }); };
  drop(); let s;
  try {
    fs.copyFileSync(from, tmp); s = createStore(tmp); if (!s.sound()) throw new Error('damaged');
    const old = s.get('settings'), ids = s.keys('work:'); if (!plain(old) && !ids.length) throw new Error('empty');
    s.together(() => {
      s.set('settings', settingsFrom(plain(old) ? old : {}, usual));
      s.set('autos', fromBackup(s.get('autos')));
      for (const p of ['info:', 'mcp:', 'undo:', 'wip:', 'head:']) for (const k of s.keys(p)) s.del(k);
      for (const k of s.keys('board:')) { const b = tame(s.get(k)); if (b.sp && k === 'board:' + b.sp) s.set(k, b); else s.del(k); }
      for (const k of ids) { const was = s.get(k), w = workFrom(was); if (!w || 'work:' + w.id !== k) s.drop(k.slice(5)); if (w) s.save(w); }
    });
    s.close(); s = null; fs.renameSync(tmp, to);
  } catch (e) { try { s?.close(); } catch { /* never opened */ } drop(); throw new Error(/ENOSPC/.test(e.code) ? 'There is not enough room on the drive.' : 'That file is not a Plait backup, or it is damaged.'); }
}
// Swapped in before the data is opened. What was there is kept beside it.
function swapIn(dir) {
  const next = path.join(dir, 'restore.db'), now = path.join(dir, 'plait.db'); if (!fs.existsSync(next)) return;
  let old; if (fs.existsSync(now)) { createStore(now).close(); old = path.join(dir, `before-restore-${Date.now()}.db`); fs.renameSync(now, old); }
  for (const x of ['-wal', '-shm']) fs.rmSync(now + x, { force: true });
  try { fs.renameSync(next, now); } catch (e) { if (old) fs.renameSync(old, now); throw e; }
}
// The newest copy from before a restore, for when Plait's data cannot be opened.
const earlier = dir => { try { return fs.readdirSync(dir).filter(f => /^before-restore-\d+\.db$/.test(f)).sort().at(-1); } catch { return undefined; } };
function goBack(dir) {
  const f = earlier(dir), now = path.join(dir, 'plait.db'); if (!f) return;
  for (const x of ['', '-wal', '-shm']) if (fs.existsSync(now + x)) fs.renameSync(now + x, path.join(dir, `could-not-open-${Date.now()}.db${x}`));
  fs.renameSync(path.join(dir, f), now);
}
module.exports = { settingsFrom, prepare, swapIn, earlier, goBack };
