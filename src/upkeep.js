// Keeps the AIs' own programs up to date, as Plait does with itself. Each program updates the way it was installed. It happens only while nothing works with it,
// and afterwards it has to start: if it does not, it is put in again from its makers.
const { execFile } = require('node:child_process'), os = require('node:os'), path = require('node:path'), { newer } = require('./update'), { OPENCODE } = require('./find'), { powershell } = require('./proc');
const NPM = { claude: '@anthropic-ai/claude-code', chatgpt: '@openai/codex' }; // where their newest version can be looked up without starting anything
const WINGET = { claude: 'Anthropic.ClaudeCode', chatgpt: 'OpenAI.Codex', gemini: 'Google.AntigravityCLI' }, PINNED = { opencode: OPENCODE }, IMAGE = { chatgpt: 'codex.exe', gemini: 'agy.exe' }; // Claude Code keeps each version in a file of its own, so it may run
const TRACKED = [...Object.keys(WINGET), ...Object.keys(PINNED)];
const DAY = 864e5, REST = 3 * 60000, num = s => String(s || '').match(/\d+\.\d+\.\d+/)?.[0] || '';
// Only this copy counts: the ChatGPT app, for example, brings a codex.exe of its own that is always running.
function homes(cmd) {
  const f = cmd.at(-1), npm = f.match(/^(.*[\\/]node_modules[\\/]@openai)[\\/]/)?.[1]; if (npm) return [npm];
  return [path.dirname(f), ...(/[\\/]OpenAI[\\/]Codex[\\/]/i.test(f) ? [path.join(os.homedir(), '.codex', 'packages')] : [])];
}
const runningNow = (image, cmd) => new Promise(ok => execFile(powershell(), ['-NoProfile', '-NonInteractive', '-Command', `Get-Process -Name '${image.replace(/\.exe$/, '')}' -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }`], { windowsHide: true, timeout: 20000 }, (e, out) => { const H = homes(cmd).map(h => (h + path.sep).toLowerCase()); ok(String(out || '').split(/\r?\n/).some(p => p && H.some(h => p.toLowerCase().startsWith(h)))); }));

// programs: programs.js. idle(ai, now): whether the AI may be taken away for a minute; it also lets go of a program kept open. on(): the setting. saved: what was known before, keep(x) stores it.
function createUpkeep({ programs, get, idle, on, tell, saved = {}, keep = () => {}, alive = runningNow, freed = () => {}, settle = 1500, clock = Date.now, refreshed = () => {} }) {
  const now = Object.fromEntries(TRACKED.map(a => [a, { version: saved[a]?.version || '', at: saved[a]?.at || 0, state: '' }])), busy = new Map(); let quietSince = clock();
  const say = (a, x) => { Object.assign(now[a], x); keep(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, { version: v.version, at: v.at }]))); tell(now); };
  async function latest(a, signal) { if (!NPM[a]) return ''; try { const r = await get(`https://registry.npmjs.org/${NPM[a]}/latest`, { signal: signal || AbortSignal.timeout(15000) }); return r.ok ? num((await r.json()).version) : ''; } catch { return ''; } }
  async function one(a) {
    const cmd = programs.has(a); if (!cmd) return say(a, { state: '', version: '' });
    say(a, { state: 'checking', error: '' }); const was = await programs.starts(a), v = was.version || num(was.say);
    if (!was.ok) return say(a, { state: 'error', version: '', at: clock(), error: 'It does not start. Press Repair under Your AIs.' });
    if (PINNED[a]) {
      if (v && v.split('.')[0] !== PINNED[a].split('.')[0]) return say(a, { state: 'error', version: v, pinned: PINNED[a], at: clock(), error: `Version ${v} is not supported yet. Press Repair under Your AIs to add ${PINNED[a]} beside it.` });
      return say(a, { state: 'pinned', version: v, pinned: PINNED[a], at: clock(), error: '' });
    }
    const top = await latest(a);
    if (top && !newer(top, v)) return say(a, { state: 'latest', version: v, latest: top, at: clock(), error: '' });
    // A new first number may work differently, and then Plait has to be ready for it.
    if (top && top.split('.')[0] !== v.split('.')[0]) return say(a, { state: 'held', version: v, latest: top, at: clock() });
    if (!idle(a)) return say(a, { state: 'waiting', version: v, latest: top }); // tried again in a few minutes
    try { return await change(a, cmd, v, top); } finally { freed(a); }
  }
  async function change(a, cmd, v, top) {
    if (IMAGE[a]) { await new Promise(r => setTimeout(r, settle)); if (await alive(IMAGE[a], cmd)) return say(a, { state: 'waiting', version: v, latest: top }); }
    say(a, { state: 'updating', version: v, latest: top }); let error = '';
    try {
      const pack = /[\\/]WinGet[\\/]/i.test(cmd.at(-1)), r = pack ? await programs.run(['winget'], ['upgrade', '--id', WINGET[a], '-e', '--source', 'winget', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], { ms: 10 * 60000 }) : await programs.run(cmd, ['update'], { ms: 10 * 60000 });
      if (r.code && !pack) error = r.out.trim().split('\n').at(-1).slice(0, 200) || 'The update did not work.'; // winget also reports "nothing newer" as a failure
    } catch (e) { error = e.message; }
    let s = await programs.starts(a); if (!s.ok) { await programs.install(a, undefined, { anew: true }).catch(e => { error = e.message; }); s = await programs.starts(a); }
    const n = s.version || num(s.say) || v; say(a, { state: s.ok && (!error || newer(n, v)) ? 'latest' : 'error', version: n, was: n === v ? undefined : v, at: clock(), error: s.ok && newer(n, v) ? '' : error }); if (n !== v || !s.ok) refreshed(a);
  }
  const go = a => { if (!busy.has(a)) busy.set(a, one(a).catch(e => say(a, { state: 'error', error: e.message, at: clock() })).finally(() => busy.delete(a))); return busy.get(a); };
  return {
    now: () => now,
    // An answer waits for an update that has begun, never for one that is only being looked up.
    wait: a => now[a]?.state === 'updating' ? busy.get(a) : undefined,
    async check(only) { for (const a of only ? [only] : Object.keys(now)) await go(a); return now; },
    // Called every minute.
    async tick() { if (!Object.keys(now).every(a => idle(a, true))) { quietSince = clock(); return; } if (!on() || clock() - quietSince < REST) return; for (const a of Object.keys(now)) if (clock() - now[a].at > DAY && !busy.size) await go(a); },
  };
}
module.exports = { createUpkeep, homes };
