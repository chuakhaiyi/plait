// The vendors' own programs: signing in to them and installing one that is missing. The person signs in on the vendor's own page.
const { spawn, execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), ais = require('./ais'), { where } = require('./mcp');

// Published by the companies themselves in winget, the installer that comes with Windows, which checks each download.
const PACKAGE = { claude: 'Anthropic.ClaudeCode', chatgpt: 'OpenAI.Codex', gemini: 'Google.AntigravityCLI', gh: 'GitHub.cli', node: 'OpenJS.NodeJS.LTS', uv: 'astral-sh.uv' };
const LOGIN = { claude: ['auth', 'login'], gemini: ['login'] };
const clean = s => String(s).replace(/\x1b\[[\d;?]*[a-zA-Z]/g, '');
const last = s => clean(s).split(/[\r\n]+/).map(l => l.trim()).filter(l => /[a-z]{3}/i.test(l)).at(-1)?.slice(0, 200) || '';
const kill = c => { if (!c.pid || c.exitCode !== null) return; process.platform === 'win32' ? execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {}) : c.kill(); };

// see(text): everything it printed so far. Resolves to { code, out }.
function run(cmd, args, { ms = 5 * 60000, see, signal, slow = 'It was not finished in five minutes.' } = {}) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('Stopped.'), { no: true }));
    const c = spawn(cmd[0], [...cmd.slice(1), ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); let out = '', pure = '', done;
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
async function install(what, signal) {
  const id = PACKAGE[what]; if (!id) throw new Error('Plait cannot install this one.'); if (has(what)) return;
  let r; try { r = await run(['winget'], ['install', '--id', id, '-e', '--source', 'winget', '--silent', '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity'], { ms: 15 * 60000, signal, slow: 'The installation took too long.' }); }
  catch (e) { throw e.code === 'ENOENT' ? new Error('Windows’ own installer, winget, is missing here. Update “App Installer” in the Microsoft Store, then try again.') : e; }
  if (!has(what)) throw new Error(`It was not installed. ${last(r.out)}`.trim());
}
async function login(ai, signal) {
  if (!LOGIN[ai]) throw new Error('Unknown AI'); const cmd = has(ai); if (!cmd) throw new Error('It is not installed yet.');
  const r = await run(cmd, LOGIN[ai], { signal, slow: 'The sign-in was not finished in five minutes.' }); if (r.code) throw new Error(`The sign-in did not work. ${last(r.out)}`.trim());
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
module.exports = { has, install, login, github, run, keyIn, nodeOld };
