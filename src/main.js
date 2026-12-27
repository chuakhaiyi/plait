// Setup, update and removal run instead of the app.
const setup = require('./setup'), where = require('./where'), { createUpdater } = require('./update');
const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, Menu, clipboard, safeStorage, Notification } = require('electron');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { createStore } = require('./store'), { createHub } = require('./hub'), { createEngine } = require('./engine'), { createSync } = require('./sync'), { createKeys } = require('./keys'), ais = require('./ais'), custom = require('./custom'), browser = require('./browser'), plugins = require('./plugins'), skills = require('./skills');

if (process.env.PLAIT_DATA) app.setPath('userData', process.env.PLAIT_DATA);
app.setAppUserModelId(app.isPackaged ? 'app.plait.desktop' : 'app.plait.dev'); // Windows lists one shortcut per ID, so a test run must not take the installed app's place in search
if (setup.active) return;
if (!app.requestSingleInstanceLock()) return app.quit();
// Drawing without the graphics card saves about 50 MB. The choice is a file, because it is needed before the settings can be read.
const GPU = path.join(app.getPath('userData'), 'use-gpu'); if (!fs.existsSync(GPU)) app.disableHardwareAcceleration();

let win, engine, updater;
const web = url => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
const tell = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send('event', type, data); };

function createWindow() {
  win = new BrowserWindow({ width: 1280, height: 840, minWidth: 560, minHeight: 480, show: false, title: 'Plait', titleBarStyle: 'hidden',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#10151a' : '#e2e8ec', icon: path.join(__dirname, '../ui/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { web(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); web(url); });
  win.webContents.session.setPermissionRequestHandler((_, p, done) => done(p === 'clipboard-sanitized-write'));
  for (const [name, big] of [['maximize', true], ['unmaximize', false]]) win.on(name, () => win.webContents.send('event', 'big', big));
  win.webContents.on('context-menu', (_, p) => win.webContents.send('event', 'menu', { x: p.x, y: p.y, editable: p.isEditable, selected: !!p.selectionText.trim(), canPaste: p.editFlags.canPaste, word: p.misspelledWord, suggestions: p.dictionarySuggestions.slice(0, 4), link: /^https?:/.test(p.linkURL) ? p.linkURL : '' }));
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '../ui/index.html'));
}

app.on('second-instance', (_, _argv, _cwd, x) => { if (x?.quit) return app.quit(); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { const s = engine?.state().settings; engine?.close(); if (s?.update && setup.installed) updater?.install(true); });

// A restored backup is swapped in before the data is opened. What was there is kept beside it.
function swapIn(dir) {
  const next = path.join(dir, 'restore.db'), now = path.join(dir, 'plait.db'); if (!fs.existsSync(next)) return;
  if (fs.existsSync(now)) { const old = createStore(now); old.close(); fs.renameSync(now, path.join(dir, `before-restore-${Date.now()}.db`)); }
  for (const x of ['-wal', '-shm']) fs.rmSync(now + x, { force: true });
  fs.renameSync(next, now);
}
const oneFile = async o => (await dialog.showOpenDialog(win, { properties: ['openFile'], ...o })).filePaths[0];

app.whenReady().then(() => {
  // Setup may have put the conversations elsewhere. Keys stay here, because Windows ties them to this account.
  const home = app.getPath('userData'), chose = where.read(home), dir = chose.data || home, root = process.env.PLAIT_FILES || chose.files || path.join(app.getPath('documents'), 'Plait');
  if (chose.data && !fs.existsSync(path.parse(dir).root)) return setup.problem('Plait cannot find your conversations', `They are in ${dir}, and that drive is not connected. Connect it, then open Plait again.`, home);
  fs.mkdirSync(dir, { recursive: true });
  try {
    swapIn(dir);
    engine = createEngine({ store: createStore(path.join(dir, 'plait.db')), ais, custom, createHub, createSync, keys: createKeys(path.join(home, 'keys.json'), safeStorage), data: dir, root, web: { page: browser.page, isLocal: browser.isLocal, see: () => browser.see(win) },
      emit: (type, d) => {
        if (type !== 'done') return tell(type, d);
        if (!settings().notify || !win || win.isFocused()) return;
        const n = new Notification({ title: d.ok ? 'Answer ready' : 'Plait needs you', body: d.t, silent: true, icon: path.join(__dirname, '../ui/icon.png') }); n.on('click', () => { win.show(); win.focus(); tell('go', d.id); }); n.show();
      } });
  } catch (e) { return setup.problem('Plait could not open its data', `Your data is in ${dir}. Nothing was changed. The reason given: ${e.message}`, dir); }
  const settings = () => engine.state().settings;
  if (chose.first) { engine.settings({ startup: !!chose.first.startup, update: chose.first.update !== false }); where.write(home, { app: chose.app, data: chose.data, files: chose.files }); } // asked in setup, used once

  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'editMenu' }, ...(app.isPackaged ? [] : [{ role: 'viewMenu' }]), { role: 'windowMenu' }]));
  const look = s => {
    try { s.lean === false ? fs.writeFileSync(GPU, '') : fs.rmSync(GPU, { force: true }); } catch { /* only affects memory use */ }
    nativeTheme.themeSource = ['light', 'dark'].includes(s.theme) ? s.theme : 'system';
    win?.webContents.setZoomFactor(Math.min(2, Math.max(.5, Number(s.zoom) || 1)));
    if (app.isPackaged && app.getLoginItemSettings().openAtLogin !== !!s.startup) app.setLoginItemSettings({ openAtLogin: !!s.startup });
  };

  // Only our own page may call these.
  const on = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (e.senderFrame !== win.webContents.mainFrame) throw new Error('Refused'); return fn(...a); });
  on('win', v => v === 'close' ? win.close() : v === 'min' ? win.minimize() : win.isMaximized() ? win.unmaximize() : win.maximize());
  on('clip', (v, x) => { const c = win.webContents; if (['cut', 'copy', 'paste'].includes(v)) c[v](); else if (v === 'replace') c.replaceMisspelling(String(x)); else if (v === 'learn') c.session.addWordToSpellCheckerDictionary(String(x)); else if (v === 'link') clipboard.writeText(String(x)); });
  updater = createUpdater({ repo: require('../package.json').repo, version: app.getVersion(), dir: path.join(home, 'updates'), gh: ais.find('gh')?.[0], tell: x => tell('update', x) });
  on('state', () => ({ ...engine.state(), update: updater.now }));
  on('checkUpdate', () => updater.check());
  on('installUpdate', () => { if (updater.install()) app.quit(); });
  for (const f of ['open', 'send', 'stop', 'answer', 'edit', 'remove', 'restore', 'preview', 'refresh', 'addProvider', 'dropProvider', 'wipe', 'saveServer', 'dropServer', 'checkServer', 'serverText']) on(f, (...a) => engine[f](...a));
  on('find', q => engine.find(String(q)));
  on('settings', s => { engine.settings(s); look(settings()); engine.startSync(); });
  on('login', async () => { await ais.codexLogin(web); await engine.refresh('chatgpt'); });
  // These change the vendor program itself, so its list is read again afterwards.
  const vendor = ai => { if (!ais.PROGRAM[ai]) throw new Error('Unknown AI'); return ai; }, then = fn => async (ai, ...a) => { await fn(vendor(ai), ...a); await engine.refresh(ai); };
  on('catalog', (ai, q) => plugins.catalog(vendor(ai), String(q || ''))); on('plugin', then(plugins.plugin)); on('pluginOptions', n => plugins.options(n)); on('pluginConfigure', (n, v) => plugins.configure(n, v));
  on('vendorServer', then((ai, verb, x) => verb === 'add' ? plugins.addServer(ai, x) : plugins.server(ai, verb, x)));
  on('skillFrom', async link => { const to = path.join(dir, 'skills'); if (link) return skills.fromGitHub(link, to); const f = (await dialog.showOpenDialog(win, { title: 'Choose the folder that holds SKILL.md', properties: ['openDirectory'] })).filePaths[0]; return f && skills.fromFolder(f, to); });
  on('pickFiles', async () => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })).filePaths);
  on('pickFolder', async () => (await dialog.showOpenDialog(win, { title: 'Choose a folder you trust. AIs can read it, and may run setup files inside it.', properties: ['openDirectory', 'createDirectory'] })).filePaths[0]);
  on('openFolder', id => { const f = engine.folder(id); if (f && fs.statSync(f).isDirectory()) shell.openPath(f); });
  on('showFile', (id, file) => { const f = engine.file(id, file); if (f) shell.showItemInFolder(f); });
  on('dataFolder', () => shell.showItemInFolder(path.join(dir, 'plait.db')));
  const size = () => +(['', '-wal'].reduce((n, x) => { try { return n + fs.statSync(path.join(dir, 'plait.db' + x)).size; } catch { return n; } }, 0) / 1e6).toFixed(1);
  on('facts', () => ({ root: settings().root || root, mb: size(), version: app.getVersion() }));
  on('importChats', async () => { const f = await oneFile({ title: 'Choose your export file', filters: [{ name: 'Export', extensions: ['zip', 'json'] }] }); return f && engine.importChats(require('./import').readExport(f)); });
  on('backup', async () => { const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `Plait backup ${new Date().toLocaleDateString('sv')}.plait`), filters: [{ name: 'Plait backup', extensions: ['plait'] }] }); if (!filePath) return false; fs.rmSync(filePath, { force: true }); await engine.backup(filePath); return true; });
  on('restoreBackup', async () => {
    const f = await oneFile({ title: 'Choose a backup', filters: [{ name: 'Plait backup', extensions: ['plait'] }] }); if (!f) return;
    const next = path.join(dir, 'restore.db'); fs.copyFileSync(f, next);
    try { const s = createStore(next); const ok = s.get('settings') || s.all('head:').length; s.close(); if (!ok) throw new Error(); } catch { for (const x of ['', '-wal', '-shm']) fs.rmSync(next + x, { force: true }); throw new Error('That file is not a Plait backup.'); }
    app.relaunch(); app.quit();
  });
  // For a bug report: no chat text, no names, no paths.
  on('report', () => { const s = engine.state(); return [`Plait ${app.getVersion()}`, `Windows ${os.release()}, Electron ${process.versions.electron}`, `${s.works.length} conversations, ${size()} MB`, ...Object.entries(s.info).map(([a, x]) => `${ais.PROGRAM[a] || 'added AI'}: ${x.state}${x.error ? ' (has an error message)' : ''}, ${x.models.length} models`)].join('\n'); });

  createWindow(); look(settings());
  win.on('focus', () => engine.focus(true)); win.on('blur', () => engine.focus(false));
  win.webContents.on('did-finish-load', () => look(settings()));
  // The vendor programs are heavy: wait for the first screen, and reuse a check from the last ten minutes.
  win.webContents.once('did-finish-load', () => setTimeout(() => { engine.startSync(); engine.refresh(undefined, 6e5); if (settings().update && setup.installed) updater.check(true); }, 1200));
});
