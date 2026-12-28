// The viewer beside the chat, on the side of the main program: which files may be opened, reading them, and the closed room in which
// PDF files and web pages are drawn. That room is a <webview> with a session of its own: another process, no Node, no way to Plait, no network.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto'), os = require('node:os'), { Readable } = require('node:stream'), { inside } = require('./custom');

const ROOM = 'plait-view', WEB = 'plait-web', MB = 1e6;
const MOST = { text: 2 * MB, table: 20 * MB, html: 10 * MB, image: 30 * MB, word: 30 * MB, pdf: 500 * MB }, ROWS = 200000;
const PICTURE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif', svg: 'image/svg+xml' };
const KIND = { pdf: 'pdf', docx: 'word', html: 'html', htm: 'html', md: 'md', markdown: 'md', csv: 'table', tsv: 'table', xlsx: 'table', json: 'json', ...Object.fromEntries(Object.keys(PICTURE).map(x => [x, 'image'])) };
const ext = f => path.extname(f).slice(1).toLowerCase(), say = n => n < MB ? `${Math.max(1, Math.round(n / 1000))} KB` : `${+(n / MB).toFixed(1)} MB`;

// Only files in the work's folder, or ones the work itself lists. Asking Windows about a network address would already send the user's
// name there, so a path is first refused by how it is written, and only then are links followed on the disk.
function allowed(folder, listed, file) {
  file = String(file); let real; const no = () => { throw new Error('Only files of this work can be opened here.'); }, out = (dir, p) => { const x = path.relative(dir, p); return !x || x.startsWith('..') || path.isAbsolute(x); };
  if (listed.includes(file)) { if (/^[\\/]{2}/.test(file) && path.parse(file).root.toLowerCase() !== path.parse(folder).root.toLowerCase()) no(); real = fs.realpathSync.native(file); }
  else { const full = path.resolve(folder, file); if (out(folder, full) && out(fs.realpathSync.native(folder), full)) no(); real = inside(folder, full); }
  const st = fs.statSync(real, { throwIfNoEntry: false }); if (!st) throw new Error('That file is not there any more.'); if (!st.isFile()) throw new Error('That is not a file.');
  return { real, st };
}
const RUNS = /\.(exe|com|bat|cmd|ps1|psm1|vb|vbs|vbe|js|jse|mjs|cjs|wsf|wsh|msi|msp|msc|scr|pif|hta|cpl|reg|lnk|url|jar|py|pyw|sh|inf|application|appref-ms|appinstaller|msix|msixbundle|settingcontent-ms|scf|chm)[. ]*$/i;
const decode = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
const start = (f, n) => { const fd = fs.openSync(f, 'r'); try { const b = Buffer.alloc(n); return b.subarray(0, fs.readSync(fd, b, 0, n, 0)); } finally { fs.closeSync(fd); } };

/* ---------- Word and Excel files: a zip of XML ---------- */
// shortcut: no zip64, which only files over 4 GB need
function unzip(buf) {
  const bad = () => new Error('This file is damaged.'), end = buf.lastIndexOf(Buffer.from('PK\5\6')), all = new Map(); if (end < 0) throw bad(); let left = 100 * MB;
  for (let p = buf.readUInt32LE(end + 16); p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50;) { const n = buf.readUInt16LE(p + 28); all.set(buf.toString('utf8', p + 46, p + 46 + n), { how: buf.readUInt16LE(p + 10), size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42) }); p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32); }
  return name => {
    const f = all.get(name); if (!f) return null; if (f.at + 30 > buf.length) throw bad(); const from = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), raw = buf.subarray(from, from + f.size); let out;
    try { out = f.how === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? new Error('This file is too large to show here.') : bad(); }
    left -= out.length; return out;
  };
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), bare = s => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, parseInt(h || d, h ? 16 : 10))));
// Elements as { n: name without prefix, a: attributes, k: children }. Entities a file defines itself are never expanded.
function xml(s) {
  const top = { n: '', a: {}, k: [] }, up = [top];
  for (const [, text, shut, name, attrs, self] of s.matchAll(/([^<]+)|<(?:[?!][^>]*|(\/)?([\w:.-]+)([^>]*?)(\/)?)>/g)) {
    if (text !== undefined) up.at(-1).k.push(bare(text)); else if (shut) { if (up.length > 1) up.pop(); } else if (name) { const e = { n: name.split(':').pop(), a: {}, k: [] }; for (const [, k, , v] of (attrs || '').matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) e.a[k.split(':').pop()] = bare(v); up.at(-1).k.push(e); if (!self) up.push(e); if (up.length > 400) throw new Error('This file is damaged.'); }
  }
  return top;
}
const kid = (e, ...names) => names.reduce((x, n) => x?.k.find(c => c.n === n), e), kids = (e, n) => (e?.k || []).filter(c => c.n === n), deep = (e, n, out = []) => { for (const c of e?.k || []) if (typeof c === 'object') { if (c.n === n) out.push(c); deep(c, n, out); } return out; };
const links = (get, f) => { const b = get(f); return new Map(b ? deep(xml(decode(b)), 'Relationship').map(r => [r.a.Id, r.a]) : []); };

// A Word document as plain HTML of our own: every text is escaped and only the tags written here exist, so nothing in the file can run.
function wordHtml(buf) {
  const get = unzip(buf), main = get('word/document.xml'); if (!main) throw new Error('This is not a Word document.'); if (main.length > 20 * MB) throw new Error('This file is too large to show here.');
  const rel = links(get, 'word/_rels/document.xml.rels'), part = f => { const b = get(f); return b ? xml(decode(b)) : null; }, styles = new Map(deep(part('word/styles.xml'), 'style').map(s => [s.a.styleId, s])), num = part('word/numbering.xml');
  const abs = new Map(deep(num, 'abstractNum').map(a => [a.a.abstractNumId, a])), nums = new Map(deep(num, 'num').map(n => [n.a.numId, abs.get(kid(n, 'abstractNumId')?.a.val)])), at = new Map(); let pictures = 15 * MB;
  const on = (p, n) => { const x = kid(p, n); return !!x && !/^(0|false|none|off)$/.test(x.a.val || ''); };
  const roman = n => [['m', 1000], ['cm', 900], ['d', 500], ['cd', 400], ['c', 100], ['xc', 90], ['l', 50], ['xl', 40], ['x', 10], ['ix', 9], ['v', 5], ['iv', 4], ['i', 1]].reduce((s, [r, v]) => { while (n >= v) { s += r; n -= v; } return s; }, ''), letter = n => String.fromCharCode(97 + (n - 1) % 26).repeat(Math.ceil(n / 26)), form = { lowerLetter: letter, upperLetter: n => letter(n).toUpperCase(), lowerRoman: roman, upperRoman: n => roman(n).toUpperCase() };
  function run(r) {
    const p = kid(r, 'rPr'); let h = ''; if (on(p, 'vanish')) return '';
    for (const c of r.k) h += typeof c === 'string' ? '' : c.n === 't' ? esc(c.k.filter(x => typeof x === 'string').join('')) : c.n === 'tab' ? '\u2003' : c.n === 'br' || c.n === 'cr' ? (c.a.type === 'page' ? '' : '<br>') : c.n === 'noBreakHyphen' ? '-' : c.n === 'drawing' ? picture(c) : c.n === 'AlternateContent' ? (kid(c, 'Choice')?.k || []).filter(x => x.n === 'drawing').map(picture).join('') : '';
    if (!h) return ''; for (const [n, t] of [['b', 'b'], ['i', 'i'], ['u', 'u'], ['strike', 's'], ['highlight', 'mark']]) if (on(p, n)) h = `<${t}>${h}</${t}>`;
    const v = kid(p, 'vertAlign')?.a.val; return v === 'superscript' ? `<sup>${h}</sup>` : v === 'subscript' ? `<sub>${h}</sub>` : h;
  }
  function picture(d) {
    const about = deep(d, 'docPr')[0]?.a, alt = esc(about?.descr || 'Picture'), r = rel.get(deep(d, 'blip')[0]?.a.embed), type = r && r.TargetMode !== 'External' && PICTURE[ext(r.Target)], b = type && type !== PICTURE.svg && get(path.posix.join('word', r.Target).replace(/^word\/\//, ''));
    if (!b || (pictures -= b.length) < 0) return `<i>[${alt}]</i>`; return `<img alt="${alt}" src="data:${type};base64,${b.toString('base64')}">`;
  }
  const inline = L => L.map(c => c.n === 'r' ? run(c) : c.n === 'hyperlink' ? (h => { const to = rel.get(c.a.id)?.Target; return /^(https?|mailto):/i.test(to || '') ? `<a href="${esc(to)}">${h}</a>` : h; })(inline(c.k)) : c.n === 'oMath' || c.n === 'oMathPara' ? `<code>${esc(deep(c, 't').map(t => t.k.join('')).join(''))}</code>` : ['ins', 'smartTag', 'fldSimple', 'sdt', 'sdtContent', 'moveTo'].includes(c.n) ? inline(c.k) : '').join('');
  function para(p) {
    const pp = kid(p, 'pPr'), st = styles.get(kid(pp, 'pStyle')?.a.val), base = [st]; while (base.length < 8 && base.at(-1) && styles.get(kid(base.at(-1), 'basedOn')?.a.val)) base.push(styles.get(kid(base.at(-1), 'basedOn').a.val));
    const name = (kid(st, 'name')?.a.val || '').toLowerCase(), set = n => [pp, ...base.map(s => kid(s, 'pPr'))].map(x => kid(x, n)).find(Boolean), html = inline(p.k), n = set('numPr'), lv = Math.min(8, Number(kid(n, 'ilvl')?.a.val) || 0), level = kids(nums.get(kid(n, 'numId')?.a.val), 'lvl').find(l => Number(l.a.ilvl) === lv), side = { center: ' mid', right: ' end', end: ' end' }[set('jc')?.a.val] || '';
    if (level) {
      const key = kid(n, 'numId').a.val, c = at.get(key) || at.set(key, []).get(key), kind = kid(level, 'numFmt')?.a.val || 'decimal'; c.length = Math.min(c.length, lv + 1); for (let i = 0; i <= lv; i++) c[i] ??= i < lv ? 1 : (Number(kid(level, 'start')?.a.val) || 1) - 1; c[lv]++;
      const mark = kind === 'bullet' ? '\u2022' : (kid(level, 'lvlText')?.a.val ?? `%${lv + 1}.`).replace(/%(\d)/g, (_, i) => { const f = kid(kids(nums.get(key), 'lvl').find(l => Number(l.a.ilvl) === i - 1), 'numFmt')?.a.val; return (form[f] || String)(c[i - 1] ?? 1); });
      if (!/^heading/.test(name)) return `<p class="li l${lv}"><span>${esc(mark)}</span><span>${html}</span></p>`;
    }
    const out = set('outlineLvl')?.a.val, h = name === 'title' ? 1 : Number(/^heading (\d)/.exec(name)?.[1]) || (out < 6 ? Number(out) + 1 : 0); if (!html) return '';
    return h ? `<h${Math.min(h, 6)}${side && ` class="${side.trim()}"`}>${html}</h${Math.min(h, 6)}>` : `<p${side && ` class="${side.trim()}"`}>${html}</p>`;
  }
  const table = t => `<div class="wide"><table>${kids(t, 'tr').map(r => `<tr>${kids(r, 'tc').map(c => { const p = kid(c, 'tcPr'), span = Math.min(60, Number(kid(p, 'gridSpan')?.a.val) || 1); return `<td${span > 1 ? ` colspan="${span}"` : ''}>${kid(p, 'vMerge') && kid(p, 'vMerge').a.val !== 'restart' ? '' : blocks(c.k)}</td>`; }).join('')}</tr>`).join('')}</table></div>`;
  const blocks = L => L.map(e => e.n === 'p' ? para(e) : e.n === 'tbl' ? table(e) : ['sdt', 'sdtContent', 'ins'].includes(e.n) ? blocks(e.k) : '').join('');
  return blocks(kid(xml(decode(main)), 'document', 'body')?.k || []);
}

// The sheets of a workbook as rows of text. Formulas show the result Excel saved.
function sheets(buf) {
  const get = unzip(buf), need = f => { const b = get(f); return b ? decode(b) : ''; }, book = need('xl/workbook.xml'); if (!book) throw new Error('This is not an Excel workbook.');
  const rel = links(get, 'xl/_rels/workbook.xml.rels'), words = s => [...s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)].map(m => bare(m[1])).join(''), shared = [...need('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => words(m[1] || '')), look = xml(need('xl/styles.xml')), old = /<workbookPr\b[^>]*date1904="(1|true)"/.test(book);
  const own = new Map(deep(look, 'numFmt').map(f => [f.a.numFmtId, f.a.formatCode || ''])), forms = kids(deep(look, 'cellXfs')[0], 'xf').map(f => { const id = Number(f.a.numFmtId) || 0, c = (own.get(f.a.numFmtId) || '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, ''); return { date: (id > 13 && id < 23) || (id > 44 && id < 48) || /[ymdhs]/i.test(c), part: id === 9 || id === 10 || c.includes('%') }; });
  const value = (v, f) => { const n = Number(v); if (v === '' || Number.isNaN(n)) return v; if (f?.date) { const d = new Date(Math.round((n + (old ? 1462 : 0) - 25569) * 864e5)); if (Number.isNaN(+d)) return v; const s = d.toISOString(), time = s.slice(11, 19).replace(/:00$/, ''); return n < 1 ? time : s.slice(0, 10) + (n % 1 ? ' ' + time : ''); } const x = Number((f?.part ? n * 100 : n).toPrecision(12)); return x + (f?.part ? '%' : ''); };
  let left = ROWS;
  return deep(xml(book), 'sheet').map(s => {
    const to = rel.get(s.a.id)?.Target || '', text = need(path.posix.join('xl', to).replace(/^xl\/(?=\/?xl\/)/, '').replace(/^\//, '')), rows = []; let cut = false;
    for (const [, a, b] of text.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const n = Number(/\br="(\d+)"/.exec(a)?.[1]) || rows.length + 1; if (left-- <= 0) { cut = true; break; } if (n - rows.length < 1000) while (rows.length < n - 1) rows.push([]); const row = [];
      for (const [, c, x = ''] of (b || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const col = [...(/\br="([A-Z]{1,3})/.exec(c)?.[1] || '')].reduce((k, l) => k * 26 + l.charCodeAt(0) - 64, 0) - 1, t = /\bt="(\w+)"/.exec(c)?.[1], v = bare(/<v\b[^>]*>([^<]*)<\/v>/.exec(x)?.[1] || ''); if (col >= 500) { cut = true; continue; } row[col < 0 ? row.length : col] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? words(x) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : t === 'str' || t === 'e' ? v : value(v, forms[/\bs="(\d+)"/.exec(c)?.[1]]); }
      rows.push(Array.from(row, x => x ?? ''));
    }
    return { name: s.a.name || 'Sheet', rows, cut };
  });
}

// What the window needs to draw a file. Kinds: pdf, word, html, md, table, json, image, text, other.
function read(real, st) {
  let kind = KIND[ext(real)]; const got = { name: path.basename(real), size: st.size, at: st.mtimeMs }, other = why => ({ ...got, kind: 'other', why });
  if (!kind) { const b = start(real, 8000), wide = b[0] + b[1] === 0x1fd && b[0] > 0xfd; if (!wide && b.includes(0)) return other(''); kind = 'text'; }
  const most = MOST[ext(real) === 'xlsx' ? 'word' : kind] || MOST.text, whole = !['text', 'json', 'md'].includes(kind);
  if (whole && st.size > most) return other(`Plait shows this type up to ${say(most)}. This file has ${say(st.size)}.`); if (kind === 'pdf') return { ...got, kind };
  if (kind === 'image') return { ...got, kind, src: `data:${PICTURE[ext(real)]};base64,${fs.readFileSync(real).toString('base64')}` };
  try { if (kind === 'word') return { ...got, kind, html: wordHtml(fs.readFileSync(real)) }; if (ext(real) === 'xlsx') return { ...got, kind, sheets: sheets(fs.readFileSync(real)) }; } catch (e) { return other(e.message); }
  const b = whole ? fs.readFileSync(real) : start(real, Math.min(st.size, most)); return { ...got, kind, text: decode(b), ...(st.size > b.length && { cut: say(most) }) };
}

/* ---------- the closed room ---------- */
const PAGE_RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'unsafe-inline' data:; img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts";
const PDF_RULES = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src data: blob:; font-src data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'";
// A page in a sealed box gets an error when it asks for storage. Many small pages do, so they get a storage that forgets.
const MEMORY = `<script>for(const n of['localStorage','sessionStorage']){const m=new Map,s={getItem:k=>m.has(k=String(k))?m.get(k):null,setItem(k,v){m.set(String(k),String(v))},removeItem(k){m.delete(String(k))},clear(){m.clear()},key:i=>[...m.keys()][i]??null,get length(){return m.size}};Object.defineProperty(window,n,{value:s})}</script>`;
const PDFJS = '../node_modules/pdfjs-dist/', PARTS = { '/': ['../ui/view-pdf.html', 'text/html'], '/view-pdf.js': ['../ui/view-pdf.js', 'text/javascript'], '/pdf.mjs': [PDFJS + 'build/pdf.min.mjs', 'text/javascript'], '/pdf.worker.mjs': [PDFJS + 'build/pdf.worker.min.mjs', 'text/javascript'] };

// Must run before Electron is ready.
const scheme = () => require('electron').protocol.registerSchemesAsPrivileged([{ scheme: ROOM, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }, { scheme: 'plait-pic', privileges: { standard: true, secure: true } }]);
// Whatever the window asks for, a <webview> in it can only ever be the offline room or the sandboxed built-in browser.
function guard(contents, { web, tell }) {
  const { session } = require('electron'); let webSes;
  function webRoom() {
    if (webSes) return webSes; webSes = session.fromPartition(WEB);
    webSes.setPermissionRequestHandler((_, p, done) => done(p === 'clipboard-sanitized-write'));
    webSes.setPermissionCheckHandler((_, p) => p === 'clipboard-sanitized-write');
    webSes.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(https?|wss?|data|blob|about):/i.test(d.url) }));
    webSes.on('will-download', (e, item) => { e.preventDefault(); const u = item.getURL(); if (/^https?:/i.test(u)) tell('view', { download: u }); });
    return webSes;
  }
  contents.on('will-attach-webview', (e, prefs, params) => {
    const isWeb = params.partition === WEB && /^https?:\/\//i.test(String(params.src)), isRoom = params.partition === ROOM && String(params.src).startsWith(ROOM + '://');
    if (!isWeb && !isRoom) return e.preventDefault();
    if (isWeb) webRoom();
    delete prefs.preload; delete prefs.session; Object.assign(prefs, { partition: isWeb ? WEB : ROOM, nodeIntegration: false, nodeIntegrationInSubFrames: false, nodeIntegrationInWorker: false, contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, plugins: false, disableDialogs: true, navigateOnDragDrop: false, spellcheck: isWeb });
  });
  contents.on('did-attach-webview', (_, c) => {
    const isWeb = webSes && c.session === webSes;
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    c.on('before-input-event', (e, i) => { const key = i.type === 'keyDown' && (i.key === 'Escape' ? 'Escape' : i.control && i.key.toLowerCase() === 'f' ? 'find' : ''); if (key) { e.preventDefault(); tell('view', { key }); } });
    if (isWeb) {
      c.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) tell('view', { web: url }); return { action: 'deny' }; });
      c.on('will-navigate', (e, url) => { if (!/^https?:\/\//i.test(url)) e.preventDefault(); });
      return;
    }
    const pdf = () => c.getURL().startsWith(ROOM + '://pdf/'), stay = e => { if (e.url !== c.getURL()) e.preventDefault(); };
    c.setWindowOpenHandler(({ url }) => { if (pdf()) { if (/^https?:\/\//i.test(url)) tell('view', { web: url }); else web(url); } return { action: 'deny' }; }); // a link the user pressed in a PDF. A web page could send data out this way
    for (const n of ['will-navigate', 'will-frame-navigate', 'will-redirect']) c.on(n, stay);
  });
}
function bytes(real, size, type, rules, range) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(range || ''), from = m ? Math.min(+m[1], size) : 0, to = m && m[2] ? Math.min(+m[2], size - 1) : size - 1, body = size && from <= to ? Readable.toWeb(fs.createReadStream(real, { start: from, end: to })) : null;
  return new Response(body, { status: m ? 206 : 200, headers: { 'content-type': type, 'content-length': String(Math.max(0, to - from + 1)), 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }), ...rules } });
}

// folder(id) and files(id): where a work lives and what it lists. page(id, pageId, n): one version of a page. tell: sends an event to the window.
function create({ folder, files, page, tell, dialog }) {
  const { session } = require('electron'), tokens = new Map(), check = (id, file) => allowed(folder(id), files(id), file); let ses, watching = '';
  function room() {
    if (ses) return; ses = session.fromPartition(ROOM); ses.setPermissionRequestHandler((_, _p, done) => done(false)); ses.setPermissionCheckHandler(() => false); ses.on('will-download', e => e.preventDefault());
    // Three locks on the network: requests are refused, everything else is sent to a proxy that does not exist, and the session is offline.
    ses.webRequest.onBeforeRequest((d, done) => done({ cancel: !d.url.startsWith(ROOM + '://') && !/^(data|blob):/.test(d.url) })); ses.setProxy({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' }); ses.enableNetworkEmulation({ offline: true });
    ses.protocol.handle(ROOM, async r => { try { return serve(r); } catch { return new Response('', { status: 404 }); } });
  }
  function serve(r) {
    const u = new URL(r.url), no = { 'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' }, open = t => { const x = tokens.get(t); if (!x) throw new Error('Unknown'); return check(x.id, x.file); };
    if (u.hostname !== 'pdf') { const { real, st } = open(u.hostname); if (u.pathname !== '/' || st.size > MOST.html) throw new Error('Unknown'); const t = decode(fs.readFileSync(real)); return new Response(/^\s*<!doctype[^>]*>/i.test(t) ? t.replace(/^\s*<!doctype[^>]*>/i, x => x + MEMORY) : MEMORY + t, { headers: { ...no, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': PAGE_RULES } }); }
    const rules = { ...no, 'content-security-policy': PDF_RULES }; if (u.pathname.startsWith('/file/')) { const { real, st } = open(u.pathname.slice(6)); return bytes(real, st.size, 'application/pdf', rules, r.headers.get('range')); }
    const extra = /^\/(cmaps\/[\w-]+\.bcmap|wasm\/(?:jbig2|openjpeg|qcms_bg)\.wasm)$/.exec(u.pathname), part = PARTS[u.pathname] || (extra && [PDFJS + extra[1], u.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream']); if (!part) throw new Error('Unknown');
    return new Response(fs.readFileSync(path.join(__dirname, part[0])), { headers: { ...rules, 'content-type': part[1] + (part[1].startsWith('text/') ? '; charset=utf-8' : '') } });
  }
  function url(id, file, kind) {
    room(); let t = [...tokens].find(([, x]) => x.id === id && x.file === file)?.[0]; if (!t) { t = 'v' + crypto.randomBytes(16).toString('hex'); tokens.set(t, { id, file }); if (tokens.size > 40) tokens.delete(tokens.keys().next().value); }
    return kind === 'pdf' ? `${ROOM}://pdf/?${t}` : `${ROOM}://${t}/`;
  }
  const rest = () => { if (watching) fs.unwatchFile(watching); watching = ''; };
  return {
    // Watched by looking at it: an editor or an AI often replaces the file, which a watcher on the file itself loses.
    open(id, file) { const { real, st } = check(id, file), got = read(real, st); rest(); watching = real; fs.watchFile(real, { interval: 500, persistent: false }, (a, b) => { if (a.mtimeMs !== b.mtimeMs || a.size !== b.size) tell('view', { id, file, gone: !a.nlink }); }); return ['pdf', 'html'].includes(got.kind) ? { ...got, url: url(id, file, got.kind) } : got; },
    rest, where: (id, file) => check(id, file).real,
    // Its place in the folder of the work, when it is in there, and whether opening it would start something.
    about(id, file) { const real = check(id, file).real, rel = path.relative(fs.realpathSync.native(folder(id)), real), out = !rel || rel.startsWith('..') || path.isAbsolute(rel); return { name: path.basename(real), path: real, rel: out ? '' : rel, runs: RUNS.test(real) }; },
    // what: { file } or { page, n }. as: a type to turn a page or a Markdown file into. Without it a file is copied as it is.
    async save(win, id, what, as) {
      const pages = require('./pages'), at = what.file !== undefined ? check(id, what.file).real : '', text = as && at ? decode(fs.readFileSync(at)) : ''; if (as && at && KIND[ext(at)] !== 'md') throw new Error('Only pages can be saved as another type.'); if (as && !Object.hasOwn(pages.TYPES, as)) throw new Error('Unknown type of file.');
      const p = !as ? null : at ? pages.real([], { as, text, title: /^\s*#\s/.test(text) ? '' : path.parse(at).name }) : page(id, String(what.page), what.n); // the first heading of a Markdown file is its title
      const { app } = require('electron'), name = as ? pages.fileName(at ? path.parse(at).name : p.title, as) : path.basename(at), e = ext(name), { filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: pages.TYPES[e] || `${e.toUpperCase()} file`.trim(), extensions: [e || '*'] }] }); if (!filePath) return '';
      if (as) fs.writeFileSync(filePath, await pages.save(p, as, toPdf)); else if (path.resolve(filePath) !== path.resolve(at)) fs.copyFileSync(at, filePath); return filePath;
    },
  };
}
// Printed from a page that runs no scripts and loads nothing.
async function toPdf(html) {
  const { BrowserWindow } = require('electron'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-pdf-')), page = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'export' } });
  page.webContents.on('will-navigate', e => e.preventDefault()); page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  try { const f = path.join(tmp, 'page.html'); fs.writeFileSync(f, html); await page.loadFile(f); return await page.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: .7, bottom: .7, left: .75, right: .75 } }); } finally { page.destroy(); fs.rmSync(tmp, { recursive: true, force: true }); }
}
module.exports = { scheme, guard, create, toPdf, allowed, read, wordHtml, sheets, unzip, xml, PAGE_RULES };
