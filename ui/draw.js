// Turns pages of a PDF and slides of a PowerPoint file into pictures for an AI. Runs unseen in the closed room, see src/viewer.js: no network, no way to Plait.
import * as lib from './pdf.mjs';
lib.GlobalWorkerOptions.workerSrc = './pdf.worker.mjs';
window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 0); // an unseen window gets no frames, and pdf.js would wait for them
const LONG = 1568, sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return [c, g]; };
const out = c => ({ data: c.toDataURL('image/jpeg', .86).split(',')[1], mimeType: 'image/jpeg', w: c.width, h: c.height });
let doc;
async function pdf(url, n) {
  doc ||= await lib.getDocument({ url, cMapUrl: './cmaps/', cMapPacked: true, wasmUrl: './wasm/', isEvalSupported: false, disableAutoFetch: true }).promise;
  const page = await doc.getPage(n), v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: LONG / Math.max(v0.width, v0.height) }), [c] = sheet(v.width, v.height); await page.render({ canvas: c, viewport: v }).promise; page.cleanup(); return out(c);
}

/* A slide is put together from its own parts: words, pictures, pen marks, lines and arrows, each at its place. It is not as PowerPoint draws it, but it shows what belongs to what. */
const kids = (e, n) => [...(e?.children || [])].filter(x => x.localName === n), kid = (e, n) => kids(e, n)[0], deep = (e, n) => [...(e?.getElementsByTagNameNS('*', n) || [])], first = (e, n) => deep(e, n)[0], num = (e, a, d = 0) => { const v = parseFloat(e?.getAttribute(a)); return Number.isFinite(v) ? v : d; };
const read = s => new DOMParser().parseFromString(s || '<x/>', 'application/xml'), photo = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const space = e => { const x = e && (e.localName === 'xfrm' ? e : first(e, 'xfrm')), o = kid(x, 'off'), s = kid(x, 'ext'); return o && s ? { x: num(o, 'x'), y: num(o, 'y'), w: num(s, 'cx'), h: num(s, 'cy'), turn: num(x, 'rot') / 60000, fx: x.getAttribute('flipH') === '1', fy: x.getAttribute('flipV') === '1', cx: num(kid(x, 'chOff'), 'x'), cy: num(kid(x, 'chOff'), 'y'), cw: num(kid(x, 'chExt'), 'cx'), ch: num(kid(x, 'chExt'), 'cy') } : null; };
const hue = (e, d) => { const c = kid(e, 'solidFill')?.firstElementChild; return c?.localName === 'srgbClr' ? '#' + c.getAttribute('val') : c ? d : null; };
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', ref = (e, a) => e?.getAttributeNS(REL, a) || e?.getAttribute(a);
// s: { xml, layout, size: [w, h], parts }, or for Word { items: [{ x, y, w, h, xml, parts }], size }. parts: id -> { src }, { text } for a chart, or { text, xml, parts } for SmartArt, see office.js
async function slide(s) {
  const [W, H] = s.size, k = s.items ? Math.min(LONG / Math.max(W, H), 200 / 914400) : LONG / Math.max(W, H), [c, g] = sheet(W * k, H * k), top = first(read(s.xml), 'spTree'), model = deep(read(s.layout), 'sp'), lost = [];
  const ph = e => first(kid(e, 'nvSpPr'), 'ph'), from = e => { const p = ph(e); if (!p) return null; const t = p.getAttribute('type') || 'body', i = p.getAttribute('idx'), m = model.find(x => { const q = ph(x); return q && (i ? q.getAttribute('idx') === i : (q.getAttribute('type') || 'body').replace('ctrTitle', 'title') === t.replace('ctrTitle', 'title')); }); return space(m && kid(m, 'spPr')) || (/title/i.test(t) ? { x: W * .05, y: H * .04, w: W * .9, h: H * .16 } : { x: W * .05, y: H * .24, w: W * .9, h: H * .68 }); };
  const into = (b, t) => ({ ...b, x: t.x + b.x * t.sx, y: t.y + b.y * t.sy, w: b.w * t.sx, h: b.h * t.sy }), turned = (b, f) => { g.save(); g.translate((b.x + b.w / 2) * k, (b.y + b.h / 2) * k); g.rotate((b.turn || 0) * Math.PI / 180); g.scale(b.fx ? -1 : 1, b.fy ? -1 : 1); f(b.w * k, b.h * k); g.restore(); };
  function words(b, body) {
    const L = kids(body, 'p').map(p => ({ t: deep(p, 't').length || deep(p, 'br').length ? [...p.children].map(r => r.localName === 'br' ? '\n' : deep(r, 't').map(x => x.textContent).join('')).join('') : '', size: s.items ? num(first(first(p, 'rPr'), 'sz'), 'val', 22) / 2 : num(first(p, 'rPr'), 'sz', 0) / 100, in: num(kid(p, 'pPr'), 'lvl'), mid: kid(p, 'pPr')?.getAttribute('algn') === 'ctr' || first(kid(p, 'pPr'), 'jc')?.getAttribute('val') === 'center' })).filter(l => l.t.trim()); if (!L.length) return;
    const wide = Math.max(40, b.w * k - 12); let scale = 1, rows; const lay = () => { rows = []; for (const l of L) { const px = Math.max(11, (l.size || (b.h < H * .2 ? 28 : 20)) * 12700 * k * scale); g.font = `${px}px "Segoe UI",Arial,sans-serif`; for (const part of l.t.split('\n')) { let cur = ''; for (const w of part.split(/(?<=\s)/)) { if (cur && g.measureText(cur + w).width > wide - l.in * px) { rows.push([cur, px, l.in, l.mid]); cur = ''; } cur += w; } rows.push([cur, px, l.in, l.mid]); } } return rows.reduce((n, r) => n + r[1] * 1.22, 0); };
    while (lay() > Math.max(b.h * k, 20) * 1.05 && scale > .45) scale *= .88; const tall = lay(); let y = b.y * k + (kid(body, 'bodyPr')?.getAttribute('anchor') === 'ctr' ? Math.max(0, (b.h * k - tall) / 2) : 6); g.fillStyle = '#111'; g.textBaseline = 'top'; for (const [t, px, n, mid] of rows) { g.font = `${px}px "Segoe UI",Arial,sans-serif`; g.fillText(t, mid ? b.x * k + Math.max(0, (b.w * k - g.measureText(t).width) / 2) : b.x * k + 6 + n * px, y); y += px * 1.22; }
  }
  function form(b, e, line) {
    const pr = kid(e, 'spPr'), kind = first(pr, 'prstGeom')?.getAttribute('prst') || '', free = first(pr, 'custGeom'), ln = kid(pr, 'ln'), fill = kid(pr, 'noFill') ? null : hue(pr, '#dde6ee'), ink = kid(ln, 'noFill') ? null : hue(ln, '#333') || (line || (kid(e, 'style') && (kind || free)) ? '#333' : null);
    turned(b, (w, h) => {
      const at = (x, y) => [(x - .5) * w, (y - .5) * h]; g.strokeStyle = ink || '#333'; g.lineWidth = Math.max(1.5, num(ln, 'w', 12700) * k); g.fillStyle = fill || '#fff0'; g.beginPath();
      if (line || /^(line|straightConnector|bentConnector|curvedConnector)/.test(kind)) {
        const p = at(0, 0), q = at(1, 1), bent = /^(bent|curved)/.test(kind); g.moveTo(...p); if (bent) { g.lineTo(0, p[1]); g.lineTo(0, q[1]); } g.lineTo(...q); g.stroke();
        const tip = ([x, y], [u, v]) => { const r = Math.atan2(y - v, x - u), d = Math.max(12, g.lineWidth * 4); g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(x, y); g.lineTo(x - d * Math.cos(r - .45), y - d * Math.sin(r - .45)); g.lineTo(x - d * Math.cos(r + .45), y - d * Math.sin(r + .45)); g.fill(); }, has = n => { const t = kid(ln, n)?.getAttribute('type'); return t && t !== 'none'; }; // headEnd is where the line starts
        if (has('tailEnd')) tip(q, bent ? [0, q[1]] : p); if (has('headEnd')) tip(p, bent ? [0, p[1]] : q); return;
      }
      if (free) for (const path of deep(free, 'path')) { const pw = num(path, 'w') || b.w, hh = num(path, 'h') || b.h, pt = e => at(num(e, 'x') / pw, num(e, 'y') / hh); for (const s of path.children) { const P = deep(s, 'pt').map(pt); if (s.localName === 'moveTo' && P[0]) g.moveTo(...P[0]); else if (s.localName === 'lnTo' && P[0]) g.lineTo(...P[0]); else if (s.localName === 'cubicBezTo' && P[2]) g.bezierCurveTo(...P[0], ...P[1], ...P[2]); else if (s.localName === 'quadBezTo' && P[1]) g.quadraticCurveTo(...P[0], ...P[1]); else if (s.localName === 'close') g.closePath(); } }
      else if (/^(ellipse|oval|flowChartConnector)/.test(kind)) g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); else if (/Arrow$/.test(kind) && /^(right|left|up|down)Arrow$/.test(kind)) { const P = { right: [[0, .25], [.65, .25], [.65, 0], [1, .5], [.65, 1], [.65, .75], [0, .75]], left: [[1, .25], [.35, .25], [.35, 0], [0, .5], [.35, 1], [.35, .75], [1, .75]], down: [[.25, 0], [.25, .65], [0, .65], [.5, 1], [1, .65], [.75, .65], [.75, 0]], up: [[.25, 1], [.25, .35], [0, .35], [.5, 0], [1, .35], [.75, .35], [.75, 1]] }[kind.slice(0, -5)]; P.forEach((p, i) => i ? g.lineTo(...at(...p)) : g.moveTo(...at(...p))); g.closePath(); }
      else if (/^(chevron|homePlate|trapezoid|parallelogram|hexagon|leftRightArrow)$/.test(kind)) { const q = Math.min(.5, h / w / 2), P = { chevron: [[0, 0], [1 - q, 0], [1, .5], [1 - q, 1], [0, 1], [q, .5]], homePlate: [[0, 0], [1 - q, 0], [1, .5], [1 - q, 1], [0, 1]], trapezoid: [[.2, 0], [.8, 0], [1, 1], [0, 1]], parallelogram: [[.2, 0], [1, 0], [.8, 1], [0, 1]], hexagon: [[.2, 0], [.8, 0], [1, .5], [.8, 1], [.2, 1], [0, .5]], leftRightArrow: [[0, .5], [.2, 0], [.2, .25], [.8, .25], [.8, 0], [1, .5], [.8, 1], [.8, .75], [.2, .75], [.2, 1]] }[kind]; P.forEach((p, i) => i ? g.lineTo(...at(...p)) : g.moveTo(...at(...p))); g.closePath(); }
      else if (/^(circularArrow|leftCircularArrow|blockArc)$/.test(kind)) { // a bent arrow is drawn as its middle line with a tip: what counts is where it points
        const A = Object.fromEntries(deep(pr, 'gd').map(d => [d.getAttribute('name'), parseFloat((d.getAttribute('fmla') || '').replace('val ', ''))])), rad = v => v / 60000 * Math.PI / 180, arc = kind === 'blockArc', left = kind === 'leftCircularArrow', a = rad(arc ? A.adj1 ?? 10800000 : A.adj4 ?? 10800000), z = rad(arc ? A.adj2 ?? 0 : A.adj3 ?? (left ? 1142319 : 20457681)), R = Math.min(w, h) / 2 * .88; g.strokeStyle = fill || ink || '#333'; g.lineWidth = Math.max(4, R * .08); g.arc(0, 0, R, a, z, left); g.stroke(); if (arc) return;
        const x = R * Math.cos(z), y = R * Math.sin(z), r = z + (left ? -1 : 1) * Math.PI / 2, d = Math.max(14, R * .22); g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(x + d * Math.cos(r), y + d * Math.sin(r)); g.lineTo(x + d * .7 * Math.cos(r + 2), y + d * .7 * Math.sin(r + 2)); g.lineTo(x + d * .7 * Math.cos(r - 2), y + d * .7 * Math.sin(r - 2)); g.fill(); return;
      } else if (/^math/.test(kind)) { const t = { mathPlus: '+', mathMinus: '−', mathMultiply: '×', mathDivide: '÷', mathEqual: '=', mathNotEqual: '≠' }[kind]; g.fillStyle = '#333'; g.font = `${Math.max(14, Math.min(w, h))}px "Segoe UI",Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t || '?', 0, 0); return; }
      else if (/^(triangle|diamond)$/.test(kind)) { (kind === 'triangle' ? [[.5, 0], [1, 1], [0, 1]] : [[.5, 0], [1, .5], [.5, 1], [0, .5]]).forEach((p, i) => i ? g.lineTo(...at(...p)) : g.moveTo(...at(...p))); g.closePath(); } else g.rect(-w / 2, -h / 2, w, h);
      if (fill) g.fill(); if (ink) g.stroke();
    });
  }
  const label = (b, t) => { g.strokeStyle = '#999'; g.strokeRect(b.x * k, b.y * k, b.w * k, b.h * k); g.fillStyle = '#444'; g.font = '18px "Segoe UI",Arial'; g.textBaseline = 'top'; String(t).split('\n').slice(0, 40).forEach((l, i) => g.fillText(l, b.x * k + 8, b.y * k + 8 + i * 23, b.w * k - 16)); };
  async function put(e, t) {
    const n = e.localName;
    if (n === 'AlternateContent') { const choice = kid(e, 'Choice'), back = kid(e, 'Fallback'); for (const x of (back?.children.length ? back : choice)?.children || []) await put(x, t); return; } // pen marks of PowerPoint come with a picture of themselves
    if (n === 'grpSp' || n === 'wgp') { const b = space(kid(e, 'grpSpPr')); let u = t; if (b) { const p = into(b, t), sx = b.cw ? p.w / b.cw : t.sx, sy = b.ch ? p.h / b.ch : t.sy; u = { x: p.x - b.cx * sx, y: p.y - b.cy * sy, sx, sy, parts: t.parts, late: t.late }; } for (const x of e.children) await put(x, u); return; }
    if (n === 'wsp') { const o = space(kid(e, 'spPr')); if (o) { const b = into(o, t); form(b, e); words(b, first(e, 'txbxContent')); } return; }
    if (!['sp', 'pic', 'cxnSp', 'graphicFrame', 'contentPart'].includes(n)) return;
    const own = n === 'graphicFrame' || n === 'contentPart' ? space(kid(e, 'xfrm')) : space(kid(e, 'spPr')) || from(e); if (!own) return; const b = into(own, t);
    if (n === 'pic') {
      const P = t.parts || s.parts, id = ref(first(e, 'blip'), 'embed'), i = P[id]?.src && await photo(P[id].src); if (!i) { lost.push('a picture of a type that cannot be shown here'); return label(b, '(picture that cannot be shown)'); }
      const r = first(kid(e, 'blipFill'), 'srcRect'), l = num(r, 'l') / 1e5, u = num(r, 't') / 1e5, w = Math.max(.01, 1 - l - num(r, 'r') / 1e5), h = Math.max(.01, 1 - u - num(r, 'b') / 1e5); turned(b, (x, y) => g.drawImage(i, l * i.width, u * i.height, w * i.width, h * i.height, -x / 2, -y / 2, x, y));
    } else if (n === 'cxnSp') form(b, e, true);
    else if (n === 'sp') { const x = space(kid(e, 'txXfrm')); form(b, e); const say = () => words(x ? into(x, t) : b, kid(e, 'txBody')); if (t.late) t.late.push(say); else say(); } // SmartArt keeps a place of its own for the words
    else if (n === 'contentPart') lost.push('pen marks that cannot be shown here');
    else {
      const rows = deep(e, 'tr'), smart = s.parts[ref(first(e, 'relIds'), 'dm')], part = s.parts[ref(first(e, 'chart'), 'id')] || smart, own = kid(first(e, 'oleObj'), 'pic') || first(e, 'pic');
      if (rows.length) { const hh = b.h * k / rows.length, bw = b.w * k; rows.forEach((r, y) => { const C = kids(r, 'tc'); C.forEach((x, i) => { const q = { x: b.x + b.w * i / C.length, y: b.y + b.h * y / rows.length, w: b.w / C.length, h: b.h / rows.length }; g.strokeStyle = '#888'; g.strokeRect(q.x * k, q.y * k, bw / C.length, hh); words(q, kid(x, 'txBody')); }); }); }
      else if (part?.xml) await tree(part, b); else if (part?.text) label(b, part.text); else if (own) await put(own, t); else { lost.push('a diagram or embedded object'); label(b, '(diagram that cannot be shown)'); }
    }
  }
  // The finished drawing of SmartArt, in the box it has on the page. Its words come last, because its shapes often overlap.
  async function tree(p, b) { const late = []; for (const x of first(read(p.xml), 'spTree')?.children || []) await put(x, { x: b.x, y: b.y, sx: 1, sy: 1, parts: p.parts, late }); late.forEach(f => f()); }
  for (const i of s.items || []) { // what stands together in a Word file, each put into its own box
    const e = read(i.xml).documentElement, own = space(kid(e, e.localName === 'wgp' ? 'grpSpPr' : 'spPr')), sx = own?.w ? i.w / own.w : 1, sy = own?.h ? i.h / own.h : 1, t = { x: i.x - (own?.x || 0) * sx, y: i.y - (own?.y || 0) * sy, sx, sy, parts: i.parts };
    if (e.localName === 'wpc') for (const x of e.children) await put(x, { x: i.x, y: i.y, sx: 1, sy: 1, parts: i.parts }); else if (e.localName === 'spTree') await tree(i, i); else if (e.localName === 'pic' && !own) { const p = await photo(i.parts[ref(first(e, 'blip'), 'embed')]?.src || ''); if (p) g.drawImage(p, i.x * k, i.y * k, i.w * k, i.h * k); else lost.push('a picture of a type that cannot be shown here'); } else await put(e, t);
  }
  if (top) for (const e of top.children) await put(e, { x: 0, y: 0, sx: 1, sy: 1 });
  return { ...out(c), ...(lost.length && { lost: [...new Set(lost)] }) };
}
async function word(s) {
  const P = s.items; if (!P.length) throw new Error('nothing to draw');
  if (P.length === 1 && /^<pic/.test(P[0].xml)) { // one picture goes as it is, which keeps small writing readable
    const e = read(P[0].xml).documentElement, i = await photo(P[0].parts[ref(first(e, 'blip'), 'embed')]?.src || ''); if (!i) throw new Error('this type of picture cannot be shown');
    const r = first(e, 'srcRect'), l = num(r, 'l') / 1e5, u = num(r, 't') / 1e5, w = i.width * Math.max(.01, 1 - l - num(r, 'r') / 1e5), h = i.height * Math.max(.01, 1 - u - num(r, 'b') / 1e5), q = Math.min(1, LONG / Math.max(w, h)), [c, g] = sheet(w * q, h * q); g.drawImage(i, l * i.width, u * i.height, w, h, 0, 0, c.width, c.height); return out(c);
  }
  const pad = 9e4, x = Math.min(...P.map(i => i.x)) - pad, y = Math.min(...P.map(i => i.y)) - pad, size = [Math.max(...P.map(i => i.x + i.w)) - x + pad, Math.max(...P.map(i => i.y + i.h)) - y + pad];
  return slide({ xml: '', layout: '', size, parts: {}, items: P.map(i => ({ ...i, x: i.x - x, y: i.y - y })) });
}
window.draw = { pdf, slide, word };
document.title = 'ready';
