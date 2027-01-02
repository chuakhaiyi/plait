// Updates come from Plait's public GitHub releases. No account is needed and nothing about the person is sent.
const { spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { pipeline } = require('node:stream/promises'), { Readable } = require('node:stream'), { swap } = require('./disk');

const newer = (a, b) => { const [x, y] = [a, b].map(v => String(v).replace(/^v/, '').split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const hash = file => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', d => h.update(d)).on('error', no).on('end', () => ok('sha256:' + h.digest('hex'))); });

// get: fetch, or Electron's own, which follows the computer's proxy settings. tell: reports { state, version, percent, error } to the window.
function createUpdater({ repo, version, dir, tell, get = fetch }) {
  let now = {}, file, digest, busy = false;
  const say = x => { now = x; tell(x); };
  const call = async (url, ms) => { const r = await get(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(String(r.status)); return r; };
  const why = e => /^(403|429)$/.test(e.message) ? 'GitHub is limiting requests from your network. Try again in an hour.' : /^404$/.test(e.message) ? 'No update was found.'
    : /digest/.test(e.message) ? 'The download did not match its fingerprint, so it was not used.' : 'GitHub could not be reached.';
  return {
    get now() { return now; },
    async check(auto) {
      if (busy || now.state === 'ready') return; busy = true; let part;
      try {
        if (!auto) say({ state: 'checking' });
        const r = await (await call(`https://api.github.com/repos/${repo}/releases/latest`, 30000)).json(), v = String(r.tag_name).replace(/^v/, '');
        if (!/^\d+\.\d+\.\d+$/.test(v) || !newer(v, version)) return say(auto ? {} : { state: 'latest' });
        const name = `Plait-Setup-${v}.exe`, a = r.assets.find(x => x.name === name); if (!a || !/^sha256:[0-9a-f]{64}$/.test(a.digest)) throw new Error('404');
        fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(dir)) if (/^Plait-Setup-.*\.exe(\.part)?$/.test(f) && f !== name) fs.rmSync(path.join(dir, f), { force: true });
        const to = path.join(dir, name);
        if (!fs.existsSync(to) || await hash(to) !== a.digest) {
          let got = 0, shown = 0; say({ state: 'loading', version: v, percent: 0 }); part = to + '.part';
          const body = (await call(`https://github.com/${repo}/releases/download/v${v}/${name}`, 1800000)).body;
          await pipeline(Readable.fromWeb(body), async function* (from) {
            for await (const d of from) {
              got += d.length; if (got > a.size) throw new Error('digest');
              const percent = Math.min(99, Math.floor(got / a.size * 100)); if (percent > shown) say({ state: 'loading', version: v, percent: shown = percent });
              yield d;
            }
          }, fs.createWriteStream(part));
          if (await hash(part) !== a.digest) throw new Error('digest'); swap(part, to);
        }
        file = to; digest = a.digest; say({ state: 'ready', version: v });
      } catch (e) { say(auto ? {} : { state: 'error', error: why(e) }); } finally { busy = false; try { if (part) fs.rmSync(part, { force: true }); } catch { /* an antivirus may still hold it; the next download writes over it */ } }
    },
    // Checked again right before it runs, because time has passed since the download.
    install(quiet) {
      if (now.state !== 'ready') return false;
      let is = ''; try { is = 'sha256:' + crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); } catch { /* gone, or held by an antivirus */ }
      if (is !== digest) { say({ state: 'error', error: why(new Error('digest')) }); return false; }
      spawn(file, ['--update', ...(quiet ? ['--quiet'] : [])], { detached: true, stdio: 'ignore', cwd: dir }).on('error', () => {}).unref(); now = {}; return true;
    },
  };
}
module.exports = { createUpdater, newer };
