// What you chose in setup: where Plait lives and where your things are kept. Always read from the same small file.
const fs = require('node:fs'), path = require('node:path'), { swap } = require('./disk');
const file = home => path.join(home, 'where.json');
function read(home) { let j = {}; try { j = JSON.parse(fs.readFileSync(file(home), 'utf8')); } catch { /* nothing chosen yet */ } const dir = v => typeof v === 'string' && path.isAbsolute(v) ? v : ''; return { app: dir(j.app), data: dir(j.data), files: dir(j.files), first: j.first && typeof j.first === 'object' ? j.first : null }; }
function write(home, x) { fs.mkdirSync(home, { recursive: true }); const f = file(home); fs.writeFileSync(f + '.new', JSON.stringify(x)); swap(f + '.new', f); }
// A folder you pick gets a folder of ours inside it, so that nothing of yours is ever mixed in or removed.
const ours = (p, name = 'Plait') => path.basename(p).toLowerCase() === name.toLowerCase() ? p : path.join(p, name);
const holds = (a, b) => (path.resolve(b) + path.sep).toLowerCase().startsWith(path.resolve(a).toLowerCase() + path.sep), same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
// One folder for everything: we make what we need inside it.
const split = p => ({ app: path.join(p, 'Program'), data: path.join(p, 'Conversations'), files: path.join(p, 'Files') });
// Updates replace the program folder, so nothing of yours may be in it. When you pick the same folder twice, we part them for you.
// fixed: the program is there already and does not move.
function apart(x, fixed) {
  const { app, data, files } = x, in1 = split(app); let y = { ...x };
  if (holds(app, data) || holds(app, files)) y = fixed ? { app, data: holds(app, data) ? path.join(path.dirname(app), 'Plait conversations') : data, files: holds(app, files) ? path.join(path.dirname(app), 'Plait files') : files } : { app: in1.app, data: same(app, data) ? in1.data : data, files: same(app, files) ? in1.files : files };
  if (same(y.data, y.files)) y = { ...y, data: path.join(y.data, 'Conversations'), files: path.join(y.files, 'Files') };
  if (holds(y.data, y.app)) y.data = path.join(y.data, 'Conversations'); if (holds(y.files, y.app) || holds(y.files, y.data)) y.files = path.join(y.files, 'Files');
  return y;
}
const DATA = ['plait.db', 'plait.db-wal', 'plait.db-shm', 'skills'];
// Copies Plait itself leaves beside the conversations, see restore.js.
const LEFT = /^(before-restore-\d+|could-not-open-\d+|restore)\.db(\.part)?(-wal|-shm)?$/;
module.exports = { read, write, ours, split, apart, holds, DATA, LEFT };
