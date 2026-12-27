// What you chose in setup: where Plait lives and where your things are kept. Always read from the same small file.
const fs = require('node:fs'), path = require('node:path');
const file = home => path.join(home, 'where.json');
function read(home) { let j = {}; try { j = JSON.parse(fs.readFileSync(file(home), 'utf8')); } catch { /* nothing chosen yet */ } const dir = v => typeof v === 'string' && path.isAbsolute(v) ? v : ''; return { app: dir(j.app), data: dir(j.data), files: dir(j.files), first: j.first && typeof j.first === 'object' ? j.first : null }; }
function write(home, x) { fs.mkdirSync(home, { recursive: true }); const f = file(home); fs.writeFileSync(f + '.new', JSON.stringify(x)); fs.renameSync(f + '.new', f); }
// A folder you pick gets a folder of ours inside it, so that nothing of yours is ever mixed in or removed.
const ours = (p, name = 'Plait') => path.basename(p).toLowerCase() === name.toLowerCase() ? p : path.join(p, name);
const DATA = ['plait.db', 'plait.db-wal', 'plait.db-shm', 'skills'];
// Copies Plait itself leaves beside the conversations, see restore.js.
const LEFT = /^(before-restore-\d+|could-not-open-\d+|restore)\.db(\.part)?(-wal|-shm)?$/;
module.exports = { read, write, ours, DATA, LEFT };
