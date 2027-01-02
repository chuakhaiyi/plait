// Word, PowerPoint and Excel files: a zip of XML. The one place in Plait that takes them apart, for the viewer, the memory of a space, the readers and the pictures an AI is shown.
// Nothing in a file is run or trusted: sizes are limited, and entities a file defines itself are never expanded.
const zlib = require('node:zlib'), path = require('node:path');
const MB = 1e6, decode = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);

/* ---------- zip and XML ---------- */
// get(name): a part of the file as bytes, or null. get.names: all there are.
// shortcut: no zip64, which only files over 4 GB need
function unzip(buf) {
  const bad = () => new Error('This file is damaged.'), end = buf.lastIndexOf(Buffer.from('PK\5\6')), all = new Map(); if (end < 0 || end + 20 > buf.length) throw bad(); let left = 100 * MB;
  for (let p = buf.readUInt32LE(end + 16); p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50;) { const n = buf.readUInt16LE(p + 28); all.set(buf.toString('utf8', p + 46, p + 46 + n), { how: buf.readUInt16LE(p + 10), size: buf.readUInt32LE(p + 20), at: buf.readUInt32LE(p + 42) }); p += 46 + n + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32); }
  const get = name => {
    const f = all.get(name); if (!f) return null; if (f.at + 30 > buf.length) throw bad(); const from = f.at + 30 + buf.readUInt16LE(f.at + 26) + buf.readUInt16LE(f.at + 28), raw = buf.subarray(from, from + f.size); let out;
    try { out = f.how === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? new Error('This file is too large to show here.') : bad(); }
    left -= out.length; return out;
  };
  get.names = [...all.keys()]; return get;
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), bare = s => s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(0x10ffff, parseInt(h || d, h ? 16 : 10))));
// Elements as { n: name without prefix, a: attributes, k: children }.
function xml(s) {
  const top = { n: '', a: {}, k: [] }, up = [top];
  for (const [, text, shut, name, attrs, self] of s.matchAll(/([^<]+)|<(?:[?!][^>]*|(\/)?([\w:.-]+)([^>]*?)(\/)?)>/g)) {
    if (text !== undefined) up.at(-1).k.push(bare(text)); else if (shut) { if (up.length > 1) up.pop(); } else if (name) { const e = { n: name.split(':').pop(), a: {}, k: [] }; for (const [, k, , v] of (attrs || '').matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) e.a[k.split(':').pop()] = bare(v); up.at(-1).k.push(e); if (!self) up.push(e); if (up.length > 400) throw new Error('This file is damaged.'); }
  }
  return top;
}
const kid = (e, ...names) => names.reduce((x, n) => x?.k.find(c => c.n === n), e), kids = (e, n) => (e?.k || []).filter(c => c.n === n), deep = (e, n, out = []) => { for (const c of e?.k || []) if (typeof c === 'object') { if (c.n === n) out.push(c); deep(c, n, out); } return out; };
const num = (e, a) => Number(e?.a[a]) || 0, flat = s => s.replace(/\s+/g, ' ').trim(), part = (get, f) => { const b = f && get(f); return b ? xml(decode(b)) : null; };
const back = e => typeof e === 'string' ? esc(e) : `<${e.n}${Object.entries(e.a).filter(([k]) => /^[a-z_][\w.-]*$/i.test(k) && k !== 'xmlns').map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${e.k.map(back).join('')}</${e.n}>`;
// What a part of the file points to: id -> { type, to: the full name of another part, url: an address outside the file }.
const links = (get, f) => new Map(deep(part(get, path.posix.join(path.posix.dirname(f), '_rels', path.posix.basename(f) + '.rels')), 'Relationship').map(({ a }) => { const to = a.Target || '', out = a.TargetMode === 'External'; return [a.Id, { type: (a.Type || '').split('/').pop(), to: out ? '' : to[0] === '/' ? to.slice(1) : path.posix.join(path.posix.dirname(f), to), url: out ? to : '' }]; }));

/* ---------- what is text in truth: charts, tables, diagrams ---------- */
// The numbers behind a chart. '' when they are not in the file.
function chart(x) {
  const vals = e => deep(e, 'pt').sort((a, b) => num(a, 'idx') - num(b, 'idx')).map(q => kid(q, 'v')?.k.join('') || ''), S = deep(x, 'ser').map(s => { const c = vals(kid(s, 'cat') || kid(s, 'xVal')), v = vals(kid(s, 'val') || kid(s, 'yVal')); return v.length ? `${vals(kid(s, 'tx')).join(' ') || 'Values'}: ${v.map((n, i) => `${c[i] ?? i + 1} = ${n}`).join(', ')}` : ''; }).filter(Boolean);
  const kind = (deep(x, 'plotArea')[0]?.k || []).filter(e => /Chart$/.test(e.n || '')).map(e => e.n).join(', '), name = L => flat(deep(L, 't').map(t => t.k.join('')).join('')), title = name(kid(deep(x, 'chart')[0], 'title')), axes = ['catAx', 'dateAx', 'valAx'].flatMap(n => deep(x, n)).map(a => name(kid(a, 'title'))).filter(Boolean);
  return S.length ? `(Chart, ${kind}${title ? `, "${title}"` : ''}${axes.length ? `, axes: ${axes.join(', ')}` : ''}. ${S.join('; ')})` : '';
}
// SmartArt. Its words and what stands under what are in one part, the finished drawing in another. Gives { text, draw: the name of that other part, or '' }.
function diagram(get, rel, ids) {
  const x = part(get, rel.get(ids.a.dm)?.to), P = new Map(deep(x, 'pt').map(p => [p.a.modelId, p])), under = new Map(), seen = new Set(); if (!x) return { text: '', draw: '' };
  for (const c of deep(x, 'cxn').filter(c => (c.a.type || 'parOf') === 'parOf').sort((a, b) => num(a, 'srcOrd') - num(b, 'srcOrd'))) under.set(c.a.srcId, [...(under.get(c.a.srcId) || []), c.a.destId]);
  const tell = id => { if (seen.has(id)) return ''; seen.add(id); const t = flat(deep(kid(P.get(id), 't'), 'p').map(p => deep(p, 't').map(y => y.k.join('')).join('')).join(' ')), L = (under.get(id) || []).map(tell).filter(Boolean); return L.length ? t ? `${t} [${L.join('; ')}]` : L.join('; ') : t; };
  const top = [...P.values()].find(p => p.a.type === 'doc'), kind = (kid(top, 'prSet')?.a.loTypeId || '').split(/[/#]/).pop(), text = tell(top?.a.modelId), own = rel.get(deep(x, 'dataModelExt')[0]?.a.relId)?.to || (L => L.length === 1 ? L[0].to : '')([...rel.values()].filter(r => r.type === 'diagramDrawing'));
  return { text: text && `(Diagram${kind ? `, ${kind}` : ''}: ${text})`, draw: own && get.names.includes(own) ? own : '' };
}
const row = cells => `| ${cells.map(c => c.replace(/\|/g, '/')).join(' | ')} |`;

/* ---------- PowerPoint ---------- */
// Slides in the order they are shown. Gives { text, unit, of, pages: the slides whose text leaves something out, get, list }.
function slides(buf) {
  const get = unzip(buf), main = 'ppt/presentation.xml', book = get(main), rel = links(get, main), size = part(get, main), order = book ? [...decode(book).matchAll(/<(?:\w+:)?sldId\b[^>]*?\s\w+:id="([^"]+)"/g)].map(m => rel.get(m[1])?.to).filter(f => get.names.includes(f)) : [];
  const files = order.length ? order : get.names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  const list = files.map(f => ({ f, x: part(get, f), rel: links(get, f) })), pics = s => new Set([...s.rel.values()].filter(r => r.type === 'image').map(r => r.to)), uses = new Map(); for (const s of list) for (const m of pics(s)) uses.set(m, (uses.get(m) || 0) + 1); const often = Math.max(4, list.length * .6); // on nearly every slide: the design, not the content
  for (const s of list) {
    const L = []; let shapes = 0; s.look = [...pics(s)].some(m => uses.get(m) < often);
    const walk = e => { for (const c of e.k) { if (typeof c !== 'object') continue;
      if (c.n === 'p') { const t = []; const say = y => { for (const z of y.k) if (typeof z === 'object') { if (z.n === 't') t.push(z.k.join('')); else if (z.n === 'br') t.push(' '); else if (z.n !== 'Fallback') say(z); } }; say(c); const l = flat(t.join('')); if (l) L.push(l); }
      else if (c.n === 'tbl') L.push(...kids(c, 'tr').map(r => row(kids(r, 'tc').map(x => flat(deep(x, 'p').map(p => deep(p, 't').map(t => t.k.join('')).join('')).join(' '))))));
      else if (c.n === 'chart') { const t = chart(part(get, s.rel.get(c.a.id)?.to)); if (t) L.push(t); else s.look = true; }
      else if (c.n === 'relIds') { const d = diagram(get, s.rel, c); if (d.text) L.push(d.text); if (d.draw || !d.text) s.look = true; }
      else if (c.n === 'AlternateContent') { if (deep(kid(c, 'Choice'), 'contentPart').length) s.look = true; walk(kid(c, 'Choice') || kid(c, 'Fallback') || { k: [] }); }
      else { if (['contentPart', 'cxnSp', 'custGeom', 'oleObj'].includes(c.n)) s.look = true; if (c.n === 'prstGeom' && c.a.prst !== 'rect' && ++shapes > 2) s.look = true; walk(c); } } };
    walk(s.x || { k: [] }); s.t = L;
    // What the speaker wrote under the slide. The box for it holds the words, the others only a small copy of the slide and its number.
    const own = deep(part(get, [...s.rel.values()].find(r => r.type === 'notesSlide')?.to), 'sp').filter(x => deep(x, 'ph')[0]?.a.type === 'body'), said = own.flatMap(x => deep(x, 'p')).map(p => flat(deep(p, 't').map(t => t.k.join('')).join(''))).filter(Boolean); s.said = said.length ? `(Speaker notes: ${said.join(' / ')})` : '';
  }
  return { get, list, size: [num(deep(size, 'sldSz')[0], 'cx') || 12192000, num(deep(size, 'sldSz')[0], 'cy') || 6858000], unit: 'slide', of: list.length, pages: list.flatMap((s, i) => s.look ? [i + 1] : []), text: list.map(({ t, said }, i) => `# Slide ${i + 1}${t[0] ? ': ' + t[0] : ''}\n${[...t.slice(1), said].filter(Boolean).join('\n')}`).join('\n') };
}

/* ---------- Word ---------- */
// One paragraph a line, headings with #. A Word file has no pages of its own, so its pictures are counted instead: "# Picture n" stands where a picture stands.
// Gives { text, unit, of, pages, get, rel, items: for each picture [{ x, y, w, h, node, from }] }. count: false leaves the numbers out, for reading without looking.
const BOX = ['sdt', 'sdtContent', 'ins', 'customXml', 'smartTag']; // a form field or a tracked change around the content
function word(buf, count = true) {
  const get = unzip(buf), main = 'word/document.xml', top = part(get, main), rel = links(get, main), items = []; if (!top) throw new Error('This is not a Word document.');
  const to = id => rel.get(id)?.to, uses = new Map(); for (const b of [...deep(top, 'blip').map(x => x.a.embed), ...deep(top, 'imagedata').map(x => x.a.id)]) uses.set(to(b), (uses.get(to(b)) || 0) + 1);
  const show = (L, name) => { items.push(L); name = flat(name || '').slice(0, 200); return count ? `# Picture ${items.length}${name ? ` (${name})` : ''}` : name && `(Picture: ${name})`; };
  // One drawing: where it stands, how large it is, and whether it holds more than words in a box.
  const one = (d, ink) => {
    const box = d.k.find(c => c.n === 'inline' || c.n === 'anchor'), g = deep(box, 'graphicData')[0]?.k.find(c => typeof c === 'object'), at = n => Number(deep(kid(box, n), 'posOffset')[0]?.k[0]) || 0, still = box?.n === 'inline'; if (!g) return null;
    const pics = deep(box, 'blip').length, shapes = [...(g.n === 'wsp' ? [g] : []), ...deep(g, 'wsp')], plain = s => deep(s, 'txbxContent').length || /^(rect|roundRect|line)$/.test(deep(s, 'prstGeom')[0]?.a.prst || ''), w = num(kid(box, 'extent'), 'cx'), h = num(kid(box, 'extent'), 'cy'), free = deep(g, 'custGeom').length;
    const smart = g.n === 'relIds' ? diagram(get, rel, g) : null, text = g.n === 'chart' ? chart(part(get, to(g.a.id))) : smart?.text || '', drawing = smart?.draw && deep(part(get, smart.draw), 'spTree')[0];
    return { x: still ? 0 : at('positionH'), y: still ? 0 : at('positionV'), w, h, node: drawing || g, ...(drawing && { from: smart.draw }), text, name: kid(box, 'docPr')?.a.descr || '', shapes: shapes.length, draws: ink || free || drawing ? 2 : shapes.filter(s => !plain(s)).length, pics, tiny: !ink && !free && !drawing && w * h < 3e11, often: pics === 1 && uses.get(to(deep(box, 'blip')[0].a.embed)) > 3, odd: !pics && !shapes.length && !text && !drawing };
  };
  // The older way of placing pictures, also the look of an embedded object such as an equation.
  const old = p => { const i = deep(p, 'imagedata')[0], style = Object.fromEntries(String(deep(p, 'shape')[0]?.a.style || '').split(';').map(x => x.split(':').map(y => y.trim()))), pt = v => parseFloat(v) * (/in$/.test(v) ? 914400 : 12700) || 0, w = pt(style.width), h = pt(style.height), object = deep(p, 'OLEObject')[0]?.a.ProgID || ''; return i && { x: 0, y: 0, w: w || 3e6, h: h || 2e6, node: { n: 'pic', a: {}, k: [{ n: 'blip', a: { embed: i.a.id }, k: [] }] }, name: i.a.title || object, draws: 0, shapes: 0, pics: 1, small: object, tiny: w * h > 0 && w * h < 3e11, often: uses.get(to(i.a.id)) > 3 }; };
  function para(p) {
    const D = [], boxes = []; let t = '';
    const walk = (L, ink) => { for (const c of L) { if (typeof c !== 'object' || c.n === 'del' || c.n === 'pPr' || c.n === 'rPr') continue;
      if (c.n === 't') t += c.k.join(''); else if (c.n === 'tab' || c.n === 'br' || c.n === 'cr') t += ' ';
      else if (c.n === 'AlternateContent') { const a = kid(c, 'Choice'), b = kid(c, 'Fallback'), pen = deep(a, 'contentPart').length && !deep(a, 'wsp').length; walk((pen ? b : a || b)?.k || [], !!pen); } // pen marks come with a picture of themselves
      else if (c.n === 'drawing') { const d = one(c, ink); if (d) D.push(d); boxes.push(...deep(c, 'txbxContent')); }
      else if (c.n === 'pict' || c.n === 'object') { const d = old(c); if (d?.small && d.tiny) t += /equation/i.test(d.small) ? ' (an old equation that is only a tiny picture) ' : ''; else if (d) D.push(d); boxes.push(...deep(c, 'txbxContent')); } else walk(c.k, ink); } };
    walk(p.k, false); t = flat(t); const st = kid(p, 'pPr'), style = kid(st, 'pStyle')?.a.val || '', lv = /^(?:heading|berschrift|Titre|Ttulo)\s?(\d)/i.exec(style)?.[1] || (style === 'Title' ? 1 : kid(st, 'outlineLvl') ? num(kid(st, 'outlineLvl'), 'val') + 1 : 0), out = [t && lv && lv < 7 ? `${/^(Page|Slide|Picture) \d/.test(t) ? '#' : ''}${'#'.repeat(lv)} ${t}` : t];
    for (const b of boxes) out.push(...blocks(b.k)); for (const d of D) if (d.text) out.push(d.text); else if (d.odd) out.push(show([], 'a diagram or object that cannot be shown')); // named, so that the user hears of it
    const L = D.filter(d => d.node && !d.odd && (d.from || !d.text)), sketch = L.length > 1 && L.some(d => d.draws); // an arrow among boxes and words makes a sketch of them all
    if (sketch) out.push(show(L, L.map(d => d.name).filter(Boolean).join('; '))); else for (const d of L) if ((d.pics || d.draws > 1 || (d.draws && d.shapes > 1)) && !d.tiny && !d.often) out.push(show([{ ...d, x: 0, y: 0 }], d.name));
    return out.filter(Boolean);
  }
  const inside = (e, n) => e.k.flatMap(c => c.n === n ? [c] : BOX.includes(c.n) ? inside(c, n) : []);
  const table = t => inside(t, 'tr').flatMap(r => { const after = [], cells = inside(r, 'tc').map(c => blocks(c.k).filter(l => !/^# Picture \d/.test(l) || (after.push(l), false)).join(' ')); return [row(cells), ...after]; });
  const blocks = L => (L || []).flatMap(e => typeof e !== 'object' ? [] : e.n === 'p' ? para(e) : e.n === 'tbl' ? table(e) : BOX.includes(e.n) ? blocks(e.k) : []);
  const text = blocks(deep(top, 'body')[0]?.k).join('\n'); return { text, unit: count && items.length ? 'picture' : 'paragraph', of: items.length, pages: items.map((_, i) => i + 1), items, get, rel };
}
const read = (file, buf, count) => /\.docx$/i.test(file) ? word(buf, count) : slides(buf);

/* ---------- what ui/draw.js needs to draw one of them ---------- */
const KNOWN = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' }, ext = f => path.extname(f || '').slice(1).toLowerCase(), src = (type, b) => `data:${type};base64,${b.toString('base64')}`;
// Gives n => { xml or items, size, layout, parts: { id: { src } or { text } or { xml, parts } or { old: a name old-pictures.js can turn into a picture } } }.
function scenes(file, buf) {
  const doc = read(file, buf), { get } = doc; let left = 60 * MB;
  const text = f => { const b = f && get(f); return b ? decode(b) : ''; }, photo = f => { const t = KNOWN[ext(f)], b = t && get(f); return !t ? { old: f } : b && (left -= b.length) > 0 ? { src: src(t, b) } : {}; };
  const parts = (x, rel) => { const P = {}; for (const b of [...deep(x, 'blip'), ...deep(x, 'imagedata')]) { const id = b.a.embed || b.a.id; if (id && rel.has(id)) P[id] ||= photo(rel.get(id).to); } return P; };
  if (doc.items) return n => ({ parts: {}, items: (doc.items[n - 1] || []).map(({ x, y, w, h, node, from }) => ({ x, y, w, h, xml: back(node), parts: parts({ k: [node] }, from ? links(get, from) : doc.rel) })) });
  return n => {
    const s = doc.list[n - 1]; if (!s) throw new Error('There is no such slide.'); const P = parts(s.x, s.rel);
    for (const c of deep(s.x, 'chart')) if (c.a.id) P[c.a.id] = { text: chart(part(get, s.rel.get(c.a.id)?.to)) };
    for (const r of deep(s.x, 'relIds')) { const d = diagram(get, s.rel, r); P[r.a.dm] = { text: d.text, ...(d.draw && { xml: text(d.draw), parts: parts(part(get, d.draw), links(get, d.draw)) }) }; }
    return { xml: text(s.f), layout: text([...s.rel.values()].find(r => r.type === 'slideLayout')?.to), size: doc.size, parts: P };
  };
}
module.exports = { unzip, xml, links, kid, kids, deep, esc, bare, decode, part, chart, diagram, word, slides, read, scenes, ext, src };
