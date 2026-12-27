// Plait by the clock. Closing the window hides it here, so that answers and automations carry on.
const { BrowserWindow, Tray, nativeImage, ipcMain, screen } = require('electron'), path = require('node:path');

let tray = null, menu = null, closed = 0, o;
// o: { show, state, act(name) }. state gives the menu what it says, and act does what is pressed in it.
function setTray(on, given) {
  o = given; if (!on) { menu?.destroy(); tray?.destroy(); tray = null; return; } if (tray) return;
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '../ui/icon.png')).resize({ width: 32, height: 32, quality: 'best' })); tray.setToolTip('Plait');
  tray.on('click', () => o.show()); tray.on('right-click', openMenu);
}
// Our own menu, because Windows would draw its own.
function openMenu() {
  if (menu || Date.now() - closed < 250) return; // the press that closed it is the same one
  const w = menu = new BrowserWindow({ width: 300, height: 200, show: false, frame: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Plait', webPreferences: { preload: path.join(__dirname, 'tray-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-navigate', e => e.preventDefault());
  w.on('blur', () => w.close()); w.on('closed', () => { menu = null; closed = Date.now(); });
  w.loadFile(path.join(__dirname, '../ui/tray.html'));
}
ipcMain.handle('tray', (e, name, x) => {
  if (!menu || e.senderFrame !== menu.webContents.mainFrame) throw new Error('Refused');
  if (name === 'state') return o.state();
  if (name === 'size') {
    const b = tray.getBounds(), at = b.width ? { x: b.x + b.width / 2, y: b.y } : screen.getCursorScreenPoint(), a = screen.getDisplayNearestPoint({ x: Math.round(at.x), y: Math.round(at.y) }).workArea, h = Math.min(a.height - 16, Math.max(80, Math.round(Number(x)) || 200));
    menu.setBounds({ width: 300, height: h, x: Math.round(Math.max(a.x + 8, Math.min(at.x - 150, a.x + a.width - 308))), y: Math.round(Math.max(a.y + 8, Math.min(at.y - h - 8, a.y + a.height - h - 8))) }); menu.show(); return;
  }
  menu.close(); if (['show', 'work', 'update', 'quit'].includes(name)) o.act(name, x);
});
module.exports = { setTray, openMenu };
