// What a turn did to the files in its folder, whichever AI or command did it, and how to take it back.
const fs = require('node:fs'), path = require('node:path'), { Worker, parentPort, workerData } = require('node:worker_threads'), { diff } = require('./diff'), office = require('./office');
const SKIP = /^(node_modules|\.git|\.svn|\.venv|venv|__pycache__|dist|build|out|target|\.next|\.cache|\.plait)$/i, MANY = 3000, EACH = 1e6, ALL = 3e7, WORD = /\.docx$/i;

// Text files with their contents. null when the folder is too large to watch. keep: Word files as they are too, so that their text before a change can still be read.
function look(cwd, keep) {
  const got = new Map(), L = []; let size = 0, docs = 0;
  const walk = dir => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isSymbolicLink()) continue; const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (!SKIP.test(f.name)) walk(p); continue; }
      if (f.isFile() && L.push(p) > MANY) throw new Error('many'); // counted before any is read
    }
  };
  try {
    walk(cwd);
    for (const p of L) {
      const s = fs.statSync(p), key = `${s.size}:${s.mtimeMs}`; let text = null;
      if (s.size <= EACH && (size += s.size) <= ALL) { const b = fs.readFileSync(p); if (!b.subarray(0, 8000).includes(0)) text = b.toString('utf8'); }
      got.set(path.relative(cwd, p), { key, text, ...(keep && text === null && WORD.test(p) && s.size <= EACH && (docs += s.size) <= ALL && { raw: fs.readFileSync(p) }) });
    }
  } catch { return null; } return got;
}
function compare(before, after) {
  if (!before || !after) return []; const out = [];
  for (const [f, a] of after) { const b = before.get(f); if (b && (b.key === a.key || (b.text !== null && b.text === a.text))) continue; const known = a.text !== null && (!b || b.text !== null), d = known ? diff(b?.text || '', a.text) : {}; out.push({ f, how: b ? 'edit' : 'new', add: d.add, del: d.del, known, old: b ? b.text : null, now: a.text }); }
  for (const [f, b] of before) if (!after.has(f)) out.push({ f, how: 'gone', add: 0, del: b.text?.split('\n').length, known: b.text !== null, old: b.text, now: null });
  return out;
}
// The text of the Word files in such a list, as { old, now }. Only for comparing: they cannot be put back from it.
function written(list, before, cwd) {
  for (const c of list) { if (c.known || c.how === 'gone' || !WORD.test(c.f)) continue; const was = before.get(c.f); if (was && !was.raw) continue; try { const p = path.join(cwd, c.f), b = fs.readFileSync(p); c.doc = { old: was ? office.read(p, was.raw).text : '', now: office.read(p, b).text }; } catch { /* not readable now */ } } return list;
}
// The same list for an answer that was cut off, from the notes kept while it worked: [{ f, old, was }].
function since(cwd, notes) {
  return notes.flatMap(({ f, old, was }) => {
    const p = path.join(cwd, f); let now = null; try { const b = fs.readFileSync(p); if (b.length > EACH || b.subarray(0, 8000).includes(0)) return []; now = b.toString('utf8'); } catch { /* it was removed */ }
    if (now === old || (was && old === null)) return []; const d = diff(old || '', now || '');
    return [{ f, how: !was ? 'new' : now === null ? 'gone' : 'edit', add: d.add, del: d.del, known: true, old, now, sure: true }];
  });
}
// Puts files back, but only those nobody touched since.
function undo(cwd, list, inside) {
  const left = [];
  for (const c of list) {
    try {
      const p = inside(cwd, path.resolve(cwd, c.f)), is = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
      if (!c.known || is !== c.now) { left.push(c.f); continue; }
      if (c.old === null) fs.rmSync(p); else { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c.old); }
    } catch { left.push(c.f); }
  }
  return left;
}
// The same two looks, away from the window's thread: with a slow disk or a virus scanner they can take many seconds.
let t = null, n = 0, open = 0, idle; const wait = new Map();
function call(op, id, cwd) {
  return new Promise((ok, no) => {
    if (!t) {
      const w = t = new Worker(__filename, { workerData: 'plait-changes' });
      const end = e => { if (t === w) t = null; for (const [k, x] of wait) if (x.w === w) { wait.delete(k); x.no(e || new Error('It ended.')); } };
      w.on('message', m => { const x = wait.get(m.n); wait.delete(m.n); if (!wait.size) w.unref(); if (m.e) x?.no(new Error(m.e)); else x?.ok(m.r); }); w.on('error', end); w.on('exit', () => end());
    }
    clearTimeout(idle); wait.set(++n, { ok, no, w: t }); t.ref(); t.postMessage({ n, op, id, cwd });
  });
}
const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!open && !wait.size) { t?.terminate(); t = null; } }, 60000); idle.unref?.(); };
// ready: the files as they are now. peek(): what changed until now. end(): the same, and it is over. Without the helper thread it is done here.
function watch(cwd) {
  const id = ++n; let before = null; open++;
  const ready = call('look', id, cwd).catch(() => look(cwd, true)).then(r => before = r);
  return { ready, async end() { await ready; try { return before ? await call('end', id, cwd).catch(() => compare(before, look(cwd))) : []; } finally { open--; rest(); } }, async peek() { await ready; return before ? call('peek', id, cwd).catch(() => written(compare(before, look(cwd)), before, cwd)) : []; } };
}
if (workerData === 'plait-changes') {
  const had = new Map();
  parentPort.on('message', ({ n, op, id, cwd }) => {
    try {
      if (op === 'look') { const r = look(cwd, true); if (r) had.set(id, r); parentPort.postMessage({ n, r: r && new Map([...r].map(([f, { key, text }]) => [f, { key, text }])) }); return; }
      const b = had.get(id); if (op === 'end') had.delete(id); if (!b) throw new Error('Unknown'); const r = compare(b, look(cwd)); parentPort.postMessage({ n, r: op === 'peek' ? written(r, b, cwd) : r });
    } catch (e) { parentPort.postMessage({ n, e: e.message }); }
  });
}
module.exports = { look, compare, since, undo, watch };
