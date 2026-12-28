// Looks in Downloads for an export of your chats, only while you asked for that. It says that the file is there and reads no chats.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { look, form, zipNames, tar, geminiFile } = require('./import');
const DAY = 864e5, HEAD = 65536, EXPORT = /\.(?:zip|tgz|tar\.gz|json|html?)$/i, HALF = ['.crdownload', '.part', '.download'];

const part = (file, tail) => { const fd = fs.openSync(file, 'r'); try { const n = Math.min(HEAD, fs.fstatSync(fd).size), b = Buffer.alloc(n), got = fs.readSync(fd, b, 0, n, tail ? fs.fstatSync(fd).size - n : 0); return b.subarray(0, got); } finally { fs.closeSync(fd); } };
function whose(names, name) {
  if (names.some(geminiFile)) return 'gemini'; const any = r => names.some(n => r.test(n)); if (!any(/(?:^|\/)conversations(?:-\d+)?\.json$/i)) return '';
  if (any(/(?:^|\/)(?:chat\.html|message_feedback\.json|shared_conversations\.json|model_comparisons\.json|user\.json)$/i)) return 'chatgpt';
  return any(/(?:^|\/)(?:users|projects|memories)\.json$|(?:^|\/)projects\//i) || /^data-\d{4}/i.test(name) ? 'claude' : any(/conversations-\d+\.json$/i) ? 'chatgpt' : '';
}
// 'claude', 'chatgpt', 'gemini', or '' for any other file. Of a zip only the table of names is read, of the others the first 64 KB.
function sniff(file) {
  try {
    const name = path.basename(file); if (!EXPORT.test(name)) return ''; const how = form(file);
    if (how === 'zip') return whose(zipNames(file, 2e7), name);
    if (how === 'tgz') return whose([...tar(zlib.gunzipSync(part(file), { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 7e7 }))].map(e => e.name), name);
    const page = /\.html?$/i.test(name); if (!page && !/\.json$/i.test(name)) return '';
    return look(name, part(file).toString('latin1') + (page ? part(file, true).toString('latin1') : '')); // Google's page starts with a long style sheet, so its end is read too
  } catch { return ''; }
}

// steady: how long a file must stay the same before it counts as finished.
function createBring({ dir, found, steady = 1500 }) {
  const waiting = new Map, told = new Set, other = new Map; let eye = null, end = null, closed = false;
  const again = (name, was, tries) => { clearTimeout(waiting.get(name)); const t = setTimeout(() => { waiting.delete(name); step(name, was, tries); }, steady); t.unref(); waiting.set(name, t); };
  const soon = name => { const n = HALF.reduce((x, h) => x.endsWith(h) ? x.slice(0, -h.length) : x, name); if (EXPORT.test(n)) again(n, '', 0); };
  function step(name, was, tries) {
    try {
      const file = path.join(dir, name), s = fs.statSync(file), now = `${s.size}|${s.mtimeMs}`, key = `${name}|${s.size}`; if (!s.isFile() || told.has(key) || other.get(name) === now) return;
      if (now !== was) return again(name, now, 0);
      if (!s.size || HALF.some(h => fs.existsSync(file + h))) return; // the browser is still at it, and its last step is noticed
      const ai = sniff(file); if (!ai) { if (tries < 3) again(name, now, tries + 1); else other.set(name, now); return; } // a virus scanner can hold a new file for a moment. After that it is another file, and looking at it can itself count as a change
      told.add(key); found({ file, name, ai, at: Math.round(s.mtimeMs), size: s.size });
    } catch { /* gone again, or not ours to read */ }
  }
  const sweep = () => { try { for (const name of fs.readdirSync(dir)) if (EXPORT.test(name)) try { const s = fs.statSync(path.join(dir, name)); if (Math.max(s.mtimeMs, s.ctimeMs) > Date.now() - 7 * DAY) soon(name); } catch { /* gone again */ } } catch { /* no such folder */ } };
  const stop = () => { clearTimeout(end); for (const t of waiting.values()) clearTimeout(t); waiting.clear(); const w = eye; eye = null; try { w?.close(); } catch { /* already closed */ } };
  return {
    watch(on) {
      stop(); if (!on || closed) return;
      try { const w = eye = fs.watch(dir, { persistent: false }, (_, name) => { if (eye !== w) return; if (name) soon(String(name)); else sweep(); }); w.on('error', () => { try { w.close(); } catch { /* already closed */ } if (eye === w) eye = null; }); } catch { /* the look below still works */ }
      sweep(); end = setTimeout(stop, 14 * DAY); end.unref();
    },
    close() { closed = true; stop(); },
  };
}
module.exports = { createBring, sniff };
