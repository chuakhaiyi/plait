// Files and folders, with the ways in which Windows differs: one place for everyone who checks, names or replaces them.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

// Links can point out of the folder and short names like GIT~1 hide what they stand for, so the real path is what counts.
const there = p => !!fs.lstatSync(p, { throwIfNoEntry: false }); // also true for a link to nothing, which realpath then refuses
function inside(cwd, file) {
  const out = () => { throw new Error('Only files in this folder can be used.'); }, root = fs.realpathSync.native(cwd), full = path.resolve(root, String(file || '.'));
  let real = full, rest = ''; while (!there(real)) { const up = path.dirname(real); if (up === real) out(); rest = path.join(path.basename(real), rest); real = up; } // a drive that is not there has nothing above it
  real = path.join(fs.realpathSync.native(real), rest); const rel = path.relative(root, real);
  if (rel.includes(':') && !path.isAbsolute(rel)) throw new Error('That file name cannot be used.'); // a colon would write into a hidden part of a file
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) out();
  return real;
}
// holdsHome: the home folder or one above it. wide: that, or a whole drive. Too much to index, to watch or to allow at once.
const holdsHome = dir => { const x = path.relative(dir, os.homedir()); return !x || !(x === '..' || x.startsWith('..' + path.sep) || path.isAbsolute(x)); };
const wide = dir => holdsHome(dir) || path.parse(path.resolve(dir)).root === path.resolve(dir);

// Windows keeps these names for devices, also with an ending: con.txt.
const TAKEN = /^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i;
const freeName = (name, more = '_') => name.replace(TAKEN, `$1${more}`);
const fileName = (text, max = 80, gap = ' ') => freeName(String(text ?? '').replace(/[<>:"/\\|?*\x00-\x1f]/g, gap).replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, max).replace(/[. ]+$/, ''));

// Puts a finished file or folder in the place of the old one, whole or not at all. A virus scanner may hold it for a moment.
const nap = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function swap(from, to) { for (let n = 0; ; n++) try { return fs.renameSync(from, to); } catch (e) { if (n > 4 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e; nap(20 * (n + 1)); } }
// A folder for a moment. When something still holds it, it stays for Windows to clean up: the work itself went well.
const drop = dir => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* still held */ } };
module.exports = { inside, there, holdsHome, wide, freeName, fileName, swap, drop };
