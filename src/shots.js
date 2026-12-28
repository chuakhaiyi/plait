// Pictures an AI took, made or showed. Each is kept as it was at that moment, because a screenshot is often written over by the next one.
// The window gets them through plait-pic://, which only our own page can ask, and never as a path.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { fileURLToPath } = require('node:url');
const SCHEME = 'plait-pic', MOST = 20e6, MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' };
const IS = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i, OWN = /^[\da-f]{24}\.(png|jpg|gif|webp|svg)$/;

// What a file really is, by its first bytes, and how large the picture is. null for anything else.
function sniff(b) {
  if (b.length < 24) return null; const at = (i, s) => b.toString('latin1', i, i + s.length) === s;
  if (at(0, '\x89PNG\r\n')) return { ext: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (at(0, 'GIF8')) return { ext: 'gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (at(0, 'RIFF') && at(8, 'WEBP')) { const k = b.toString('latin1', 12, 16), x = { ext: 'webp', w: 0, h: 0 }; if (b.length > 30) { if (k === 'VP8X') { x.w = b.readUIntLE(24, 3) + 1; x.h = b.readUIntLE(27, 3) + 1; } else if (k === 'VP8 ') { x.w = b.readUInt16LE(26) & 0x3fff; x.h = b.readUInt16LE(28) & 0x3fff; } else if (k === 'VP8L') { const n = b.readUInt32LE(21); x.w = (n & 0x3fff) + 1; x.h = (n >>> 14 & 0x3fff) + 1; } } return x; }
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let p = 2; p + 9 < b.length;) { if (b[p] !== 0xff) { p++; continue; } const m = b[p + 1]; if (m === 0xff) { p++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ext: 'jpg', w: b.readUInt16BE(p + 7), h: b.readUInt16BE(p + 5) }; if (m === 1 || (m >= 0xd0 && m <= 0xd8)) { p += 2; continue; } p += 2 + b.readUInt16BE(p + 2); }
    return { ext: 'jpg', w: 0, h: 0 };
  }
  const head = b.toString('utf8', 0, Math.min(b.length, 2000)), svg = /^\s*(?:<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!doctype[^>]*>\s*)*(<svg\b[^>]*>)/i.exec(head)?.[1]; if (!svg) return null;
  const n = k => Number(new RegExp(`\\s${k}\\s*=\\s*["']([\\d.]+)(?:px)?["']`, 'i').exec(svg)?.[1]) || 0, v = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(svg); return { ext: 'svg', w: Math.round(n('width') || +v?.[1] || 0), h: Math.round(n('height') || +v?.[2] || 0) };
}

// The local pictures a text shows, as they are written there: ![what](path).
const named = t => [...String(t || '').matchAll(/!\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^)\n<>"]+?))(?:\s+["'][^\n]*?["'])?\s*\)/g)].map(m => m[1] || m[2]).filter(h => /^(file:\/\/\/|[a-z]:[\\/])/i.test(h) || !/^([a-z][\w+.-]*:|#|\/\/)/i.test(h));
// How the page names such a picture: as in the text, without what a link adds.
const key = h => { let k = String(h).replace(/^plait-file\//, '').replace(/^file:\/\/\//i, ''); try { k = decodeURI(k); } catch { /* as written */ } return k.replace(/\\/g, '/'); };

// Pictures in what a tool gave back: MCP blocks as they are, and the wrapped ones of the Agent Client Protocol. A file it looked at counts too.
const pictures = L => (Array.isArray(L) ? L : []).filter(x => x?.type === 'image' && x.data).map(x => ({ data: x.data, mimeType: x.mimeType }));
const acpPictures = u => { const L = (Array.isArray(u.content) ? u.content : []).map(x => x?.content).filter(Boolean), own = pictures(L); return own.length ? own : [...L.filter(x => x.type === 'resource_link').map(x => String(x.uri || '')), ...(u.locations || []).map(l => String(l?.path || ''))].filter(f => /\.(png|jpe?g|gif|webp)$/i.test(f)).map(f => ({ path: f })); };

function createShots(dir) {
  const room = work => path.join(dir, crypto.createHash('sha1').update(String(work)).digest('hex').slice(0, 20));
  const read = f => { f = /^file:\/\//i.test(f) ? fileURLToPath(f) : String(f); if (!path.isAbsolute(f) || /^[\\/]{2}/.test(f)) return null; /* asking for a network address would already send the user's name there */ const st = fs.statSync(f, { throwIfNoEntry: false }); return st?.isFile() && st.size <= MOST ? fs.readFileSync(f) : null; };
  return {
    // x: { data, mimeType } as tools give it, or { path }. Gives { s: its name here, w, h }, or null when it is no picture.
    keep(work, x) {
      try {
        const b = x.path ? read(x.path) : typeof x.data === 'string' && x.data.length < MOST * 1.4 ? Buffer.from(x.data, 'base64') : null, is = b && sniff(b); if (!is || b.length > MOST) return null;
        const s = `${crypto.createHash('sha256').update(b).digest('hex').slice(0, 24)}.${is.ext}`, to = path.join(room(work), s); if (!fs.existsSync(to)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); }
        return { s, w: is.w, h: is.h };
      } catch { return null; } // a picture is a nicety, the answer is not
    },
    file(work, s) { if (!OWN.test(String(s))) throw new Error('Unknown picture.'); return path.join(room(work), s); },
    drop(work) { fs.rmSync(room(work), { recursive: true, force: true }); },
    wipe() { fs.rmSync(dir, { recursive: true, force: true }); },
  };
}

// find(work, { s, f }): the real path of a picture, or an error when this chat may not show it.
const serve = find => r => {
  try {
    const u = new URL(r.url), q = u.searchParams, s = q.get('s'), f = find(q.get('w') || '', s ? { s } : { f: q.get('f') || '' }), ext = path.extname(f).slice(1).toLowerCase(); if (!MIME[ext] || fs.statSync(f).size > MOST * 1.5) throw new Error('Not a picture');
    return new Response(fs.readFileSync(f), { headers: { 'content-type': MIME[ext], 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'cache-control': s ? 'max-age=31536000, immutable' : 'no-cache' } });
  } catch { return new Response('', { status: 404 }); }
};
module.exports = { pictures, acpPictures, SCHEME, IS, sniff, named, key, createShots, serve };
