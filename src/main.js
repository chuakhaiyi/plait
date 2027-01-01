// Setup, update and removal run instead of the app.
const setup = require('./setup'), where = require('./where'), { createUpdater } = require('./update'), { createUpkeep } = require('./upkeep');
const { step: timed, watchStalls } = require('./stall');
const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, Menu, clipboard, safeStorage, Notification, net, protocol, nativeImage, ClipboardItem } = require('electron');
const path = require('node:path'), fs = require('node:fs'), os = require('node:os');
const { createStore } = require('./store'), shots = require('./shots'), { createHub } = require('./hub'), { createEngine, DEFAULTS } = require('./engine'), { createSync } = require('./sync'), { createKeys } = require('./keys'), ais = require('./ais'), custom = require('./custom'), browser = require('./browser'), programs = require('./programs'), plugins = require('./plugins'), restore = require('./restore'), skills = require('./skills'), { createPastes } = require('./pastes'), viewer = require('./viewer'), { createVault } = require('./vault'), { setTray } = require('./tray'), { createHandsOverlay } = require('./hands-overlay'), { t: tr, setLang } = require('../ui/i18n');

if (process.env.PLAIT_DATA) app.setPath('userData', process.env.PLAIT_DATA);
app.setAppUserModelId(app.isPackaged ? 'app.plait.desktop' : 'app.plait.dev'); // Windows lists one shortcut per ID, so a test run must not take the installed app's place in search
if (setup.active) return;
if (!app.requestSingleInstanceLock()) return app.quit();
viewer.scheme();
// Drawing without the graphics card saves about 50 MB. The choice is a file, because it is needed before the settings can be read.
const GPU = path.join(app.getPath('userData'), 'use-gpu'); if (!fs.existsSync(GPU)) app.disableHardwareAcceleration();
const LANG_FILE = path.join(app.getPath('userData'), 'lang');

let win, engine, updater, overlay, quitting = false; const HIDDEN = '--hidden'; // Windows starts Plait with this, so that it waits by the clock
// Electron points the Start menu shortcut at whichever copy shows a notification, so a test run stays silent.
const notify = (o, click) => { if (process.env.PLAIT_DATA) return; const n = new Notification({ silent: true, icon: path.join(__dirname, '../ui/icon.png'), ...o }); n.on('click', click); n.show(); };
const show = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
const web = url => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url).catch(() => {}); };
const tell = (type, data) => { if (win && !win.isDestroyed()) win.webContents.send('event', type, data); };

function createWindow() {
  win = new BrowserWindow({ width: 1280, height: 840, minWidth: 560, minHeight: 480, show: false, title: 'Plait', titleBarStyle: 'hidden',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#10151a' : '#e2e8ec', icon: path.join(__dirname, '../ui/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, webviewTag: true } });
  viewer.guard(win.webContents, { web, tell });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) tell('view', { web: url }); else web(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); if (/^https?:\/\//i.test(url)) tell('view', { web: url }); else web(url); });
  win.webContents.session.setPermissionRequestHandler((_, p, done) => done(p === 'clipboard-sanitized-write'));
  for (const [name, big] of [['maximize', true], ['unmaximize', false]]) win.on(name, () => win.webContents.send('event', 'big', big));
  win.on('focus', () => win.flashFrame(false));
  win.webContents.on('context-menu', (_, p) => win.webContents.send('event', 'menu', { x: p.x, y: p.y, editable: p.isEditable, selected: !!p.selectionText.trim(), canPaste: p.editFlags.canPaste, word: p.misspelledWord, suggestions: p.dictionarySuggestions.slice(0, 4), link: /^https?:/.test(p.linkURL) ? p.linkURL : '' }));
  win.once('ready-to-show', () => { if (!(process.argv.includes(HIDDEN) && engine.state().settings.tray)) win.show(); });
  win.on('close', e => {
    const s = engine.state().settings; if (quitting || !s.tray) return; e.preventDefault(); win.hide();
    if (!s.trayed) { engine.settings({ trayed: true }); tell('settings', engine.state().settings); notify({ title: tr('Plait is still running', null, s.lang), body: tr('Answers and automations carry on. Find Plait by the clock to open or quit it.', null, s.lang) }, show); }
  });
  win.loadFile(path.join(__dirname, '../ui/index.html'));
}

app.on('second-instance', (_, _argv, _cwd, x) => { if (x?.quit) return app.quit(); show(); });
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { const s = engine?.state().settings; overlay?.close(); engine?.close(); if (s?.update && setup.installed) updater?.install(true); });

const oneFile = async o => (await dialog.showOpenDialog(win, { properties: ['openFile'], ...o })).filePaths[0];

app.whenReady().then(() => {
  // Setup may have put the conversations elsewhere. Keys stay here, because Windows ties them to this account.
  const home = app.getPath('userData'), chose = where.read(home), dir = chose.data || home, root = process.env.PLAIT_FILES || chose.files || path.join(app.getPath('documents'), 'Plait');
  if (chose.data && !fs.existsSync(path.parse(dir).root)) return setup.problem('Plait cannot find your conversations', `They are in ${dir}, and that drive is not connected. Connect it, then open Plait again.`, home);
  let store; try {
    fs.mkdirSync(dir, { recursive: true }); restore.swapIn(dir); store = createStore(path.join(dir, 'plait.db'));
    engine = createEngine({ store, ais, custom, createHub, createSync, createVault, keys: createKeys(path.join(home, 'keys.json'), safeStorage), data: dir, root, programs, web: { open: web, page: browser.page, search: browser.search, fetch: browser.fetchFile, pdfText: browser.extractPdfBuffer, netFetch: (u, o) => net.fetch(u, o), isLocal: browser.isLocal, see: () => browser.see(win), pdf: viewer.toPdf },
      emit: (type, d) => {
        if (type === 'hands') { d?.on ? overlay?.show(d) : overlay?.hide(d?.delay || 0); return; }
        tell(type, d);
        if (type !== 'done') return;
        const s = settings(); if (!s.notify || (d.kind === 'reply' && !s.notifyDone) || !win || win.isFocused()) return;
        const title = tr(d.kind === 'ask' ? 'Permission needed' : d.kind === 'question' ? 'Question from AI' : d.kind === 'limit' ? 'Limit reached' : d.kind === 'error' ? 'Needs attention' : d.ok ? 'Chat done' : 'Plait needs you', null, s.lang);
        const body = d.detail ? `${d.t} — ${d.detail}` : d.t;
        win.flashFrame(true);
        if (s.notifyWin) notify({ title, body, silent: !s.notifySound }, () => { show(); tell('go', d.id); });
      } });
  } catch (e) { try { store?.close(); } catch { /* already closed */ } return setup.problem('Plait could not open its data', `Your data is in ${dir}. Nothing was changed. The reason given: ${e.message}`, dir, restore.earlier(dir) && (() => { restore.goBack(dir); app.relaunch(); app.exit(0); })); }
  const settings = () => engine.state().settings;
  overlay = createHandsOverlay({ getSettings: settings, onStop: id => engine.stop(id) });
  if (chose.first) { engine.settings({ startup: !!chose.first.startup, update: chose.first.update !== false }); where.write(home, { app: chose.app, data: chose.data, files: chose.files }); } // asked in setup, used once

  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'editMenu' }, ...(app.isPackaged ? [] : [{ role: 'viewMenu' }]), { role: 'windowMenu' }]));
  const byClock = {
    show, act: (name, x) => { if (name === 'quit') return app.quit(); if (name === 'update') { if (updater.install()) app.quit(); return; } show(); if (name === 'work' && x) tell('go', String(x)); },
    state() {
      const s = engine.state(), L = s.works.filter(w => s.busy.includes(w.id)), { tint, tintc, accent, depth, hues, marks, custom, lang } = s.settings;
      return { lang: lang || 'en', dark: nativeTheme.shouldUseDarkColors, look: { tint, tintc, accent, depth, hues, marks, custom: custom.map(({ id, name, hue }) => ({ id, name, hue })) }, now: L.slice(0, 4).map(w => ({ id: w.id, t: w.t, ai: w.segs.at(-1)?.ai || 'who', ask: s.asks.some(a => a.work === w.id) })), more: Math.max(0, L.length - 4),
        next: s.autos.filter(a => a.on && a.next > Date.now()).sort((a, b) => a.next - b.next).map(a => ({ name: a.name, next: a.next }))[0], update: updater?.now.state === 'ready' ? updater.now.version : '' };
    },
  };
  const look = s => {
    const lang = s.lang || 'en'; setLang(lang);
    try { fs.writeFileSync(LANG_FILE, lang); } catch { /* only used by setup/problem window */ }
    try { s.lean === false ? fs.writeFileSync(GPU, '') : fs.rmSync(GPU, { force: true }); } catch { /* only affects memory use */ }
    nativeTheme.themeSource = ['light', 'dark'].includes(s.theme) ? s.theme : 'system';
    win?.webContents.setZoomFactor(Math.min(2, Math.max(.5, Number(s.zoom) || 1)));
    const args = [HIDDEN]; if (app.isPackaged && app.getLoginItemSettings({ args }).openAtLogin !== !!s.startup) app.setLoginItemSettings({ openAtLogin: !!s.startup, args });
    setTray(s.tray, byClock);
  };

  // Only our own page may call these.
  watchStalls({ store });
  const vendor = ai => { if (!Object.hasOwn(ais.PROGRAM, ai)) throw new Error('Unknown AI'); return ai; };
  const on = (name, fn) => ipcMain.handle(name, (e, ...a) => { if (e.senderFrame !== win.webContents.mainFrame) throw new Error('Refused'); return timed(name, () => fn(...a)); });
  on('win', v => v === 'close' ? win.close() : v === 'min' ? win.minimize() : win.isMaximized() ? win.unmaximize() : win.maximize());
  on('clip', (v, x) => { const c = win.webContents; if (['cut', 'copy', 'paste'].includes(v)) c[v](); else if (v === 'replace') c.replaceMisspelling(String(x)); else if (v === 'learn') c.session.addWordToSpellCheckerDictionary(String(x)); else if (v === 'link') clipboard.writeText(String(x)); });
  const upkeep = createUpkeep({ programs, get: (u, o) => net.fetch(u, o), on: () => settings().update && settings().programs !== false && !process.env.PLAIT_DATA, idle: engine.idle, freed: engine.freed, saved: engine.kept(), keep: engine.keepPrograms, tell: x => tell('programs', x), refreshed: ai => { const ids = settings().custom.filter(c => !c.gone && c.kind === ai).map(c => c.id); if (ids.length) ids.forEach(id => engine.refresh(id)); else engine.refresh(ai); } });
  programs.updating = ai => upkeep.wait(ai); setInterval(() => upkeep.tick().catch(() => {}), 60000); on('checkPrograms', ai => upkeep.check(ai && vendor(ai)));
  updater = createUpdater({ repo: require('../package.json').repo, version: app.getVersion(), dir: path.join(home, 'updates'), get: (url, o) => net.fetch(url, o), tell: x => tell('update', x) });
  on('state', () => ({ ...engine.state(), update: updater.now, programs: upkeep.now() }));
  on('checkUpdate', () => updater.check());
  on('installUpdate', () => { if (updater.install()) app.quit(); });
  for (const f of ['open', 'send', 'takeBack', 'tell', 'toMain', 'endThread', 'putAway', 'doingNow', 'usageOf', 'routes', 'stop', 'stopProc', 'answer', 'edit', 'remove', 'restore', 'purge', 'preview', 'context', 'compact', 'refresh', 'look', 'addProvider', 'dropProvider', 'saveSearch', 'dropSearch', 'saveServer', 'dropServer', 'checkServer', 'checkToolUpdates', 'updateTool', 'serverText', 'spots', 'whole', 'changed', 'undo', 'shelve', 'saveAuto', 'dropAuto', 'runAuto', 'forget', 'pageEdit', 'pageDiff', 'memory', 'dropNote', 'addNote', 'board', 'front', 'connectApp', 'dropApp', 'cancelApp', 'addApp', 'setHands']) on(f, (...a) => engine[f](...a));
  on('find', q => engine.find(String(q)));
  on('settings', s => { engine.settings(s); look(settings()); engine.startSync(); });
  // Signing in to an AI, or installing its program. One at a time for each, and it can be stopped.
  const doing = new Map(), once = (key, fn) => { if (doing.has(key)) return doing.get(key).done; const stop = new AbortController(), done = fn(stop.signal).finally(() => doing.delete(key)); doing.set(key, { stop, done }); return done; };
  const step = (ai, x) => tell('joining', { ai, ...x }), state = async ai => { await engine.refresh(ai); return engine.state().info[ai].state; };
  on('login', (ai, how) => once(vendor(ai), async signal => { if (ai === 'chatgpt') await ais.codexLogin(web, { byCode: how === 'code', signal, say: x => step(ai, x) }); else await programs.login(ai, signal, x => step(ai, x)); return state(ai); }));
  // An AI the user added is named by its own id, and its program by its kind.
  on('install', (ai, anew) => { const own = settings().custom.find(c => c.id === ai && !c.gone)?.kind; return once(vendor(own || ai), async signal => { await programs.install(own || ai, signal, { anew: anew === true, say: stage => step(ai, { stage }) }); return engine.state().info[ai] ? state(ai) : 'ready'; }); });
  on('stopLogin', async ai => { const x = doing.get(settings().custom.find(c => c.id === ai)?.kind || ai); x?.stop.abort(); await x?.done.catch(() => {}); });
  // These change the vendor program itself, so its list is read again afterwards.
  const then = fn => async (ai, ...a) => { await fn(vendor(ai), ...a); await engine.refresh(ai); };
  on('catalog', (ai, q) => plugins.catalog(vendor(ai), String(q || ''))); on('plugin', then(plugins.plugin)); on('pluginOptions', n => plugins.options(n)); on('pluginConfigure', (n, v) => plugins.configure(n, v));
  on('vendorServer', then((ai, verb, x) => verb === 'add' ? plugins.addServer(ai, x) : plugins.server(ai, verb, x)));
  on('skillFrom', async link => { const to = path.join(dir, 'skills'); if (link) return skills.fromGitHub(link, to); const f = (await dialog.showOpenDialog(win, { title: tr('Choose the folder that holds SKILL.md'), properties: ['openDirectory'] })).filePaths[0]; return f && skills.fromFolder(f, to); });
  const pastes = createPastes(path.join(dir, 'pastes'));
  on('keepPaste', x => pastes.save(x)); on('peekPaste', p => pastes.peek(p)); on('readPaste', p => pastes.read(p)); on('cleanPastes', L => pastes.clean([...L, ...[...engine.state().works, ...engine.state().bin].flatMap(w => (w.queue || []).flatMap(q => q.files || []))]));
  on('wipe', () => { engine.wipe(); pastes.clean([], 0); return true; });
  on('openLink', u => { if (/^https?:/i.test(u)) web(String(u)); });
  on('windowsAlerts', () => { shell.openExternal('ms-settings:notifications').catch(() => {}); });
  on('pickFiles', async () => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })).filePaths);
  on('pickFolder', async () => (await dialog.showOpenDialog(win, { title: tr('Choose a folder you trust. AIs can read it, and may run setup files inside it.'), properties: ['openDirectory', 'createDirectory'] })).filePaths[0]);
  on('openFolder', id => { const f = engine.folder(id); if (f && fs.statSync(f).isDirectory()) shell.openPath(f); });
  on('showFile', (id, file) => { const f = engine.file(id, file); if (f) shell.showItemInFolder(f); });
  const views = viewer.create({ folder: engine.folder, files: engine.files, page: engine.page, tell, dialog });
  on('viewOpen', (id, f) => views.open(id, f)); on('viewRest', () => views.rest()); on('viewShow', (id, f) => shell.showItemInFolder(views.where(id, f)));
  on('fileAct', async (id, file, how, yes) => {
    const f = views.about(id, file); if (how === 'is') return f; if (how === 'show') return shell.showItemInFolder(f.path); if (how === 'path' || how === 'rel') return clipboard.writeText(how === 'rel' && f.rel || f.path);
    if (how !== 'open' || (f.runs && yes !== true)) throw new Error('Refused'); const bad = await shell.openPath(f.path); if (bad) throw new Error(bad);
  });
  // Pictures in the chat: ones kept with it, or files of the work.
  const pic = (id, x) => x.s ? engine.picture(String(id), String(x.s)) : views.where(String(id), String(x.f)); protocol.handle(shots.SCHEME, shots.serve(pic));
  on('picture', async (id, x, how) => {
    const f = pic(id, x || {}); if (how === 'copy') { const n = nativeImage.createFromPath(f); if (n.isEmpty()) throw new Error(tr('This type of picture cannot be copied. Save it instead.')); await clipboard.write([new ClipboardItem({ 'image/png': new Blob([n.toPNG()], { type: 'image/png' }) })]); return true; }
    if (how !== 'save') throw new Error('Refused'); const e = path.extname(f).slice(1), name = String(x.n || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.\w{2,4}$/, '').slice(0, 80) || tr('Picture');
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), `${name}.${e}`), filters: [{ name: tr('Picture'), extensions: [e] }] }); if (!filePath) return ''; if (path.resolve(filePath) !== path.resolve(f)) fs.copyFileSync(f, filePath); saved = filePath; return path.basename(filePath);
  });
  on('viewSave', async (id, what, as) => { const f = await views.save(win, id, what, as); if (f) saved = f; return f && path.basename(f); });
  on('dataFolder', () => shell.showItemInFolder(path.join(dir, 'plait.db')));
  const size = () => +(['', '-wal'].reduce((n, x) => { try { return n + fs.statSync(path.join(dir, 'plait.db' + x)).size; } catch { return n; } }, 0) / 1e6).toFixed(1);
  on('facts', () => ({ root: settings().root || root, mb: size(), version: app.getVersion() }));
  // Chats from the websites come in official export files. Plait looks for one in Downloads only while the person waits for it.
  const bring = require('./bring').createBring({ dir: app.getPath('downloads'), found: x => tell('bring', x) }); on('bringWatch', yes => bring.watch(!!yes)); app.on('before-quit', () => bring.close());
  on('importChats', async paths => {
    const L = Array.isArray(paths) ? paths.map(String).filter(path.isAbsolute) : (await dialog.showOpenDialog(win, { title: tr('Choose your export files'), properties: ['openFile', 'multiSelections'], filters: [{ name: tr('Export'), extensions: ['zip', 'json', 'html', 'htm', 'tgz', 'gz'] }] })).filePaths; if (!L.length) return null;
    const { chats, skipped, bad } = require('./import').readExports(L); if (!chats.length && bad.length) throw new Error(bad[0].error);
    return { ...engine.importChats(chats), skipped: skipped + bad.length, ais: chats.reduce((n, c) => ({ ...n, [c.ai]: (n[c.ai] || 0) + 1 }), {}) };
  });
  on('backup', async () => { const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `Plait backup ${new Date().toLocaleDateString('sv')}.plait`), filters: [{ name: tr('Plait backup'), extensions: ['plait'] }] }); if (!filePath) return false; await engine.backup(filePath); return true; });
  on('restoreBackup', async () => {
    const f = await oneFile({ title: tr('Choose a backup'), filters: [{ name: tr('Plait backup'), extensions: ['plait'] }] }); if (!f) return;
    restore.prepare(f, path.join(dir, 'restore.db'), DEFAULTS);
    app.relaunch(); app.quit();
  });
  // Saved as a file of your choice. The PDF is printed from a page that runs no scripts and loads nothing.
  let saved = ''; const TYPES = { docx: 'Word document', pdf: 'PDF', md: 'Markdown' };
  on('export', async (what, how) => {
    if (!Object.hasOwn(TYPES, how)) throw new Error('Unknown format'); const works = await engine.whole(what || {}); if (!works.length) throw new Error(tr('There is nothing to save yet.'));
    const name = (what.sp ? settings().spaces.find(s => s.id === what.sp)?.name || tr('Space') : works[0].t).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80) || tr('Conversation');
    const { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `${name}.${how}`), filters: [{ name: tr(TYPES[how]), extensions: [how] }] }); if (!filePath) return false;
    const x = require('./export'); let data = how === 'md' ? x.markdown(works) : how === 'docx' ? x.docx(works) : null;
    if (how === 'pdf') data = await viewer.toPdf(x.html(works));
    fs.writeFileSync(filePath, data); saved = filePath; return path.basename(filePath);
  });
  on('showSaved', () => { if (saved) shell.showItemInFolder(saved); });
  // For a bug report: no chat text, no names, no paths.
  on('report', () => { const s = engine.state(); return [`Plait ${app.getVersion()}`, `Windows ${os.release()}, Electron ${process.versions.electron}`, `${s.works.length} conversations, ${size()} MB`, ...store.get('stalls', []).slice(-5).map(x => `Held up ${x.ms} ms (busy ${x.busy} ms) on ${new Date(x.at).toLocaleString('sv')}: ${x.ran.map(r => r.join(' ')).join(', ') || 'no known step'}`), ...Object.entries(s.info).map(([a, x]) => `${ais.PROGRAM[a] || 'added AI'}: ${x.state}${x.error ? ' (has an error message)' : ''}, ${x.models.length} models`)].join('\n'); });

  createWindow(); look(settings());
  win.on('focus', () => engine.focus(true)); win.on('blur', () => engine.focus(false));
  win.webContents.on('did-finish-load', () => look(settings()));
  // The vendor programs are heavy: wait for the first screen, and reuse a check from the last ten minutes.
  win.webContents.once('did-finish-load', () => setTimeout(() => { require('./find').nameCodex(); engine.startSync(); engine.refresh(undefined, 6e5); if (settings().update) { if (setup.installed) updater.check(true); engine.checkToolUpdates(true); } }, 1200));
  setInterval(() => { if (settings().update) { if (setup.installed) updater.check(true); engine.checkToolUpdates(true); } }, 864e5); // it can stay open for weeks
});
