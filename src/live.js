// Tells which files of a space changed, moments after they do. Windows reports the changes itself, so nothing is searched and an idle folder costs nothing.
const fs = require('node:fs'), path = require('node:path'), { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const NOISE = /(^|[\\/])(\.[^\\/]+|node_modules|bower_components|__pycache__|site-packages|dist|coverage|Pods|DerivedData|\$RECYCLE\.BIN)([\\/]|$)|\.(log|tmp|lock|part|crdownload)$|(^|[\\/])~\$/i;
const MANY = 200, FLOOD = 400;

// changed(id, paths): what changed, or null when it was too much to tell one by one.
function watcher({ changed, gone = () => {}, calm = 800, most = 4000, rest = 4000 }) {
  const open = new Map();
  const shut = id => { const x = open.get(id); if (!x) return; clearTimeout(x.t); open.delete(id); try { x.w?.close(); } catch { /* the folder is gone */ } }, lose = id => { shut(id); gone(id); };
  async function flush(id) {
    const x = open.get(id); if (!x || (!x.all && !x.paths.size)) return; clearTimeout(x.t); let all = x.all; const L = [...x.paths], made = x.made; Object.assign(x, { t: 0, since: 0, all: false, paths: new Set(), made: new Set() });
    // A folder that was moved in or renamed is told as one change, so its files have to be looked for.
    if (!all) for (const p of made) if (await fs.promises.stat(path.join(x.dir, p)).then(s => s.isDirectory(), () => false)) { all = true; break; }
    if (open.get(id) === x) await changed(id, all ? null : L.map(p => path.join(x.dir, p)));
  }
  // Told about thousands of files at once, such as an installation, Windows' reports themselves cost time. Then it looks away, longer each time, and catches up with one search when it is calm.
  function flood(id, x) { try { x.w.close(); } catch { /* already closed */ } x.w = null; x.all = true; clearTimeout(x.t); x.away = Math.min(rest * 8, (x.away || rest / 2) * 2); x.t = setTimeout(() => { if (open.get(id) === x && !watch(id, x)) lose(id); }, x.away); x.t.unref?.(); }
  function watch(id, x) {
    let n = 0, from = Date.now(); const later = ms => { clearTimeout(x.t); x.t = setTimeout(() => { x.away = 0; flush(id).catch(() => {}); }, ms); x.t.unref?.(); };
    try {
      const w = x.w = fs.watch(x.dir, { recursive: true, persistent: false }, (how, p) => {
        if (x.w !== w || open.get(id) !== x) return; const now = Date.now(); if (now - from > 1000) { from = now; n = 0; } if (++n > FLOOD) return flood(id, x);
        if (p && path.basename(p) !== '.gitignore' && NOISE.test(p)) return;
        if (!p || path.basename(p) === '.gitignore' || x.paths.size >= MANY) x.all = true; else { x.paths.add(p); if (how === 'rename') x.made.add(p); }
        x.since ||= now; later(Math.max(0, Math.min(calm, x.since + most - now)));
      });
      w.on('error', () => { if (x.w === w) lose(id); }); if (x.all) later(calm * 2); return true;
    } catch { return false; } // some network folders cannot be watched. They are still looked through as before.
  }
  function start(id, dir) { const x = { dir, paths: new Set(), made: new Set(), all: false, since: 0, t: 0 }; open.set(id, x); if (watch(id, x)) return true; lose(id); return false; }
  return {
    // want: [id, folder] of every space that is in use now. Returns those that were not watched until now.
    use(want) { const now = new Map(want); for (const [id, x] of [...open]) if (now.get(id) !== x.dir) shut(id); return [...now].filter(([id, dir]) => !open.has(id) && start(id, dir)).map(([id]) => id); },
    on: id => open.has(id), flush, close() { for (const id of [...open.keys()]) shut(id); },
  };
}

// The same in a small thread of its own, so that the window never waits for it. The thread ends when nothing is watched.
function createLive({ changed, ...how }) {
  let t = null, n = 0, last = Promise.resolve(); const now = new Map(), wait = new Map();
  const stop = () => { const w = t; t = null; for (const ok of wait.values()) ok(); wait.clear(); if (!w) return; w.postMessage({ end: true }); setTimeout(() => w.terminate(), 3000).unref(); }; // it closes what it watches and leaves by itself
  function thread() {
    const w = new Worker(__filename, { workerData: { live: how }, resourceLimits: { maxOldGenerationSizeMb: 64 } }); w.unref();
    w.on('message', m => { if (w !== t) return; if (m.gone) now.delete(m.gone); else if (m.done) last.then(() => { wait.get(m.done)?.(); wait.delete(m.done); }); else last = Promise.resolve(changed(m.id, m.paths)).catch(() => {}); });
    const end = () => { if (w === t) { now.clear(); stop(); } }; w.on('error', end).on('exit', end); return w;
  }
  return {
    use(want) {
      const next = new Map(want), fresh = [...next].filter(([id, dir]) => now.get(id) !== dir).map(([id]) => id); if (!fresh.length && next.size === now.size) return [];
      now.clear(); for (const [id, dir] of next) now.set(id, dir); if (!now.size) stop(); else (t ||= thread()).postMessage({ use: [...now] }); return fresh;
    },
    on: id => now.has(id),
    // What changed until now is told before this resolves.
    flush(id) { if (!t || !now.has(id)) return Promise.resolve(); return new Promise(ok => { const k = ++n, late = setTimeout(ok, 1500); wait.set(k, () => { clearTimeout(late); ok(); }); t.postMessage({ flush: k, id }); }); },
    close() { now.clear(); stop(); },
  };
}
if (!isMainThread && workerData?.live) {
  const L = watcher({ ...workerData.live, changed: (id, paths) => parentPort.postMessage({ id, paths }), gone: id => parentPort.postMessage({ gone: id }) });
  parentPort.on('message', async m => { if (m.end) { L.close(); parentPort.close(); } else if (m.use) L.use(m.use); else { await L.flush(m.id).catch(() => {}); parentPort.postMessage({ done: m.flush }); } });
}
module.exports = { createLive };
