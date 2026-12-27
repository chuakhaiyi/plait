// What a turn did to the files in its folder, whichever AI or command did it, and how to take it back.
const fs = require('node:fs'), path = require('node:path'), { diff } = require('./diff');
const SKIP = /^(node_modules|\.git|\.svn|\.venv|venv|__pycache__|dist|build|out|target|\.next|\.cache)$/i, MANY = 3000, EACH = 1e6, ALL = 3e7;

// Text files with their contents. null when the folder is too large to watch.
function look(cwd) {
  const got = new Map(); let n = 0, size = 0;
  const walk = dir => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isSymbolicLink()) continue; const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (!SKIP.test(f.name)) walk(p); continue; }
      if (!f.isFile()) continue; if (++n > MANY) throw new Error('many');
      const s = fs.statSync(p), key = `${s.size}:${s.mtimeMs}`; let text = null;
      if (s.size <= EACH && (size += s.size) <= ALL) { const b = fs.readFileSync(p); if (!b.subarray(0, 8000).includes(0)) text = b.toString('utf8'); }
      got.set(path.relative(cwd, p), { key, text });
    }
  };
  try { walk(cwd); } catch { return null; } return got;
}
function compare(before, after) {
  if (!before || !after) return []; const out = [];
  for (const [f, a] of after) { const b = before.get(f); if (b && (b.key === a.key || (b.text !== null && b.text === a.text))) continue; const known = a.text !== null && (!b || b.text !== null), d = known ? diff(b?.text || '', a.text) : {}; out.push({ f, how: b ? 'edit' : 'new', add: d.add, del: d.del, known, old: b ? b.text : null, now: a.text }); }
  for (const [f, b] of before) if (!after.has(f)) out.push({ f, how: 'gone', add: 0, del: b.text?.split('\n').length, known: b.text !== null, old: b.text, now: null });
  return out;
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
module.exports = { look, compare, since, undo };
