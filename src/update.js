// Updates come from this project's own GitHub releases, through the GitHub program you are signed in to. Plait holds no token.
const { execFile, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).replace(/^v/, '').split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const hash = file => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', d => h.update(d)).on('error', no).on('end', () => ok('sha256:' + h.digest('hex'))); });

// gh: its full path, or null. tell: reports { state, version, percent, error } to the window.
function createUpdater({ repo, version, dir, gh, tell, run = execFile }) {
  let now = {}, file, digest, busy = false;
  const say = x => { now = x; tell(x); };
  const call = (args, timeout) => new Promise((ok, no) => run(gh, args, { windowsHide: true, timeout, maxBuffer: 2e7 }, (e, out, err) => e ? no(new Error(String(err || e.message))) : ok(out)));
  const why = e => !gh ? 'Updates come from a private GitHub repository. Install GitHub CLI and sign in to it to get them.'
    : /auth|login|401/i.test(e.message) ? 'Sign in to GitHub CLI to get updates.' : /404|not found/i.test(e.message) ? 'No update was found. The GitHub account on this computer may not have access.' : /digest/.test(e.message) ? 'The download did not match its fingerprint, so it was not used.' : 'GitHub could not be reached.';
  return {
    get now() { return now; },
    async check(auto) {
      if (busy || now.state === 'ready') return; busy = true; let tick;
      try {
        if (!gh) throw new Error('gh');
        if (!auto) say({ state: 'checking' });
        const r = JSON.parse(await call(['api', `repos/${repo}/releases/latest`], 30000)), v = String(r.tag_name).replace(/^v/, '');
        if (!/^\d+\.\d+\.\d+$/.test(v) || !newer(v, version)) return say(auto ? {} : { state: 'latest' });
        const name = `Plait-Setup-${v}.exe`, a = r.assets.find(x => x.name === name); if (!a || !/^sha256:[0-9a-f]{64}$/.test(a.digest)) throw new Error('404');
        fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) if (/^Plait-Setup-.*\.exe$/.test(f) && f !== name) fs.rmSync(path.join(dir, f), { force: true });
        const to = path.join(dir, name);
        if (!fs.existsSync(to) || await hash(to) !== a.digest) {
          say({ state: 'loading', version: v, percent: 0 });
          tick = setInterval(() => { try { say({ state: 'loading', version: v, percent: Math.min(99, Math.floor(fs.statSync(to).size / a.size * 100)) }); } catch { /* not started yet */ } }, 700);
          await call(['release', 'download', r.tag_name, '--repo', repo, '--pattern', name, '--dir', dir, '--clobber'], 1800000); clearInterval(tick);
          if (await hash(to) !== a.digest) { fs.rmSync(to, { force: true }); throw new Error('digest'); }
        }
        file = to; digest = a.digest; say({ state: 'ready', version: v });
      } catch (e) { say(auto ? {} : { state: 'error', error: why(e) }); } finally { clearInterval(tick); busy = false; }
    },
    // Checked again right before it runs, because time has passed since the download.
    install(quiet) {
      if (now.state !== 'ready') return false;
      if ('sha256:' + crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== digest) { say({ state: 'error', error: why(new Error('digest')) }); return false; }
      spawn(file, ['--update', ...(quiet ? ['--quiet'] : [])], { detached: true, stdio: 'ignore', cwd: dir }).unref(); now = {}; return true;
    },
  };
}
module.exports = { createUpdater, newer };
