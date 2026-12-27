// Reads the export files that claude.ai and chatgpt.com send you.
const fs = require('node:fs'), zlib = require('node:zlib'), crypto = require('node:crypto');
const MOST = 5e8, big = () => new Error('That file is too large to read.'), safeId = x => /^[\w-]{1,100}$/.test(x) ? x : crypto.createHash('sha256').update(String(x)).digest('hex').slice(0, 32); // an id ends up in the page and in settings

// Only the conversation files inside the zip are unpacked, and never to disk.
// shortcut: no zip64, so archives over 4 GB are refused, add it if someone has one
function* zipped(file) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, at = (pos, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); return b; };
  try {
    const n = Math.min(size, 65557), end = at(size - n, n), i = end.lastIndexOf(Buffer.from('PK\5\6')); if (i < 0) throw new Error('That zip file is damaged.');
    const start = end.readUInt32LE(i + 16); if (start === 0xffffffff) throw new Error('That zip file is too large.');
    if (start + end.readUInt32LE(i + 12) > size) throw new Error('That zip file is damaged.'); const dir = at(start, end.readUInt32LE(i + 12)); let left = MOST;
    for (let p = 0; p + 46 <= dir.length && dir.readUInt32LE(p) === 0x02014b50;) {
      const len = dir.readUInt16LE(p + 28), name = dir.toString('utf8', p + 46, p + 46 + len), method = dir.readUInt16LE(p + 10), packed = dir.readUInt32LE(p + 20), local = dir.readUInt32LE(p + 42);
      p += 46 + len + dir.readUInt16LE(p + 30) + dir.readUInt16LE(p + 32);
      if (!/(^|\/)conversations(-\d+)?\.json$/.test(name)) continue;
      if (local + packed > size) throw new Error('That zip file is damaged.'); const h = at(local, 30), raw = at(local + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), packed);
      let text; try { text = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? big() : new Error('That zip file is damaged.'); }
      left -= text.length; if (left < 0) throw big(); yield text.toString('utf8');
    }
  } finally { fs.closeSync(fd); }
}
const ms = t => typeof t === 'number' ? Math.round(t * 1000) : Date.parse(t) || 0;
const words = x => typeof x === 'string' ? x : '';

function claudeChat(c) {
  const m = c.chat_messages.map(x => ({ r: x.sender === 'human' ? 'you' : 'ai', at: ms(x.created_at), t: (words(x.text) || (x.content || []).filter(b => b.type === 'text').map(b => words(b.text)).join('\n\n')).trim() })).filter(x => x.t);
  return { id: `web:claude:${safeId(c.uuid)}`, ai: 'claude', t: words(c.name) || m[0]?.t || 'Untitled chat', created: ms(c.created_at), at: ms(c.updated_at) || m.at(-1)?.at || 0, m };
}
// ChatGPT keeps every edited version. The one you last saw runs from current_node up to the root.
function gptChat(c) {
  const m = [], seen = new Set();
  for (let id = c.current_node; id && c.mapping[id] && !seen.has(id); id = c.mapping[id].parent) {
    seen.add(id); const x = c.mapping[id].message, role = x?.author?.role; if (!['user', 'assistant'].includes(role) || x.metadata?.is_visually_hidden_from_conversation || (x.recipient && x.recipient !== 'all')) continue;
    if (x.content?.content_type && !['text', 'multimodal_text'].includes(x.content.content_type)) continue;
    const t = (x.content?.parts || []).filter(p => typeof p === 'string').join('\n').trim(); if (t) m.unshift({ r: role === 'user' ? 'you' : 'ai', at: ms(x.create_time), t });
  }
  return { id: `web:chatgpt:${safeId(c.conversation_id || c.id)}`, ai: 'chatgpt', t: words(c.title) || m[0]?.t || 'Untitled chat', created: ms(c.create_time), at: ms(c.update_time) || m.at(-1)?.at || 0, m };
}
function readExport(file) {
  const out = []; let known = false; if (!/\.zip$/i.test(file) && fs.statSync(file).size > MOST) throw big();
  for (const text of /\.zip$/i.test(file) ? zipped(file) : [fs.readFileSync(file, 'utf8')]) {
    let L; try { L = JSON.parse(text); } catch { throw new Error('That file could not be read.'); }
    for (const c of Array.isArray(L) ? L : []) {
      const x = Array.isArray(c?.chat_messages) && c.uuid ? claudeChat(c) : c?.mapping && (c.conversation_id || c.id) ? gptChat(c) : null;
      if (x) known = true; if (x?.m.length) out.push(x);
    }
  }
  if (!known) throw new Error('No Claude or ChatGPT conversations were found in that file.');
  return out;
}
module.exports = { readExport };
