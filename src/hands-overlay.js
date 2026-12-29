// Plait's own screen indicator while an AI controls a browser or Windows program.
// Replaces generic red frames with a subtle AI-coloured top strand and a floating glass pill with a clickable Stop button.
// Both windows set content protection so AI screenshots never capture them and never flicker.
const { BrowserWindow, screen, ipcMain, nativeTheme } = require('electron'), path = require('node:path'), { t: tr } = require('../ui/i18n');

const PRELOAD = path.join(__dirname, 'hands-overlay-preload.js');
const HTML = path.join(__dirname, '../ui/hands-overlay.html');
const HUES = { claude: 355, chatgpt: 70, gemini: 195 };

function aiColor(ai, settings, dark) {
  const custom = settings?.custom?.find(c => c.id === ai);
  const h = settings?.hues?.[ai] ?? HUES[ai] ?? custom?.hue ?? settings?.accent ?? 195;
  return dark ? `oklch(.76 .13 ${h})` : `oklch(.51 .14 ${h})`;
}

function createHandsOverlay({ getSettings, onStop }) {
  let strand = null, pill = null, currentWork = '', hideTimer = null, wired = false;

  const ensureIpc = () => {
    if (wired) return; wired = true;
    ipcMain.on('hands-overlay-stop', () => { const id = currentWork; hide(); if (id) onStop?.(id); });
  };

  function make(hash, bounds, clickThrough) {
    const w = new BrowserWindow({
      ...bounds, frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
      fullscreenable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, ...(clickThrough ? {} : { preload: PRELOAD }) },
    });
    w.setAlwaysOnTop(true, 'screen-saver');
    w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    w.setContentProtection(true); // invisible to screen captures
    if (clickThrough) w.setIgnoreMouseEvents(true);
    w.loadFile(HTML, { hash });
    return w;
  }

  function push(w, payload) {
    if (!w || w.isDestroyed()) return;
    const js = `window.updateOverlay?.(${JSON.stringify(payload)})`;
    if (w.webContents.isLoading()) w.webContents.once('did-finish-load', () => { if (!w.isDestroyed()) { w.webContents.executeJavaScript(js).catch(() => {}); w.showInactive(); } });
    else { w.webContents.executeJavaScript(js).catch(() => {}); if (!w.isVisible()) w.showInactive(); }
  }

  function show({ ai, aiName, detail, workId }) {
    clearTimeout(hideTimer); hideTimer = null;
    currentWork = workId || currentWork;
    ensureIpc();
    const d = screen.getPrimaryDisplay().bounds, s = getSettings?.() || {}, dark = nativeTheme.shouldUseDarkColors, L = s.lang || 'en';
    const payload = { dark, still: !!s.still, tint: s.tint, tintc: s.tintc, aiColor: aiColor(ai, s, dark), aiName: aiName || 'AI', detail: detail || tr('Using computer', null, L), stopText: tr('Stop', null, L), stopTitle: tr('Stop AI control', null, L) };
    if (!strand || strand.isDestroyed()) strand = make('strand', { x: d.x, y: d.y, width: d.width, height: 14 }, true);
    else strand.setBounds({ x: d.x, y: d.y, width: d.width, height: 14 });
    const pw = 384, ph = 58, px = Math.round(d.x + (d.width - pw) / 2);
    if (!pill || pill.isDestroyed()) pill = make('pill', { x: px, y: d.y + 4, width: pw, height: ph }, false);
    else pill.setBounds({ x: px, y: d.y + 4, width: pw, height: ph });
    push(strand, payload);
    push(pill, payload);
  }

  function hide(delay = 0) {
    clearTimeout(hideTimer); hideTimer = null;
    const go = () => {
      currentWork = '';
      if (strand && !strand.isDestroyed()) strand.hide();
      if (pill && !pill.isDestroyed()) pill.hide();
    };
    if (delay > 0) { hideTimer = setTimeout(go, delay); hideTimer.unref?.(); } else go();
  }

  function close() {
    clearTimeout(hideTimer); hideTimer = null;
    if (wired) { ipcMain.removeAllListeners('hands-overlay-stop'); wired = false; }
    for (const w of [strand, pill]) if (w && !w.isDestroyed()) w.destroy();
    strand = pill = null;
  }

  return { show, hide, close };
}

module.exports = { createHandsOverlay };
