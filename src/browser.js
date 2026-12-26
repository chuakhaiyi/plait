// A browser without a window: opens a link the way a person would see it, then hands back the text or a picture.
// Nothing is kept: no logins, no history. Pages cannot download, open windows or use the camera.
const { BrowserWindow, session, desktopCapturer, screen } = require('electron'), dns = require('node:dns').promises, net = require('node:net');
const { privateIp } = require('./address');

const host = u => new URL(u).hostname.replace(/^\[|\]$/g, '').toLowerCase();
async function isLocal(url) {
  const h = host(url); if (net.isIP(h)) return privateIp(h); if (h === 'localhost' || !h.includes('.') || /\.(local|localhost|internal|lan|home)$/.test(h)) return true;
  try { return (await dns.lookup(h, { all: true })).some(a => privateIp(a.address)); } catch { return false; } // unknown names fail to load by themselves
}
let part;
function pages() {
  if (part) return part; part = session.fromPartition('plait-pages'); const known = new Map();
  part.setPermissionRequestHandler((_, _p, done) => done(false)); part.setPermissionCheckHandler(() => false); part.on('will-download', e => e.preventDefault());
  // A public page must not reach into the user's home network. shortcut: the name is looked up again by the page load itself, use a proxy if a name that changes between the two becomes a concern
  part.webRequest.onBeforeRequest(async (d, done) => {
    if (/^(data|blob|about):/.test(d.url)) return done({}); if (!/^(https?|wss?):/.test(d.url)) return done({ cancel: true });
    const h = host(d.url); if (part.allowed === h) return done({});
    if (!known.has(h)) { if (known.size > 500) known.clear(); known.set(h, isLocal(d.url)); } done({ cancel: await known.get(h) });
  });
  return part;
}
const READ = `(() => { const el = document.querySelector('main,article,[role=main]'), pickText = e => (e?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim(); let t = pickText(el); if (t.length < 400) t = pickText(document.body);
  const seen = new Set(), links = []; for (const a of (el || document).querySelectorAll('a[href]')) { const n = a.innerText.trim().replace(/\\s+/g, ' ').slice(0, 80); if (!n || !/^https?:/.test(a.href) || seen.has(a.href)) continue; seen.add(a.href); links.push(n + ': ' + a.href); if (links.length === 40) break; }
  return { title: document.title, text: t, links }; })()`;
let turn = Promise.resolve();
// One page at a time, to spare memory.
const page = (url, o) => turn = turn.catch(() => {}).then(() => load(url, o));
async function load(url, { look, local } = {}) {
  const s = pages(); s.allowed = local ? host(url) : null;
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } }), c = win.webContents;
  try {
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: 'deny' })); let status = 0; c.on('did-navigate', (_, _u, code) => { status = code; });
    let failed; await Promise.race([c.loadURL(url).catch(e => { failed = e; }), new Promise(r => setTimeout(r, 20000))]);
    if (failed && !/ERR_ABORTED/.test(failed.message)) throw new Error(`The page did not open: ${failed.code || failed.message}`);
    await new Promise(r => setTimeout(r, 900)); // pages that build themselves need a moment
    const r = await Promise.race([c.executeJavaScriptInIsolatedWorld(7, [{ code: READ }]), new Promise((_, no) => setTimeout(() => no(new Error('The page did not respond.')), 8000))]);
    const out = { url: c.getURL(), status, ...r }; if (look) out.image = (await c.capturePage(undefined, { stayHidden: true })).resize({ width: 1024 }).toJPEG(75).toString('base64'); return out;
  } finally { s.allowed = null; win.destroy(); }
}
// The main screen as it is now. Plait hides itself from the picture.
async function see(win) {
  win?.setContentProtection(true);
  try {
    await new Promise(r => setTimeout(r, 250)); const d = screen.getPrimaryDisplay(), k = Math.min(1, 1568 / d.size.width);
    const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) } }), s = all.find(x => x.display_id === String(d.id)) || all[0];
    if (!s || s.thumbnail.isEmpty()) throw new Error('Windows did not give a picture of the screen.'); return s.thumbnail.toJPEG(80).toString('base64');
  } finally { win?.setContentProtection(false); }
}
module.exports = { page, see, isLocal };
