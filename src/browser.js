// A browser without a window: opens a link the way a person would see it, then hands back the text or a picture.
// Nothing is kept: no logins, no history. Pages cannot download, open windows or use the camera.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { Worker } = require('node:worker_threads');
const dns = require('node:dns').promises, net = require('node:net');
const { privateIp } = require('./address');

const host = u => new URL(u).hostname.replace(/^\[|\]$/g, '').toLowerCase();
async function isLocal(url) {
  const h = host(url); if (net.isIP(h)) return privateIp(h); if (h === 'localhost' || !h.includes('.') || /\.(local|localhost|internal|lan|home)$/.test(h)) return true;
  try { return (await dns.lookup(h, { all: true })).some(a => privateIp(a.address)); } catch { return false; } // unknown names fail to load by themselves
}
const MAX_FILE = 30 * 1e6;
// Downloads a PDF or file safely (checks every redirect against private/local IPs unless local was approved).
async function fetchFile(url, { local } = {}) {
  let cur = String(url);
  for (let hops = 0; hops < 6; hops++) {
    const u = new URL(cur); if (!/^https?:$/.test(u.protocol) || u.username) throw new Error('Only web links can be downloaded.');
    if (!local && await isLocal(cur)) throw new Error('That link redirects to your computer or home network, which was not allowed.');
    const r = await fetch(cur, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(30000) });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      const loc = r.headers.get('location'); if (!loc) break;
      cur = new URL(loc, cur).href; continue;
    }
    const len = Number(r.headers.get('content-length') || 0); if (len > MAX_FILE) throw new Error('That file is larger than 30 MB.');
    const chunks = []; let total = 0;
    if (r.body) for await (const c of r.body) { total += c.length; if (total > MAX_FILE) throw new Error('That file is larger than 30 MB.'); chunks.push(c); }
    const buffer = Buffer.concat(chunks), type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const disp = r.headers.get('content-disposition') || '', dm = /filename\*=UTF-8''([^;\r\n]+)|filename="?([^";\r\n]+)"?/i.exec(disp);
    let name = dm ? decodeURIComponent((dm[1] || dm[2] || '').trim()) : path.posix.basename(u.pathname) || '';
    const isPdf = type === 'application/pdf' || buffer.subarray(0, 5).toString('latin1') === '%PDF-';
    if (!name || !name.includes('.')) name = (name || u.hostname.replace(/^www\./, '') || 'download') + (isPdf ? '.pdf' : '');
    return { url: cur, status: r.status, type, isPdf, name, buffer };
  }
  throw new Error('Too many redirects while downloading that link.');
}
function extractPdfBuffer(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-webpdf-')), file = path.join(dir, 'doc.pdf');
  fs.writeFileSync(file, buf);
  return new Promise(done => {
    const w = new Worker(path.join(__dirname, 'vault-pdf.js'), { resourceLimits: { maxOldGenerationSizeMb: 512 }, stdout: true, stderr: true });
    const end = t => { clearTimeout(timer); w.terminate(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } done(t || ''); };
    const timer = setTimeout(end, 30000, '');
    w.on('message', m => end(m.text)).on('error', () => end('')).on('exit', () => end(''));
    w.postMessage({ id: 1, file });
  });
}
async function looksLikePdf(url, local) {
  if (/\.pdf(?:[?#]|$)/i.test(url) || /\/pdf\/\d/i.test(url)) return true;
  if (!local && await isLocal(url)) return false;
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(4000) });
    return /application\/pdf/i.test(r.headers.get('content-type') || '');
  } catch { return false; }
}

let part;
function pages() {
  const { session } = require('electron');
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
// The plain page of DuckDuckGo, which gives results without scripts, an account or a key.
const RESULTS = `(() => { const hits = [...document.querySelectorAll('.result:not(.result--ad)')].map(r => { const a = r.querySelector('a.result__a'); if (!a) return null; let u = a.href; try { u = new URL(a.href).searchParams.get('uddg') || a.href; } catch { /* as it is */ } return { title: a.innerText.trim(), url: u, text: (r.querySelector('.result__snippet')?.innerText || '').replace(/\\s+/g, ' ').trim() }; }).filter(x => x && /^https?:/.test(x.url) && !/duckduckgo\\.com\\/y\\.js/.test(x.url));
  return { title: document.title, text: '', links: [], hits, none: !!document.querySelector('.no-results'), wall: !!document.querySelector('#challenge-form,.anomaly-modal__title') }; })()`;
// When the site asks for proof that a person is there, that is respected: no second try, and the AI is told.
async function search(query, { most = 8 } = {}) {
  const r = await page('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), { script: RESULTS });
  if (r.hits?.length) return r.hits.slice(0, most); if (r.none && !r.wall) return []; throw new Error('The search site did not answer this time.');
}
async function load(url, { look, local, script } = {}) {
  if (!script && await looksLikePdf(url, local)) {
    const f = await fetchFile(url, { local });
    if (f.isPdf) {
      const text = f.status >= 400 ? '' : await extractPdfBuffer(f.buffer);
      return { url: f.url, status: f.status, title: f.name, text: text || '(No readable text found in this PDF; it may be a scan.)', links: [], pdf: true, name: f.name };
    }
  }
  const { BrowserWindow } = require('electron'), s = pages(); s.allowed = local ? host(url) : null;
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, backgroundThrottling: false } }), c = win.webContents;
  try {
    c.setAudioMuted(true); c.setWindowOpenHandler(() => ({ action: 'deny' })); let status = 0; c.on('did-navigate', (_, _u, code) => { status = code; });
    let failed; await Promise.race([c.loadURL(url).catch(e => { failed = e; }), new Promise(r => setTimeout(r, 20000))]);
    if (failed && !/ERR_ABORTED/.test(failed.message)) throw new Error(`The page did not open: ${failed.code || failed.message}`);
    // Wait briefly for JS-heavy pages (e.g. public Notion pages) to finish hydrating, but exit fast on static pages.
    let prev = -1;
    for (let i = 0; i < 11; i++) {
      await new Promise(r => setTimeout(r, 320));
      const len = await c.executeJavaScriptInIsolatedWorld(7, [{ code: '(document.body?.innerText||"").trim().length' }]).catch(() => 0);
      if (len >= 250 && len === prev) break;
      prev = len;
    }
    const r = await Promise.race([c.executeJavaScriptInIsolatedWorld(7, [{ code: script || READ }]), new Promise((_, no) => setTimeout(() => no(new Error('The page did not respond.')), 8000))]);
    const out = { url: c.getURL(), status, ...r }; if (look) out.image = (await c.capturePage(undefined, { stayHidden: true })).resize({ width: 1024 }).toJPEG(75).toString('base64'); return out;
  } finally { s.allowed = null; win.destroy(); }
}
// The main screen as it is now. Plait hides itself from the picture.
async function see(win) {
  const { desktopCapturer, screen } = require('electron');
  win?.setContentProtection(true);
  try {
    await new Promise(r => setTimeout(r, 250)); const d = screen.getPrimaryDisplay(), k = Math.min(1, 1568 / d.size.width);
    const all = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) } }), s = all.find(x => x.display_id === String(d.id)) || all[0];
    if (!s || s.thumbnail.isEmpty()) throw new Error('Windows did not give a picture of the screen.'); return s.thumbnail.toJPEG(80).toString('base64');
  } finally { win?.setContentProtection(false); }
}
module.exports = { page, search, fetchFile, extractPdfBuffer, see, isLocal };
