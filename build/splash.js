// npx electron build/splash.js [size]: redraws the pictures shown while the setup unpacks. Run it after changing the setup window.
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path');
app.disableHardwareAcceleration(); app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  for (const z of Number(process.argv.at(-1)) ? [Number(process.argv.at(-1))] : [100, 125, 150, 200]) {
    const w = 560 * z / 100, h = 592 * z / 100, win = new BrowserWindow({ width: w, height: h, useContentSize: true, frame: false, show: false, webPreferences: { offscreen: { deviceScaleFactor: 1 }, preload: path.join(__dirname, '../src/setup-preload.js') } });
    require('electron').ipcMain.removeHandler('setup'); require('electron').ipcMain.handle('setup', () => ({}));
    await win.loadFile(path.join(__dirname, '../ui/setup.html'), { hash: 'splash' }); win.webContents.setZoomFactor(z / 100);
    await win.webContents.executeJavaScript(`document.querySelector('#x').remove();document.querySelector('#main').innerHTML='<h1>Getting Plait ready</h1><p>This takes a few seconds.</p>'`); await new Promise(r => setTimeout(r, 900));
    const img = (await win.webContents.capturePage()).resize({ width: w, height: h }), px = img.toBitmap(), row = Math.ceil(w * 3 / 4) * 4, b = Buffer.alloc(54 + row * h);
    b.write('BM'); b.writeUInt32LE(b.length, 2); b.writeUInt32LE(54, 10); b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28); b.writeUInt32LE(row * h, 34);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.copy(b, 54 + (h - 1 - y) * row + x * 3, (y * w + x) * 4, (y * w + x) * 4 + 3);
    fs.writeFileSync(path.join(__dirname, `splash-${z}.bmp`), b); if (z === 100) fs.writeFileSync(path.join(__dirname, '../.tmp/splash.png'), img.toPNG()); win.destroy();
  }
  app.quit();
}).catch(e => { console.error(e); app.exit(1); });
