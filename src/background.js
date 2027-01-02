// Commands that keep running while the AI goes on: a server, a watcher, a long build. They belong to a chat, the user sees them there and can stop each one.
// They end when Plait closes, when their chat is deleted, or when the answer that started them is stopped.
const fs = require('node:fs'), { shell } = require('./tools'), { cut } = require('./lib');
// The end of what a program of an AI wrote to a file of its own.
const endOf = f => { if (!f) return ''; let h; try { h = fs.openSync(f, 'r'); const n = fs.fstatSync(h).size, b = Buffer.alloc(Math.min(n, 4000)); fs.readSync(h, b, 0, b.length, n - b.length); return b.toString('utf8'); } catch { return ''; } finally { if (h !== undefined) fs.closeSync(h); } };
const MOST = 5, GRACE = 2500, TAIL = 600;

// changed(list): called when one starts, says something or ends. run: takes the place of shell in tests.
function createBackground({ changed = () => {}, run = shell } = {}) {
  const all = new Map(), last = new Map(); let due = null;
  const list = () => [...all.values()].filter(j => j.live).map(j => ({ id: j.id, work: j.work, n: j.n, cmd: j.cmd, at: j.at, ai: j.ai, tail: j.read().trim().slice(-TAIL) }));
  const soon = now => { if (now) { clearTimeout(due); due = null; return changed(list()); } due ||= setTimeout(() => { due = null; changed(list()); }, 1000); due.unref?.(); };
  const stop = id => { const j = all.get(id); if (j?.live) { j.halted = true; j.stop(); } return !!j; };
  const how = j => j.live ? `It is still running, for ${Math.round((Date.now() - j.at) / 1000)} seconds now.` : j.halted ? 'It was stopped.' : j.ok ? 'It has ended without a fault.' : 'It has ended with a fault.';
  // Commands that an AI runs with its own program. They are seen and stopped here like the others, but the AI hears from them by itself. L: all that run now.
  let look = null; function show(work, ai, L) {
    const ids = new Set(L.map(x => `${work}:own-${x.id}`)); for (const j of [...all.values()]) if (j.work === work && j.own && !ids.has(j.id)) all.delete(j.id);
    for (const x of L) { const id = `${work}:own-${x.id}`; if (!all.has(id)) all.set(id, { id, work, n: '', cmd: x.cmd, ai, at: x.at, live: true, own: true, told: true, read: () => endOf(x.file?.()), stop: x.stop }); }
    const any = [...all.values()].some(j => j.own); if (any && !look) { look = setInterval(() => soon(true), 3000); look.unref?.(); } else if (!any) { clearInterval(look); look = null; } soon(true);
  }
  // The tools of one chat. mine: what this answer started.
  function of(work, ai) {
    const mine = new Set(), here = () => [...all.values()].filter(j => j.work === work && !j.own), find = n => { const j = here().find(j => j.n === String(n).trim().toLowerCase()); if (!j) throw new Error(`There is no command ${n}. ${here().length ? `There are: ${here().map(j => j.n).join(', ')}.` : 'None was started here.'}`); return j; };
    const until = (j, ms, seen) => new Promise(done => { const end = () => { clearInterval(t); clearTimeout(z); done(); }, t = setInterval(() => { if (!j.live || seen?.()) end(); }, 100), z = setTimeout(end, ms); j.done.then(end); });
    return {
      async start(cmd, cwd) {
        if (here().filter(j => j.live).length >= MOST) throw new Error(`${MOST} commands run in the background already. Stop one with check_command first.`);
        const n = last.get(work) || 0, j = { id: `${work}:${n + 1}`, work, n: `b${n + 1}`, cmd, ai, at: Date.now(), live: true, read: () => '' }; last.set(work, n + 1);
        for (const old of here().filter(x => !x.live && x.told).slice(0, -4)) all.delete(old.id); all.set(j.id, j); mine.add(j.id);
        j.done = run(cmd, cwd, Infinity, (halt, read) => { j.stop = halt; if (read) j.read = read; }, () => soon()).then(r => { j.live = false; j.ok = r.ok; j.read = () => r.out; soon(true); });
        soon(true); await until(j, GRACE); if (!j.live) j.told = true;
        return `${j.live ? `Started in the background as ${j.n}. Look at it with check_command.` : how(j)}\n${cut(j.read().trim(), 4000) || '(Nothing printed yet.)'}`;
      },
      async check(a) {
        const j = find(a.id); if (a.stop) { stop(j.id); await Promise.race([j.done, new Promise(r => setTimeout(r, 4000))]); }
        else if (a.wait > 0 && j.live) { const text = String(a.until || '').toLowerCase(); await until(j, Math.min(120, a.wait) * 1000, text ? () => j.read().toLowerCase().includes(text) : null); }
        if (!j.live) j.told = true; const out = j.read().trim(); return `${how(j)}\n${out.length > 8000 ? `[The start is left out.]\n${out.slice(-8000)}` : out || '(Nothing printed.)'}`;
      },
      name: n => here().find(j => j.n === String(n).trim().toLowerCase())?.cmd || String(n),
      // What ended since the AI last looked. Each is told once.
      news: () => here().filter(j => !j.live && !j.told).map(j => { j.told = true; return `(Plait: the background command ${j.n}, ${j.cmd.slice(0, 200)}, is over. ${how(j)} Its last output:\n${j.read().trim().slice(-1500) || 'none'})`; }).join('\n\n'),
      still: () => { const L = here().filter(j => j.live); return L.length ? `(Plait: still running in the background: ${L.map(j => `${j.n} ${j.cmd.slice(0, 120)}`).join('; ')})` : ''; },
      drop: () => mine.forEach(stop),
    };
  }
  return { of, list, stop, show, any: work => [...all.values()].some(j => j.work === work && j.live), drop(work) { for (const j of [...all.values()]) if (j.work === work) { stop(j.id); all.delete(j.id); } last.delete(work); soon(true); }, close() { clearTimeout(due); clearInterval(look); changed = () => {}; for (const id of all.keys()) stop(id); } };
}
module.exports = { createBackground, MOST };
