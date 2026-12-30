// npm run release -- <version> <notes.md> [--check]: tests, builds, tests again with the built installer, and only then publishes.
// Nothing leaves this computer before both test runs have passed, and a failed test is never tried again. --check does all of it except the publishing.
const { execFileSync, execSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const SITE = 'chuakhaiyi/plait-site', LIVE = 'https://plait.convistudio.workers.dev', FILES = ['package.json', 'package-lock.json', 'site/common.js'];
const newer = (a, b) => { const [x, y] = [a, b].map(v => v.split('.').map(Number)); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

/* io: { root, sh(command) shows its output and throws when it fails, out(program, args) gives its output, hash(file), get(url), say(text) }. The test puts its own in. */
async function release({ version, notes, check = false, trailer = '' }, io) {
  const at = f => path.join(io.root, f), git = (...a) => io.out('git', a), stop = t => { throw new Error(t); };
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) stop('Give a version, such as 1.23.0.'); const now = JSON.parse(fs.readFileSync(at('package.json'), 'utf8')).version;
  if (!newer(version, now)) stop(`${version} is not newer than ${now}.`); if (!notes || !fs.existsSync(notes) || !fs.readFileSync(notes, 'utf8').trim()) stop('Give a file with the release notes.');
  // Everything that goes into the installer must be in the commit, or nobody could build the same one again.
  if (git('branch', '--show-current') !== 'main') stop('Releases are made from main.'); if (git('status', '--porcelain', '--untracked-files=no')) stop('Commit your changes first.');
  const loose = git('ls-files', '--others', '--exclude-standard', 'src', 'ui', 'skills', 'native', 'build', 'test', 'site'); if (loose) stop(`These files are in no commit yet:\n${loose}`);
  git('fetch', '-q', 'origin', 'main'); if (git('rev-list', '--count', 'HEAD..origin/main') !== '0') stop('GitHub has newer commits. Pull them first.');
  if (JSON.parse(io.out('gh', ['release', 'list', '-R', SITE, '--limit', '100', '--json', 'tagName'])).some(r => r.tagName === `v${version}`)) stop(`${version} is published already.`);

  const step = (t, f) => { io.say(`\n== ${t}`); return f(); }, was = FILES.map(f => fs.readFileSync(at(f))), exe = `dist/Plait-Setup-${version}.exe`, back = () => FILES.forEach((f, i) => fs.writeFileSync(at(f), was[i])); let hash;
  try {
    step('Tests', () => io.sh('npm test'));
    step('Build', () => { io.sh(`npm version ${version} --no-git-tag-version`); io.sh('npm run build'); hash = io.hash(at(exe)); });
    const js = fs.readFileSync(at('site/common.js'), 'utf8'), next = js.replace(/VERSION = '[^']*', HASH = '[^']*'/, `VERSION = '${version}', HASH = '${hash}'`); if (next === js) stop('site/common.js has no version to change.'); fs.writeFileSync(at('site/common.js'), next);
    step('Tests with the built installer', () => io.sh('npm test'));
    // What was tested is what goes out.
    if (io.hash(at(exe)) !== hash) stop('The installer changed while it was tested.'); const other = git('status', '--porcelain', '--untracked-files=no').split('\n').map(l => l.trim().split(/\s+/).at(-1)).filter(f => f && !FILES.includes(f)); if (other.length) stop(`Files changed during the release: ${other.join(', ')}`);
  } catch (e) { back(); io.say('\nNothing was published. The version is back to what it was.'); throw e; }
  if (check) { back(); io.say(`\nEverything passed. Nothing was published, because of --check.`); return { hash, published: false }; }

  const done = []; try {
    await step('Commit and push', () => { git('add', ...FILES); git('commit', '-q', '-m', `Plait ${version}`, ...(trailer ? ['-m', trailer] : [])); done.push('the commit is made here'); git('push', '-q', 'origin', 'main'); done.push('the code is on GitHub'); });
    await step('Release', () => { io.sh(`gh release create v${version} "${at(exe)}" -R ${SITE} --title "Plait ${version}" --notes-file "${path.resolve(notes)}"`); done.push('the installer is released'); const a = JSON.parse(io.out('gh', ['release', 'view', `v${version}`, '-R', SITE, '--json', 'assets'])).assets[0]; if (a?.digest !== `sha256:${hash}`) stop('The released installer is not the one that was tested.'); });
    await step('Website', async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-site-')); try {
        git('clone', '-q', '--depth', '1', `https://github.com/${SITE}`, dir); fs.cpSync(at('site'), dir, { recursive: true }); for (const k of ['user.name', 'user.email']) git('-C', dir, 'config', k, git('config', k));
        git('-C', dir, 'add', '-A'); git('-C', dir, 'commit', '-q', '-m', `Plait ${version}`, ...(trailer ? ['-m', trailer] : [])); git('-C', dir, 'push', '-q');
      } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
      io.sh('npx wrangler deploy'); done.push('the website is deployed'); let live = ''; for (let i = 0; i < 10; i++) { live = await io.get(`${LIVE}/common.js?${version}-${i}`).catch(() => ''); if (live.includes(hash)) return; await io.nap(3000); } stop('The website still shows the old version. Look again in a minute.');
    });
  } catch (e) { io.say(`\nIt stopped on the way. Done so far: ${done.join(', ') || 'nothing'}. The steps are in docs/RELEASING.md.`); throw e; }
  io.say(`\nPlait ${version} is out: https://github.com/${SITE}/releases/tag/v${version}`); return { hash, published: true };
}
module.exports = { release, newer };
if (require.main === module) {
  const root = path.join(__dirname, '..'), a = process.argv.slice(2), [version, notes] = a.filter(x => !x.startsWith('--')), opt = { cwd: root, windowsHide: true };
  release({ version, notes, check: a.includes('--check'), trailer: process.env.RELEASE_TRAILER || '' }, { root, say: t => console.log(t), sh: c => execSync(c, { ...opt, stdio: 'inherit' }), out: (p, args) => execFileSync(p, args, { ...opt, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(), hash: f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), get: async u => (await fetch(u, { cache: 'no-store' })).text(), nap: ms => new Promise(r => setTimeout(r, ms)) })
    .catch(e => { console.error(`\nStopped: ${e.message}`); process.exitCode = 1; });
}
