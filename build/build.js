// npm run build: makes dist/Plait-Setup-<version>.exe
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), { version } = require('../package.json'), cache = path.join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache');
const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' }, run = (f, a, o) => execFileSync(f, a, { cwd: root, stdio: 'inherit', env, ...o });
const builder = (...a) => run(process.execPath, [path.join(root, 'node_modules/electron-builder/cli.js'), '--win', ...a, '--config', 'build/builder.json']);
// electron-builder downloads NSIS and 7-Zip into its cache. We use those copies, with a script of our own.
const tool = (...p) => p.reduce((d, name) => { const hit = d && fs.existsSync(d) && fs.readdirSync(d).find(f => f.startsWith(name) && fs.statSync(path.join(d, f)).isDirectory()); return hit && path.join(d, hit); }, cache);
const nsis = () => tool('nsis-3', 'nsis-3'), extra = () => tool('nsis-resources-', 'nsis-resources-'), zip = () => tool('7zip@', '7zip-win-x64');
if (!nsis() || !extra() || !zip()) builder('nsis'); else builder('dir');
const seven = fs.readdirSync(zip(), { recursive: true }).find(f => /7za\.exe$/.test(f)), pack = path.join(dist, 'app.7z'), out = path.join(dist, `Plait-Setup-${version}.exe`);
fs.rmSync(pack, { force: true }); run(path.join(zip(), seven), ['a', '-t7z', '-mx=5', '-ms=on', '-bso0', '-bsp0', pack, '.'], { cwd: path.join(dist, 'win-unpacked') });
run(path.join(nsis(), 'Bin', 'makensis.exe'), ['-V2', `-DPLUG=${path.join(extra(), 'plugins', 'x86-unicode')}`, `-DOUT=${out}`, `-DICON=${path.join(__dirname, 'icon.ico')}`, `-DVER=${version}`, `-DSPLASH=${path.join(__dirname, 'splash')}`, `-DPACK=${pack}`, path.join(__dirname, 'stub.nsi')], { env: { ...env, NSISDIR: nsis() } });
fs.rmSync(pack); console.log(out, Math.round(fs.statSync(out).size / 1e6), 'MB');
