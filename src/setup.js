// Plait's own installer, updater, uninstaller and problem window. main.js loads this before anything else.
// PLAIT_SETUP_TARGET and PLAIT_SETUP_DRY are for tests: another folder, and a log file in place of the registry and shortcuts.
const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron'), where = require('./where'), { t: tr } = require('../ui/i18n');
const path = require('node:path'), os = require('node:os'), { execFile, spawn } = require('node:child_process');
const fs = require('original-fs'); // Electron's own fs treats app.asar as a folder and would unpack it while copying

const has = f => process.argv.includes(f), mode = ['--setup', '--update', '--uninstall'].find(has), quiet = has('--quiet'), dry = process.env.PLAIT_SETUP_DRY;
// PLAIT_DATA stands for the usual data folder in tests, as in main.js.
const home = process.env.PLAIT_DATA || app.getPath('userData'), was = where.read(home), usual = process.env.PLAIT_SETUP_TARGET || path.join(process.env.LOCALAPPDATA || os.homedir(), 'Programs', 'Plait');
let target = was.app || usual, exe = path.join(target, 'Plait.exe');
const from = path.dirname(process.execPath), KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Plait';
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const log = (...a) => { if (dry) fs.appendFileSync(dry, `${Date.now()} ${a.join(' ')}\n`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const system = f => path.join(process.env.SystemRoot, 'System32', f);

function open(hash, handlers) {
  const win = new BrowserWindow({ width: 560, height: ['setup', 'update'].includes(hash) ? 608 : 420, frame: false, resizable: false, maximizable: false, show: false, title: 'Plait', backgroundColor: '#181c21', icon: path.join(__dirname, '../ui/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'setup-preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  ipcMain.handle('setup', (e, name, x) => { if (e.senderFrame === win.webContents.mainFrame && Object.hasOwn(handlers, name)) return handlers[name](x || {}); });
  win.once('ready-to-show', () => { win.show(); log('window visible'); });
  win.loadFile(path.join(__dirname, '../ui/setup.html'), { hash });
  return { win, say: d => { if (!win.isDestroyed()) win.webContents.send('setup', d); } };
}

const savedLang = () => { try { const v = fs.readFileSync(path.join(home, 'lang'), 'utf8').trim(); if (['en', 'ms', 'zh'].includes(v)) return v; } catch {} const l = String(app.getLocale?.() || '').toLowerCase(); return l.startsWith('ms') ? 'ms' : l.startsWith('zh') ? 'zh' : 'en'; };

// Something stopped Plait from starting.
function problem(title, text, dir, back) {
  app.whenReady().then(() => { const lang = savedLang(); open('problem', { state: () => ({ lang, title, text, back: !!back }), back: () => back?.(), folder: () => shell.openPath(dir), close: () => app.exit(1) }); });
}

async function reg(...a) { if (dry) return log('DRY reg', JSON.stringify(a)); await new Promise((ok, no) => execFile(system('reg.exe'), a, { windowsHide: true }, e => e ? no(new Error('Windows did not accept the installation entry.')) : ok())); }
const LINK = { desktop: () => path.join(app.getPath('desktop'), 'Plait.lnk'), start: () => path.join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs/Plait.lnk') };
// The same lock as the app: a running Plait is told to close, and none can start while we work.
async function alone() {
  for (let i = 0; i < 60; i++) { if (app.requestSingleInstanceLock({ quit: true })) return; await sleep(250); }
  throw new Error('Plait is still running. Close it and try again.');
}
async function retry(fn) { for (let i = 0; ; i++) try { return fn(); } catch (e) { if (i >= 40) throw e; await sleep(250); } }
const clear = d => fs.rmSync(d, { recursive: true, force: true });

async function copy(to, step) {
  const files = fs.readdirSync(from, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.join(f.parentPath, f.name)), size = f => fs.statSync(f).size;
  const all = files.reduce((n, f) => n + size(f), 0); let done = 0;
  for (const f of files) { const d = path.join(to, path.relative(from, f)); fs.mkdirSync(path.dirname(d), { recursive: true }); await fs.promises.copyFile(f, d); done += size(f); step(Math.round(done / all * 95)); }
}
const taken = d => { if (fs.existsSync(d) && fs.readdirSync(d).length && !fs.existsSync(path.join(d, 'resources', 'app.asar'))) throw new Error(`${d} already holds something else. Choose another folder for the program.`); };
// Where things go. Every folder is checked before anything is copied, so a wrong choice costs nothing.
function choose(o) {
  if (mode !== '--setup') return null;
  const pick = p => { if (typeof p !== 'string' || !path.isAbsolute(p) || p.startsWith('\\\\')) throw new Error('Choose a folder on this computer.'); return path.resolve(p); };
  const x = { app: pick(o.app || target), data: pick(o.data || was.data || home), files: pick(o.files || was.files || path.join(app.getPath('documents'), 'Plait')) };
  if (where.holds(x.app, x.data) || where.holds(x.app, x.files)) throw new Error('Keep your conversations and files outside the program folder, because updates replace it.');
  if (was.app && !same(x.app, was.app) && fs.existsSync(path.join(was.app, 'Plait.exe'))) throw new Error(`Plait is already in ${was.app}. Remove it there first, then install it here. Your conversations stay.`);
  taken(x.app);
  for (const k in x) try { fs.mkdirSync(path.dirname(x[k]), { recursive: true }); fs.accessSync(path.dirname(x[k]), fs.constants.W_OK); const t = fs.mkdtempSync(path.join(path.dirname(x[k]), '.plait-')); fs.rmdirSync(t); } catch { throw new Error(`Plait cannot write to ${path.dirname(x[k])}. Choose another folder.`); }
  target = x.app; exe = path.join(target, 'Plait.exe'); return x;
}
// Your conversations come along when you choose another folder. The old copy stays until you delete it.
function bring(x) {
  const old = was.data || home; if (same(old, x.data) || !fs.existsSync(path.join(old, 'plait.db'))) return;
  if (fs.existsSync(path.join(x.data, 'plait.db'))) return; // that folder already holds conversations: those are used
  // The conversations get their name last, so a copy that was cut off is never mistaken for a whole one.
  fs.mkdirSync(x.data, { recursive: true }); for (const f of where.DATA.filter(f => f !== 'plait.db')) if (fs.existsSync(path.join(old, f))) fs.cpSync(path.join(old, f), path.join(x.data, f), { recursive: true });
  const part = path.join(x.data, 'plait.db.part'); fs.copyFileSync(path.join(old, 'plait.db'), part); fs.renameSync(part, path.join(x.data, 'plait.db'));
}
async function install(o, step) {
  const { desktop } = o, chosen = choose(o);
  if (same(from, target)) throw new Error('This copy of Plait is already installed.');
  taken(target);
  const next = target + '.plait-new', old = target + '.plait-old'; clear(next); clear(old);
  for (const x of ['.new', '.old']) if (fs.existsSync(path.join(target + x, 'resources', 'app.asar'))) clear(target + x); // names used until 1.1.1
  try { await copy(next, step); await alone(); } catch (e) { clear(next); throw e; }
  const had = fs.existsSync(target); if (had) await retry(() => fs.renameSync(target, old)); // fails while a file in it is in use
  try { await retry(() => fs.renameSync(next, target)); } catch (e) { if (had) fs.renameSync(old, target); throw e; }
  log('swapped');
  if (chosen) { bring(chosen); where.write(home, { ...chosen, first: { startup: !!o.startup, update: o.update !== false } }); }
  for (const [name, type, v] of [['DisplayName', 'REG_SZ', 'Plait'], ['DisplayVersion', 'REG_SZ', app.getVersion()], ['Publisher', 'REG_SZ', 'Plait'], ['DisplayIcon', 'REG_SZ', exe], ['InstallLocation', 'REG_SZ', target],
    ['UninstallString', 'REG_SZ', `"${exe}" --uninstall`], ['EstimatedSize', 'REG_DWORD', '320000'], ['NoModify', 'REG_DWORD', '1'], ['NoRepair', 'REG_DWORD', '1']]) await reg('add', KEY, '/v', name, '/t', type, '/d', v, '/f');
  // An update leaves shortcuts alone, because you may have removed one on purpose.
  if (mode === '--setup') for (const k of desktop === false ? ['start'] : ['start', 'desktop']) dry ? log('DRY link', LINK[k]()) : shell.writeShortcutLink(LINK[k](), 'create', { target: exe, cwd: target, description: 'Plait', appUserModelId: 'app.plait.desktop' });
  app.releaseSingleInstanceLock(); step(100);
  try { clear(old); } catch { /* the next update removes it */ }
}
const launch = () => { log('started app'); spawn(exe, [], { detached: true, stdio: 'ignore', cwd: target }).on('error', e => log('not started', e.message)).unref(); };

async function uninstall({ data }) {
  // Only ever removes the folder Plait installs to, so running this from another copy cannot delete that copy's folder.
  if (!same(from, target)) throw new Error('This copy of Plait was not installed, so there is nothing to remove.');
  await alone(); const mine = home;
  // A data folder of your own choice may hold other things by now, so only our files leave it.
  if (data && was.data && !same(was.data, home)) for (const f of [...where.DATA, ...fs.readdirSync(was.data).filter(f => where.LEFT.test(f))]) clear(path.join(was.data, f));
  for (const k in LINK) dry ? log('DRY unlink', LINK[k]()) : fs.rmSync(LINK[k](), { force: true });
  if (!dry) app.setLoginItemSettings({ openAtLogin: false, path: exe });
  await reg('delete', KEY, '/f');
  // A program cannot delete its own folder, so cmd does it once we are gone. The paths travel as variables, never as command text.
  const env = { ...process.env, PLAIT_DEL: target, PLAIT_DEL2: data ? mine : target };
  spawn(system('cmd.exe'), ['/d', '/v:off', '/c', 'for /l %i in (1,1,30) do @if exist "%PLAIT_DEL%" (rmdir /s /q "%PLAIT_DEL%" 2>nul & ping -n 2 127.0.0.1 >nul)', '&', 'if exist "%PLAIT_DEL2%" rmdir /s /q "%PLAIT_DEL2%"'],
    { env, detached: true, stdio: 'ignore', windowsHide: true, cwd: process.env.SystemRoot, windowsVerbatimArguments: true }).unref();
  log('uninstall handed over', data ? 'with data' : 'data kept');
  if (!data) where.write(home, { data: was.data, files: was.files }); // so that a new installation finds them again
}

function start() {
  app.setPath('sessionData', fs.mkdtempSync(path.join(os.tmpdir(), 'plait-setup-'))); app.disableHardwareAcceleration();
  app.on('window-all-closed', () => app.exit(0));
  app.whenReady().then(async () => {
    if (quiet) { try { await install({}, () => {}); app.exit(0); } catch (e) { log('FAILED', e.message); app.exit(1); } return; }
    let busy = false, ui; const kind = mode.slice(2);
    const go = async o => {
      if (busy) return; busy = true; ui.say({ busy: true });
      try { await (kind === 'uninstall' ? uninstall(o) : install(o, n => ui.say({ percent: n }))); ui.say({ done: true }); if (kind === 'update') { launch(); await sleep(700); app.exit(0); } }
      catch (e) { log('FAILED', e.message); ui.say({ error: e.message }); } busy = false;
    };
    const lang = savedLang();
    ui = open(kind, { state: () => ({ lang, version: app.getVersion(), target, data: was.data || home, files: was.files || path.join(app.getPath('documents'), 'Plait'), again: fs.existsSync(exe) }),
      // Whatever is picked, folders come back that work together.
      pick: async ({ kind: k, dirs }) => {
        const f = (await dialog.showOpenDialog(ui.win, { title: tr(({ one: 'Where to keep Plait', app: 'Where to install Plait', data: 'Where to keep your conversations', files: 'Where your AIs save files' })[k], null, lang), defaultPath: k === 'one' ? path.parse(home).root : dirs[k], properties: ['openDirectory', 'createDirectory'] })).filePaths[0]; if (!f) return null;
        return k === 'one' ? { one: where.ours(f), dirs: where.split(where.ours(f)) } : { dirs: where.apart({ ...dirs, [k]: where.ours(f) }, fs.existsSync(exe)) };
      }, check: o => { try { const t = target; choose(o); target = t; exe = path.join(t, 'Plait.exe'); return ''; } catch (e) { return e.message; } }, go, launch: () => { launch(); app.exit(0); }, close: () => { if (!busy) app.exit(0); }, ready: () => { if (kind === 'update') go({}); } });
  });
}
if (mode) start();
module.exports = { active: !!mode, installed: same(from, target), problem };
