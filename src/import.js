// Reads the export files that claude.ai, chatgpt.com and Google Takeout (Gemini) give you. The file is not trusted: nothing in it is run, and nothing is unpacked to disk.
const fs = require('node:fs'), zlib = require('node:zlib'), crypto = require('node:crypto');
const MOST = 5e8, FULL = 0xffffffff, big = () => new Error('That file is too large to read.'), damaged = () => new Error('That zip file is damaged.');
const hash = x => crypto.createHash('sha256').update(String(x)).digest('hex'), safeId = x => /^[\w-]{1,100}$/.test(x) ? x : hash(x).slice(0, 32); // an id ends up in the page and in settings
const NONE = 'No Claude or ChatGPT chats were found in that file, and no Gemini chats. Plait needs the export you get from Claude or ChatGPT, or a Google Takeout of My Activity with Gemini Apps ticked. Choose the .zip as it came.';
const PAGE = /\.(?:json|html?)$/i, CHATS = /(?:^|\/)conversations(?:-\d+)?\.json$/i, GEM = /Gemini|\bBard\b/i;
const words = x => typeof x === 'string' ? x : '', list = x => Array.isArray(x) ? x : [];

/* ---------- what is in the file ---------- */
const bytes = (fd, size, pos, n) => { if (!(pos >= 0 && n >= 0 && pos + n <= size)) throw damaged(); const b = Buffer.alloc(n); for (let k = 0; k < n;) { const r = fs.readSync(fd, b, k, n - k, pos + k); if (!r) throw damaged(); k += r; } return b; };
function form(file) {
  const fd = fs.openSync(file, 'r'), b = Buffer.alloc(4); try { fs.readSync(fd, b, 0, 4, 0); } finally { fs.closeSync(fd); }
  return b[0] === 0x50 && b[1] === 0x4b ? 'zip' : b[0] === 0x1f && b[1] === 0x8b ? 'tgz' : /\.zip$/i.test(file) ? 'zip' : 'text';
}
// The table at the end of a zip. Archives over 4 GB keep the real numbers in extra fields (zip64).
function table(fd, size, most = 2e8) {
  const n = Math.min(size, 65557), end = bytes(fd, size, size - n, n), i = end.lastIndexOf(Buffer.from('PK\x05\x06')); if (i < 0 || i + 22 > n) throw damaged();
  let len = end.readUInt32LE(i + 12), start = end.readUInt32LE(i + 16);
  if (len === FULL || start === FULL || end.readUInt16LE(i + 10) === 0xffff) {
    const here = size - n + i - 20, loc = here >= 0 && bytes(fd, size, here, 20);
    if (loc && loc.readUInt32LE(0) === 0x07064b50) { const r = bytes(fd, size, Number(loc.readBigUInt64LE(8)), 56); if (r.readUInt32LE(0) !== 0x06064b50) throw damaged(); len = Number(r.readBigUInt64LE(40)); start = Number(r.readBigUInt64LE(48)); }
  }
  if (len > most) throw big(); const dir = bytes(fd, size, start, len), L = [];
  for (let p = 0; p + 46 <= dir.length && dir.readUInt32LE(p) === 0x02014b50;) {
    const long = dir.readUInt16LE(p + 28), extra = p + 46 + long, stop = Math.min(extra + dir.readUInt16LE(p + 30), dir.length);
    let packed = dir.readUInt32LE(p + 20), local = dir.readUInt32LE(p + 42);
    if (packed === FULL || local === FULL || dir.readUInt32LE(p + 24) === FULL) for (let q = extra; q + 4 <= stop; q += 4 + dir.readUInt16LE(q + 2)) {
      if (dir.readUInt16LE(q) !== 1) continue; let v = q + 4; const to = Math.min(v + dir.readUInt16LE(q + 2), stop), next = old => { if (old !== FULL || v + 8 > to) return old; v += 8; return Number(dir.readBigUInt64LE(v - 8)); };
      next(dir.readUInt32LE(p + 24)); packed = next(packed); local = next(local); // only the fields that did not fit are there, in this order
    }
    L.push({ name: dir.toString('utf8', p + 46, Math.min(extra, dir.length)), locked: !!(dir.readUInt16LE(p + 8) & 1), method: dir.readUInt16LE(p + 10), packed, local });
    p = extra + dir.readUInt16LE(p + 30) + dir.readUInt16LE(p + 32);
  }
  return L;
}
const zipNames = (file, most) => { const fd = fs.openSync(file, 'r'); try { return table(fd, fs.fstatSync(fd).size, most).map(e => e.name); } finally { fs.closeSync(fd); } };
// Takeout keeps the chats in <Takeout>/<My Activity>/<Gemini Apps>/<file>. The first, second and last names are translated. The product called Gemini, one folder higher, holds Gems.
const geminiFile = name => { const p = name.split('/'); return p.length >= 4 && GEM.test(p.at(-2)) && PAGE.test(p.at(-1)); };
// Whose chats a file holds, seen from its first part.
function look(name, head) {
  if (/\.html?$/i.test(name)) return head.includes('outer-cell') && /mdl-typography--title[^<>]{0,200}>[^<]{0,80}(?:Gemini|Bard)/i.test(head) ? 'gemini' : '';
  return /"chat_messages"\s{0,20}:/.test(head) ? 'claude' : /"mapping"\s{0,20}:\s{0,20}\{/.test(head) ? 'chatgpt' : /"(?:header|products)"\s{0,20}:\s{0,20}(?:\[\s{0,20})?"[^"]{0,80}(?:Gemini|Bard)/i.test(head) ? 'gemini' : '';
}
const first = L => L.map(e => [CHATS.test(e.name) ? 2 : geminiFile(e.name) ? 1 : 0, e]).sort((a, b) => b[0] - a[0]);
// Only files that hold chats are unpacked whole. For the others the first part is enough to see that. A problem in a file that only might hold chats is passed on, not thrown.
function* zipped(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size; let left = MOST, looked = 0;
    for (const [rank, e] of first(table(fd, size).filter(e => PAGE.test(e.name) && !e.locked))) {
      try {
        const h = bytes(fd, size, e.local, 30); if (h.readUInt32LE(0) !== 0x04034b50) throw damaged();
        const from = e.local + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), open = (n, most, part) => {
          if (n > MOST) throw big(); const raw = bytes(fd, size, from, n); if (e.method === 0) return raw; if (e.method !== 8) throw damaged();
          try { return zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, most), ...(part && { finishFlush: zlib.constants.Z_SYNC_FLUSH }) }); } catch (x) { throw x.code === 'ERR_BUFFER_TOO_LARGE' ? big() : damaged(); }
        };
        if (!rank) { if (looked > MOST) continue; const head = open(Math.min(e.packed, e.method ? 65536 : 3e5), 7e7, true); looked += head.length; if (!look(e.name, head.toString('latin1', 0, 1e6))) continue; }
        const text = open(e.packed, left); left -= text.length; if (left < 0) throw big(); yield { text: text.toString('utf8'), sure: rank === 2 };
      } catch (error) { if (rank === 2) throw error; yield { error }; }
    }
  } finally { fs.closeSync(fd); }
}
function* tar(b) {
  let long = '';
  for (let p = 0; p + 512 <= b.length && b[p];) {
    const z = b.subarray(p, p + 512), cut = (a, n) => { const s = z.subarray(a, a + n), i = s.indexOf(0); return s.toString('utf8', 0, i < 0 ? n : i); };
    const size = z[124] & 128 ? Number(z.readBigUInt64BE(128)) : parseInt(cut(124, 12).trim() || '0', 8), type = z[156], from = p + 512; if (!(size >= 0 && size <= Number.MAX_SAFE_INTEGER)) return; // a negative size would go round for ever
    p = from + Math.ceil(size / 512) * 512;
    if (type === 76 || type === 120) { const s = b.toString('utf8', Math.min(from, b.length), Math.min(from + size, from + 65536, b.length)); long = type === 76 ? s.split('\0')[0] : /(?:^|\n)\d+ path=([^\n]*)/.exec(s)?.[1] || long; continue; } // a long name comes in a record of its own
    if (type === 103) continue; const top = cut(257, 5) === 'ustar' && !z[262] ? cut(345, 155) : '', name = long || (top ? `${top}/` : '') + cut(0, 100); long = '';
    if (type === 48 || type === 0) yield { name, from, size };
  }
}
// shortcut: a .tgz is unpacked in memory in one piece, so one that holds more than 500 MB is refused, read it as a stream if people bring those
function* tarred(file) {
  const much = () => new Error('That .tgz file is too large to read. Ask Google for a .zip instead.'); if (fs.statSync(file).size > MOST) throw much();
  let b; try { b = zlib.gunzipSync(fs.readFileSync(file), { maxOutputLength: MOST }); } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? much() : new Error('That .tgz file is damaged.'); }
  for (const [rank, e] of first([...tar(b)].filter(e => PAGE.test(e.name) && e.from + e.size <= b.length))) { const raw = b.subarray(e.from, e.from + e.size); if (rank || look(e.name, raw.toString('latin1', 0, 1e6))) yield { text: raw.toString('utf8'), sure: rank === 2 }; }
}
function* texts(file) {
  const how = form(file); if (how === 'zip') return yield* zipped(file); if (how === 'tgz') return yield* tarred(file);
  if (fs.statSync(file).size > MOST) throw big(); yield { text: fs.readFileSync(file, 'utf8'), sure: true };
}

/* ---------- Claude and ChatGPT ---------- */
const ms = t => typeof t === 'number' ? Math.round(t * 1000) : Date.parse(t) || 0;
function claudeChat(c) {
  const m = c.chat_messages.filter(x => x && typeof x === 'object').map(x => ({ r: x.sender === 'human' ? 'you' : 'ai', at: ms(x.created_at), t: (words(x.text) || list(x.content).filter(b => b?.type === 'text').map(b => words(b.text)).join('\n\n')).trim() })).filter(x => x.t);
  return { id: `web:claude:${safeId(c.uuid)}`, ai: 'claude', t: words(c.name) || m[0]?.t || 'Untitled chat', created: ms(c.created_at), at: ms(c.updated_at) || m.at(-1)?.at || 0, m };
}
// ChatGPT keeps every edited version. The one you last saw runs from current_node up to the root.
function gptChat(c) {
  const m = [], seen = new Set(), node = id => Object.hasOwn(c.mapping, id) ? c.mapping[id] : null;
  for (let id = c.current_node; id && node(id) && !seen.has(id); id = node(id).parent) {
    seen.add(id); const x = node(id).message, role = x?.author?.role; if (!['user', 'assistant'].includes(role) || x.metadata?.is_visually_hidden_from_conversation || (x.recipient && x.recipient !== 'all')) continue;
    if (x.content?.content_type && !['text', 'multimodal_text'].includes(x.content.content_type)) continue;
    const t = list(x.content?.parts).filter(p => typeof p === 'string').join('\n').trim(); if (t) m.push({ r: role === 'user' ? 'you' : 'ai', at: ms(x.create_time), t });
  }
  m.reverse(); return { id: `web:chatgpt:${safeId(c.conversation_id || c.id)}`, ai: 'chatgpt', t: words(c.title) || m[0]?.t || 'Untitled chat', created: ms(c.create_time), at: ms(c.update_time) || m.at(-1)?.at || 0, m };
}

/* ---------- HTML to Markdown ---------- */
const NAMED = new Map(Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', times: '×', divide: '÷', deg: '°', plusmn: '±', euro: '€', pound: '£', rarr: '→', larr: '←', le: '≤', ge: '≥', ne: '≠' }));
const point = n => n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '\ufffd';
const decode = s => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,30}));/gi, (all, d, h, n) => n ? NAMED.get(n) ?? all : point(d ? +d : parseInt(h, 16))).replace(/[\u00a0\u202f]/g, ' ');
const GONE = new Set(['script', 'style', 'head', 'title', 'template', 'noscript', 'iframe', 'object', 'svg']);
const attr = (a, n) => { const x = new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(a.slice(0, 8000)); return x ? decode(x[1] ?? x[2] ?? x[3]).trim() : ''; };
const ends = (h, i) => { for (let q = 0, eq = false; i < h.length; i++) { const c = h.charCodeAt(i); if (q) { if (c === q) q = 0; } else if (c === 62) return i; else if (eq && (c === 34 || c === 39)) { q = c; eq = false; } else if (c > 32) eq = c === 61; } return -1; };
// Walks through once, from left to right, whatever is wrong with it: text(piece), tag(name, closing, attributes).
function scan(h, text, tag) {
  for (let p = 0; p < h.length;) {
    const i = h.indexOf('<', p); if (i < 0) return text(h.slice(p)); if (i > p) text(h.slice(p, i));
    const c = h.charCodeAt(i + 1), shut = c === 47, low = (shut ? h.charCodeAt(i + 2) : c) | 32;
    if (c === 33 || c === 63) { const long = h.startsWith('<!--', i), e = h.indexOf(long ? '-->' : '>', i + 2); if (e < 0) return; p = e + (long ? 3 : 1); continue; }
    if (!(low >= 97 && low <= 122)) { text('<'); p = i + 1; continue; }
    const e = ends(h, i + 1), at = i + (shut ? 2 : 1); if (e < 0) return text(h.slice(i));
    const name = /^[a-z][a-z0-9-]*/i.exec(h.slice(at, Math.min(e, at + 40)))[0].toLowerCase(); p = e + 1;
    if (!GONE.has(name)) { tag(name, shut, h.slice(at + name.length, e)); continue; }
    if (shut || h[e - 1] === '/') continue; const r = new RegExp(`</${name}`, 'gi'); r.lastIndex = p; const x = r.exec(h), z = x ? h.indexOf('>', x.index) : -1; if (z < 0) return; p = z + 1;
  }
}
const plain = h => { const out = []; scan(h, x => out.push(decode(x)), (n, shut) => { if (n === 'br' || (shut && ['p', 'div', 'li'].includes(n))) out.push('\n'); }); return out.join('').replace(/\r\n?/g, '\n').trim(); };

const DEEP = 12, INLINE = new Map(Object.entries({ b: 'b', strong: 'b', i: 'i', em: 'i', s: 's', del: 's', strike: 's' })), CODE = new Set(['code', 'kbd', 'samp', 'tt']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'tr', 'td', 'th', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'pre', 'figure', 'figcaption']);
const langOf = a => /\blang(?:uage)?-([\w+#-]{1,20})/.exec(attr(a, 'class'))?.[1] || '', ticks = s => (s.match(/`+/g) || []).reduce((n, x) => Math.max(n, x.length), 0);
const safeUrl = u => /^(?:https?:\/\/|mailto:)/i.test(u) && u.length < 2000 ? u.replace(/[\s()<>\\]/g, c => c < '\x80' ? '%' + c.charCodeAt(0).toString(16).padStart(2, '0') : encodeURIComponent(c)) : '';
// Text that would mean something in Markdown stays text.
const tame = s => s.replace(/<(?=[a-z/!?])|&(?=#?\w{1,31};)|`|\*(?=\S)/gi, '\\$&');
function markdown(html) {
  // boxes: the lists and quotes around this line. mark: what the next line starts with, pad: what later lines start with.
  const out = [], boxes = [], lists = [], quotes = [], on = { b: 0, i: 0, s: 0 }; let line = [], has = [], space = false, gap = -1, head = '', link = '', code = null, pre = null, lang = '', tab = null, cell = false, nest = 0;
  const lead = () => boxes.map(b => { const x = b.mark; b.mark = b.pad; b.used = true; return x; }).join('');
  const push = s => { if (gap >= 0 && out.length) out.push(boxes.slice(0, gap).map(b => b.pad).join('').trimEnd()); gap = -1; out.push((lead() + s).trimEnd()); };
  const rest = () => { if (!boxes.length || boxes.at(-1).used) gap = boxes.length; }; // an empty line comes first, but never between a list mark and its own text
  const close = n => { while (has.length > n) line.push(has.pop()[1]); };
  const flush = () => { if (cell) { space = true; return; } close(0); space = false; if (line.length) { push(head + line.join('')); line = []; } };
  // Bold, italic and links open just before a word and close just after one, as Markdown needs it.
  const put = (s, raw) => {
    const a = raw ? s : s.replace(/\s+/g, ' '), b = raw ? s : a.trim(); if (!raw && a[0] === ' ') space = true; if (!b) return;
    const want = [link && ['[', `](${link})`], on.b && ['**', '**'], on.i && ['*', '*'], on.s && ['~~', '~~']].filter(Boolean); let n = 0; while (n < has.length && n < want.length && has[n][1] === want[n][1]) n++;
    close(n); if (space && line.length) line.push(' '); space = !raw && a.length > 1 && a.endsWith(' '); for (const w of want.slice(n)) { line.push(w[0]); has.push(w); } line.push(b);
  };
  const say = s => put(link ? tame(s).replace(/[[\]]/g, '\\$&') : tame(s));
  const inline = s => { s = s.replace(/\s+/g, ' ').trim(); if (!s) return; const f = '`'.repeat(ticks(s) + 1), pad = s[0] === '`' || s.endsWith('`') ? ' ' : ''; put(f + pad + s + pad + f, true); };
  const endCode = () => { const s = code.join(''); code = null; inline(s); };
  const endPre = () => { const s = pre.join('').replace(/\r\n?/g, '\n').replace(/^\n/, '').trimEnd(); pre = null; if (cell) return inline(s); if (!s) return; flush(); rest(); const f = '`'.repeat(Math.max(3, ticks(s) + 1)); push(f + lang); for (const l of s.split('\n')) push(l); push(f); rest(); };
  const endCell = () => { if (!cell) return; close(0); tab.row.push(line.join('').replace(/\|/g, '\\|')); line = []; space = false; cell = false; };
  const endRow = () => { endCell(); if (tab.row) tab.rows.push(tab.row); tab.row = null; };
  const endTable = () => {
    endRow(); const L = tab.rows; tab = null; nest = 0; flush(); if (!L.length) return; const w = L.reduce((n, r) => Math.min(60, Math.max(n, r.length)), 1); rest();
    L.forEach((r, i) => { while (!i && r.length < w) r.push(''); push(`| ${r.slice(0, w).join(' | ')} |`); if (!i) push(`|${' --- |'.repeat(w)}`); }); rest();
  };
  scan(html, x => { const s = decode(x); if (pre) pre.push(s); else if (code) code.push(s); else say(s); }, (name, shut, a) => {
    const n = CODE.has(name) ? 'code' : name;
    if (pre) { if (n === 'pre' && shut) endPre(); else if (n === 'br') pre.push('\n'); else if (n === 'code' && !shut) lang ||= langOf(a); return; }
    if (code) { if (n === 'code' && shut) return endCode(); if (n === 'br') code.push(' '); if (!BLOCK.has(n)) return; endCode(); }
    if (n === 'code') { if (!shut) code = []; return; }
    if (n === 'pre') { if (!shut) { flush(); pre = []; lang = langOf(a); } return; }
    if (INLINE.has(n)) { const k = INLINE.get(n); on[k] = Math.max(0, on[k] + (shut ? -1 : 1)); return; }
    if (n === 'a') { link = shut ? '' : safeUrl(attr(a, 'href')); return; }
    if (n === 'img') { const t = attr(a, 'alt'); if (t) say(t); return; }
    if (n === 'sup') { if (!shut) put('^', true); return; }
    if (n === 'table') { if (!shut) { if (tab) nest++; else { flush(); rest(); tab = { rows: [], row: null }; } } else if (nest) nest--; else if (tab) endTable(); return; }
    if (n === 'tr' && tab && !nest) return endRow();
    if ((n === 'td' || n === 'th') && tab && !nest) { endCell(); if (!shut) { flush(); tab.row ||= []; cell = true; } return; }
    if (cell) { if (n === 'br' || BLOCK.has(n)) { space = true; if (n === 'li' && !shut) put('•'); space = true; } return; }
    if (n === 'br') { if (line.length) flush(); else rest(); return; }
    if (!BLOCK.has(n)) return;
    flush();
    if (n === 'p') rest();
    else if (/^h[1-6]$/.test(n)) { head = shut ? '' : `${'#'.repeat(+n[1])} `; rest(); }
    else if (n === 'hr') { rest(); push('---'); rest(); }
    else if (n === 'blockquote') {
      if (!shut) { rest(); quotes.push(boxes.length); if (boxes.length < DEEP) boxes.push({ mark: '> ', pad: '> ', used: false }); }
      else if (quotes.length) { boxes.length = Math.min(boxes.length, quotes.pop()); rest(); }
    } else if (n === 'ul' || n === 'ol') {
      if (!shut) { const s = attr(a, 'start'), from = n === 'ul' ? null : /^\d{1,8}$/.test(s) ? +s : 1; if (lists.length && (from === null || from === 1)) gap = -1; else rest(); lists.push({ n: from, base: boxes.length, any: false }); }
      else if (lists.length) { boxes.length = Math.min(boxes.length, lists.pop().base); rest(); }
    } else if (n === 'li') {
      if (!lists.length) { if (shut) return; rest(); lists.push({ n: null, base: boxes.length, any: false }); }
      const l = lists.at(-1); boxes.length = Math.min(boxes.length, l.base); if (shut) return; if (l.any) gap = -1; l.any = true;
      if (boxes.length < DEEP) { const mark = l.n === null ? '- ' : `${l.n++}. `; boxes.push({ mark, pad: ' '.repeat(mark.length), used: false }); }
    }
  });
  if (pre) endPre(); if (code) endCode(); if (tab) endTable(); flush(); return out.join('\n').trim();
}

/* ---------- Gemini, from Google Takeout ---------- */
// Google publishes no description of these files. What is here comes from real exports.
const PROMPT = /^(?:Prompted(?=\s|$)|Eingegebener Prompt ?:|Prompt saisi ?:|Has enviado la petición(?=\s|$)|Prompt inserito ?:)\s*/, OTHER = /^(?:Used (?:Gemini|Bard)|Visited |Opened |Selected preferred draft)/i;
const ID = /https:\/\/gemini\.google\.com\/(?:u\/\d+\/)?app\/(?:c\/)?([A-Za-z0-9_-]+)/, idOf = L => { for (const s of L) { const x = typeof s === 'string' && ID.exec(s); if (x) return x[1]; } return ''; }, PAUSE = 18e5;
// One question with its answer, or null for an entry that is not a chat, such as feedback.
function turn(title, id, at, a, more = '') {
  const told = PROMPT.test(title), q = title.replace(PROMPT, '').trim(); if (!told && (/^Gave feedback/i.test(title) || (!a && (OTHER.test(title) || !id)))) return null;
  return q || a || more ? { id, at, q, a, more } : null;
}
function record(r) {
  const files = [...list(r.attachedFiles), r.imageFile].slice(0, 50).map(f => words(typeof f === 'string' ? f : f?.name).split(/[\\/]/).pop().slice(0, 200)).filter(Boolean);
  return turn(words(r.title).replace(/[\u00a0\u202f]/g, ' '), idOf([r.titleUrl, ...list(r.details).flatMap(d => [d?.url, d?.name])]), typeof r.time === 'string' ? Date.parse(r.time) || 0 : 0, list(r.safeHtmlItem).map(x => markdown(words(x?.html))).filter(Boolean).join('\n\n'), files.length ? `Attached: ${files.join(', ')}` : '');
}
const ZONES = new Map(Object.entries({ UTC: 0, GMT: 0, WET: 0, WEST: 1, CET: 1, CEST: 2, MEZ: 1, MESZ: 2, EET: 2, EEST: 3, MSK: 3, EST: -5, EDT: -4, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7, AKST: -9, AKDT: -8, HST: -10, BRT: -3, ICT: 7, WIB: 7, SGT: 8, MYT: 8, HKT: 8, AWST: 8, JST: 9, KST: 9, AEST: 10, AEDT: 11, NZST: 12, NZDT: 13 })); // CST, IST and BST each mean several zones, so those use the zone of this computer
const bare = s => s.normalize('NFD').replace(/[\p{M}.]/gu, '').toLowerCase(); let months;
function month(w) {
  if (!months) { months = new Map; for (const l of ['en', 'en-GB', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'sv', 'da', 'nb', 'fi', 'tr', 'ru', 'uk', 'cs', 'ro', 'hu', 'id', 'ca']) for (const how of ['short', 'long']) { const f = new Intl.DateTimeFormat(l, { day: 'numeric', month: how, timeZone: 'UTC' }); for (let i = 0; i < 12; i++) { const k = bare(f.formatToParts(Date.UTC(2026, i, 9)).find(x => x.type === 'month')?.value || ''); if (k && !months.has(k)) months.set(k, i + 1); } } }
  return months.get(bare(w)) || 0;
}
// A date as people write it, in the languages above or in numbers. 0 when it cannot be read.
function dated(line) {
  const all = line.normalize('NFC'), z = /(?:GMT|UTC)\s?([+\-−])(\d{1,2}):?(\d{2})?/.exec(all), s = z ? all.replace(z[0], ' ') : all; let x, y, m, d;
  if ((x = /(\p{L}{3,12})\.?\s+(\d{1,2}),?\s+(\d{4})/u.exec(s))) [m, d, y] = [month(x[1]), +x[2], +x[3]];
  else if ((x = /(\d{1,2})\.?\s+(?:de\s+)?(\p{L}{3,12})\.?,?\s+(?:de\s+)?(\d{4})/u.exec(s))) [d, m, y] = [+x[1], month(x[2]), +x[3]];
  else if ((x = /(\d{1,2})\D{1,6}(\d{1,2})\D{1,6}(\d{4})/.exec(s))) { [d, m, y] = [+x[1], +x[2], +x[3]]; if (m > 12) [d, m] = [m, d]; }
  else if ((x = /(\d{4})\D{1,6}(\d{1,2})\D{1,6}(\d{1,2})/.exec(s))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = /(\d{4})\.?\s+(\p{L}{3,12})\.?\s+(\d{1,2})/u.exec(s))) [y, m, d] = [+x[1], month(x[2]), +x[3]];
  if (!x || !(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return 0;
  const left = s.replace(x[0], ' '), t = /(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/.exec(left); if (!t) return 0;
  const late = /\bPM\b|p\.\s?m|下午|午後|오후/i.test(left), early = /\bAM\b|a\.\s?m|上午|午前|오전/i.test(left), h = late && +t[1] < 12 ? +t[1] + 12 : early && +t[1] === 12 ? 0 : +t[1], at = [y, m - 1, d, h, +t[2], +(t[3] || 0)];
  const zone = z ? (z[1] === '+' ? 1 : -1) * (+z[2] + +(z[3] || 0) / 60) : ZONES.get(/\b([A-Z]{2,5})\s*$/.exec(left)?.[1]); return zone === undefined ? new Date(...at).getTime() : Date.UTC(...at) - zone * 36e5;
}
// The English form first. Google also writes a zone as GMT+08:00.
const STRICT = /^[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4},\s+\d{1,2}:\d{2}:\d{2}(?:\s+[AP]M)?(?:\s+[A-Z]{2,5}(?:[+-]\d{1,2}(?::?\d{2})?)?)?$/i, LOOSE = s => /\b(?:19|20)\d{2}(?!\d)/.test(s) && /\d{1,2}:\d{2}|\d{1,2}\.\d{2}\.\d{2}(?!\d)/.test(s);
// Cuts a cell at its date line: the question is above it, the answer below. The first line is never the date.
function parted(body) {
  const edge = /<(?:br|\/?p|\/?div|h[1-6]|ul|ol|pre|table|blockquote)\b[^>]{0,200}>/gi, give = (a, at, b) => ({ ask: body.slice(0, a), at, say: body.slice(b) }); let maybe = null, top = null;
  for (let p = 0, x = true; x;) {
    x = edge.exec(body); const to = x ? x.index : body.length, next = x && /^<br/i.test(x[0]) ? to + x[0].length : to;
    if (!top) top = give(to, 0, next);
    else if (to - p < 300) {
      const raw = body.slice(p, to), s = /\d{4}/.test(raw) ? plain(raw) : '';
      if (s && s.length <= 60) { if (STRICT.test(s)) return give(p, dated(s), next); if (!maybe?.at && LOOSE(s)) { const at = dated(s); if (at || !maybe) maybe = give(p, at, next); } }
    }
    p = next;
  }
  return maybe || top;
}
const CELL = '<div class="outer-cell', PART = '<div class="content-cell';
function cells(h, keep) {
  for (let i = h.indexOf(CELL); i >= 0;) {
    const next = h.indexOf(CELL, i + CELL.length), [top, ...more] = h.slice(i, next < 0 ? h.length : next).split(PART); i = next;
    const parts = more.map(s => { const e = s.indexOf('>'); return { is: s.slice(0, Math.max(0, e)), html: s.slice(e + 1) }; }), main = parts.find(x => x.is.includes('body-1') && !x.is.includes('text-right')), notes = parts.filter(x => x.is.includes('caption')).map(x => x.html.slice(0, 20000)).join(' ');
    if (!GEM.test(top.slice(0, 4000)) && !GEM.test(notes.split(/<br[^>]{0,40}>/i).slice(0, 2).join(' '))) continue; // the line under Products names the app
    if (!main) { keep(null); continue; } const { ask, at, say } = parted(main.html); keep(turn(plain(ask), idOf([decode(notes)]), at, markdown(say)));
  }
}
// Turns become chats by the id in their link. Without one, a pause of half an hour starts a new chat, and its first question gives the id, so the same export gives the same chats.
function geminiChats(T) {
  T.reverse(); let now = T.find(t => t.at)?.at || 0; for (const t of T) if (t.at) now = t.at; else t.at = now; // the newest came first
  T.sort((a, b) => a.at - b.at); const by = new Map, L = []; let loose = null;
  for (const t of T) { let c = t.id ? by.get(t.id) : loose && t.at - loose.at(-1).at < PAUSE ? loose : null; if (!c) { L.push(c = []); if (t.id) by.set(t.id, c); else loose = c; } c.push(t); }
  return L.map(c => {
    const f = c[0], m = c.flatMap(t => [{ r: 'you', at: t.at, t: [t.q, t.more].filter(Boolean).join('\n\n') }, { r: 'ai', at: t.at, t: t.a }]).filter(x => x.t);
    return { id: `web:gemini:${f.id ? safeId(f.id) : 'at-' + hash(`${Math.floor(f.at / 1000)} ${f.q.replace(/\s+/g, ' ')}`).slice(0, 24)}`, ai: 'gemini', t: c.find(t => t.q)?.q || m[0].t, created: f.at, at: c.at(-1).at, m };
  });
}

/* ---------- reading ---------- */
function chatsIn(text) {
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text, turns = [], out = { known: false, chats: [], skipped: 0 }, keep = x => { out.known = true; if (x) turns.push(x); else out.skipped++; };
  if (/^\s*</.test(t)) cells(t, keep);
  else {
    let J; try { J = JSON.parse(t); } catch { throw new Error('That file could not be read. Choose the export as it came: a .zip, .tgz, .html or .json file.'); }
    for (const c of Array.isArray(J) ? J : Array.isArray(J?.conversations) ? J.conversations : [J]) {
      if (!c || typeof c !== 'object') continue;
      const read = Array.isArray(c.chat_messages) && c.uuid ? claudeChat : c.mapping && typeof c.mapping === 'object' && (c.conversation_id || c.id) ? gptChat : null;
      if (read) { out.known = true; let x = null; try { x = read(c); } catch { /* one broken chat does not stop the others */ } if (x?.m.length) out.chats.push(x); else out.skipped++; }
      else if ([c.header, ...list(c.products)].some(x => GEM.test(words(x)))) keep(record(c));
    }
  }
  for (const c of geminiChats(turns)) out.chats.push(c); return out;
}
// The list also carries `skipped`: entries that hold no messages.
function readExport(file) {
  const out = []; let known = false, skipped = 0, broke = null;
  for (const { text, sure, error } of texts(file)) {
    if (error) { broke ||= error; skipped++; continue; }
    let r; try { r = chatsIn(text); } catch (e) { if (sure) throw e; broke ||= e; skipped++; continue; }
    known ||= r.known; skipped += r.skipped; for (const c of r.chats) out.push(c);
  }
  if (!known) throw broke || new Error(NONE);
  return Object.defineProperty(out, 'skipped', { value: skipped });
}
// Several files together. Of the same chat the newer copy stays.
function readExports(files) {
  const all = new Map, bad = []; let skipped = 0;
  for (const file of files) try { const L = readExport(file); skipped += L.skipped; for (const c of L) { const o = all.get(c.id); if (!o || c.at > o.at || (c.at === o.at && c.m.length > o.m.length)) all.set(c.id, c); } } catch (e) { bad.push({ file, error: e.code ? 'That file could not be opened.' : e.message }); }
  return { chats: [...all.values()], skipped, bad };
}
module.exports = { readExport, readExports, markdown, look, form, zipNames, tar, geminiFile };
