// The vendors' own programs: signing in to them and installing one that is missing. The person signs in on the vendor's own page.
const { spawn, execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), ais = require('./ais'), { where } = require('./mcp'), { reach, why } = require('./reach'), { nameCodex, OPENCODE, ownCode } = require('./find');

// First each company's own installer: it needs no administrator, checks its download and makes the program known in a terminal too.
const OFFICIAL = { claude: 'https://claude.ai/install.ps1', chatgpt: 'https://chatgpt.com/codex/install.ps1', gemini: 'https://antigravity.google/cli/install.ps1' };
// Otherwise winget, the installer that comes with Windows. The companies publish there themselves, and it checks each download.
const PACKAGE = { claude: 'Anthropic.ClaudeCode', chatgpt: 'OpenAI.Codex', gemini: 'Google.AntigravityCLI', gh: 'GitHub.cli', node: 'OpenJS.NodeJS.LTS', uv: 'astral-sh.uv', runtime: 'Microsoft.VCRedist.2015+.' + (process.arch === 'arm64' ? 'arm64' : 'x64') };
const CALLED = { claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity CLI', opencode: 'OpenCode' };
const LOGIN = { claude: ['auth', 'login'], gemini: ['login'] };
const clean = s => String(s).replace(/\x1b\[[\d;?]*[a-zA-Z]/g, '');
const last = s => clean(s).split(/[\r\n]+/).map(l => l.trim()).filter(l => /[a-z]{3}/i.test(l)).at(-1)?.slice(0, 200) || '';
const kill = c => { if (!c.pid || c.exitCode !== null) return; process.platform === 'win32' ? execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {}) : c.kill(); };

// see(text): everything it printed so far. Resolves to { code, out }.
function run(cmd, args, { ms = 5 * 60000, see, signal, env, slow = 'It was not finished in five minutes.' } = {}) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('Stopped.'), { no: true }));
    const c = spawn(cmd[0], [...cmd.slice(1), ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], ...(env && { env: { ...process.env, ...env } }) }); let out = '', pure = '', done;
    const end = (f, x) => { if (done) return; done = true; clearTimeout(t); signal?.removeEventListener('abort', off); f(x); };
    const off = () => { kill(c); end(no, Object.assign(new Error('Stopped.'), { no: true })); }, t = setTimeout(() => { kill(c); end(no, new Error(slow)); }, ms);
    signal?.addEventListener('abort', off); c.stdin.on('error', () => {});
    for (const s of [c.stdout, c.stderr]) s.setEncoding('utf8').on('data', d => { out = (out + d).slice(-20000); if (s === c.stdout) pure = (pure + d).slice(-20000); see?.(clean(out)); });
    c.on('error', e => end(no, e)).on('close', code => end(ok, { code, out: clean(out), pure: clean(pure) }));
  });
}

// Node.js runs the browser tools, which need version 20 or newer.
async function nodeOld() { const f = where('node'); if (!f) return false; const r = await run([f], ['--version'], { ms: 15000 }).catch(() => null), v = Number(r?.pure.match(/v(\d+)/)?.[1]); return !!v && v < 20; }
function gh() {
  const on = (process.env.PATH || '').split(path.delimiter).filter(path.isAbsolute).map(d => path.join(d, 'gh.exe')), usual = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe'); // just installed: the path Plait was started with does not know it yet
  const f = [...on, usual].find(f => fs.existsSync(f)); return f ? [f] : null;
}
const has = what => what === 'gh' ? gh() : what === 'node' ? where('npx') && where('node') : what === 'uv' ? where('uvx') : ais.find(ais.PROGRAM[what]);
async function winget(what, signal) {
  let r; try { r = await run(['winget'], ['install', '--id', PACKAGE[what], '-e', '--source', 'winget', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], { ms: 15 * 60000, signal, slow: 'The installation took too long.' }); }
  catch (e) { throw e.code === 'ENOENT' ? new Error('Windows’ own installer, winget, is missing here. Update “App Installer” in the Microsoft Store, then try again.') : e; }
  return last(r.out);
}
// The company's script is saved to a new folder and run from there, so that what runs is exactly what was fetched, and never a web page.
async function official(what, signal) {
  const url = OFFICIAL[what], r = await reach(url, { signal, redirect: 'follow' }).catch(e => { if (signal?.aborted) throw Object.assign(new Error('Stopped.'), { no: true }); throw new Error(why(e, url)); }), t = r.ok ? await r.text() : '';
  if (!r.ok || t.length > 5e5 || /^\s*</.test(t) || !/ErrorActionPreference/.test(t)) throw new Error(`${new URL(url).hostname} did not give its installer${r.ok ? '' : ` (${r.status})`}.`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-get-')), f = path.join(dir, 'install.ps1'), shell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try { fs.writeFileSync(f, '\ufeff' + t); const x = await run([shell], ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f], { ms: 15 * 60000, signal, env: { CODEX_NON_INTERACTIVE: '1', PSModulePath: '' }, slow: 'The installation took too long.' }); return last(x.out); }
  finally { fs.rm(dir, { recursive: true, force: true }, () => {}); }
}
// Claude Code's installer leaves it to the person to make "claude" known in a terminal. The second line lets Windows tell programs about the change.
const inTerminal = dir => run([path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')], ['-NoProfile', '-NonInteractive', '-Command', `$k = 'HKCU:\\Environment'; $d = $env:PLAIT_DIR; $p = [string](Get-Item $k).GetValue('Path', '', 'DoNotExpandEnvironmentNames'); if (($p -split ';' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') }) -notcontains $d) { Set-ItemProperty $k -Name Path -Type ExpandString -Value (@($d, $p) -ne '' -join ';')
[Environment]::SetEnvironmentVariable('PLAIT_DIR', $null, 'User') }`], { ms: 30000, env: { PLAIT_DIR: dir, PSModulePath: '' } }).catch(() => {});
const SUM = { x64: '09a6e693157f0887e504f2cf4357a8cbddc5ead5d0dffb9a269dcc47c48640f5', arm64: '5d49139bd917511ff35a3c06065c9f47918346668f05ea020e778286f302fbb7' };
async function openCode(_, signal) {
  const cpu = process.arch === 'arm64' ? 'arm64' : 'x64', url = `https://github.com/anomalyco/opencode/releases/download/v${OPENCODE}/opencode-windows-${cpu}.zip`, to = path.dirname(ownCode());
  const r = await reach(url, { signal, redirect: 'follow' }).catch(e => { throw new Error(why(e, url)); }); if (!r.ok) throw new Error(`GitHub did not give the download (${r.status}).`);
  const data = Buffer.from(await r.arrayBuffer()); if (crypto.createHash('sha256').update(data).digest('hex') !== SUM[cpu]) throw new Error('The download of OpenCode was damaged, so it was not used. Try again.');
  const part = to + '.part'; fs.rmSync(part, { recursive: true, force: true }); fs.mkdirSync(part, { recursive: true }); fs.writeFileSync(path.join(part, 'o.zip'), data);
  const x = await run([path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')], ['-xf', path.join(part, 'o.zip'), '-C', part, 'opencode.exe'], { ms: 120000, signal }); if (x.code) throw new Error(`OpenCode could not be unpacked. ${last(x.out)}`);
  fs.rmSync(path.join(part, 'o.zip')); fs.rmSync(to, { recursive: true, force: true }); fs.renameSync(part, to);
}
// It is there, but does it start? A new Windows can lack Microsoft's runtime, and then a program ends at once with this number.
const NO_RUNTIME = 0xC0000135;
async function starts(what, signal) { const cmd = has(what); if (!cmd) return { ok: false }; const r = await run(cmd, ['--version'], { ms: 60000, signal, slow: 'It did not start within a minute.' }).catch(e => { if (e.no) throw e; return { code: -1, out: e.message }; }); return { ok: r.code === 0, code: r.code >>> 0, say: last(r.out), version: r.out.match(/\d+\.\d+\.\d+/)?.[0] || '' }; }

// anew: it is there and does not work, so it is put in again. say(stage): what happens now. Each way is only believed when the program really starts.
async function install(what, signal, { anew, say = () => {}, ways } = {}) {
  if (!PACKAGE[what] && what !== 'opencode') throw new Error('Plait cannot install this one.');
  if (!CALLED[what]) { if (has(what)) return; const t = await winget(what, signal); if (!has(what)) throw new Error(`It was not installed. ${t}`.trim()); return; }
  if (!anew && (await starts(what, signal)).ok) return; const tried = []; let bad = '';
  for (const [name, way] of ways || (what === 'opencode' ? [['github.com', openCode]] : [[new URL(OFFICIAL[what]).hostname, official], ['winget', winget]])) {
    say('install'); let t = ''; try { t = await way(what, signal); } catch (e) { if (e.no || signal?.aborted) throw Object.assign(new Error('Stopped.'), { no: true }); t = e.message; }
    if (what === 'chatgpt') nameCodex(); let s = await starts(what, signal);
    if (s.code === NO_RUNTIME) { say('runtime'); await winget('runtime', signal).catch(e => { if (e.no) throw e; }); s = await starts(what, signal); }
    if (s.ok) { if (what === 'claude' && way === official) await inTerminal(path.dirname(has(what)[0])); return; } bad = s.code === NO_RUNTIME ? 'Microsoft’s Visual C++ runtime is missing. Get it from aka.ms/vc14/vc_redist.x64.exe, then try again.' : ''; tried.push(`${name}: ${t || s.say || 'it did not start'}`);
  }
  throw new Error(`${CALLED[what]} could not be installed. ${bad || tried.join(' ')}`.slice(0, 500));
}
// Its sign-in page, printed by the program. Only the company's own pages are ever offered.
const PAGES = { claude: /^https:\/\/([\w-]+\.)*(claude\.ai|claude\.com|anthropic\.com)\//, gemini: /^https:\/\/accounts\.google\.com\// };
// say({ url }): the page to open by hand, when the browser did not open by itself.
async function login(ai, signal, say = () => {}) {
  if (!LOGIN[ai]) throw new Error('Unknown AI'); const cmd = has(ai); if (!cmd) throw new Error('It is not installed yet.'); let told;
  const r = await run(cmd, LOGIN[ai], { ms: 15 * 60000, signal, slow: 'The sign-in was not finished in fifteen minutes.', see: t => { const u = (t.match(/https:\/\/[^\s"'<>]+(?=\s)/g) || []).find(u => PAGES[ai].test(u)); if (u && u !== told) say({ url: told = u }); } }); if (r.code) throw new Error(`The sign-in did not work. ${last(r.out)}`.trim());
}

// Only the key itself. A notice printed beside it would make a header no server can be sent.
const keyIn = s => s.split(/\s+/).findLast(x => /^[\w-]{20,}$/.test(x)) || '';
// GitHub lets no unknown app sign in, but its own program can. It keeps the sign-in, and git on this computer can use it too.
const github = {
  async token(signal) { const g = gh(); if (!g) return ''; const r = await run(g, ['auth', 'token', '-h', 'github.com'], { ms: 20000, signal }); return r.code ? '' : keyIn(r.pure); },
  // say(code): the code the person types on GitHub's page.
  async login(say, signal) {
    const g = gh(); let told; const r = await run(g, ['auth', 'login', '--web', '-h', 'github.com', '-p', 'https', '--skip-ssh-key'], { ms: 15 * 60000, signal, slow: 'The code ran out. Try again.', see: t => { const c = t.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/)?.[0]; if (c && c !== told) say(told = c); } });
    if (r.code) throw new Error(`GitHub did not accept the sign-in. ${last(r.out)}`.trim()); await run(g, ['auth', 'setup-git', '-h', 'github.com'], { ms: 20000 }).catch(() => {});
  },
};
module.exports = { has, install, login, github, run, keyIn, nodeOld, starts };
