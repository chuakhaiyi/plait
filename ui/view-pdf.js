// Draws one PDF inside the closed room, see src/viewer.js. The buttons are in viewer.js: it calls `pdf`, and hears back through the console.
import * as lib from './pdf.mjs';
lib.GlobalWorkerOptions.workerSrc = './pdf.worker.mjs';
let jump = 'Go to another page'; // viewer.js gives it in the language of the app
const tell = x => console.log('plait:' + JSON.stringify(x)), box = document.body, root = document.documentElement, UNIT = 96 / 72;
let doc, pages = [], fit = 1, zoom = 1, here = 0;

const wide = () => box.clientWidth - 36, scale = () => fit * zoom;
function size() { const w = Math.max(...pages.slice(0, 40).map(p => p.w), 1); fit = Math.min(wide() / w, 1.6 * UNIT); root.style.setProperty('--k', scale()); }
const say = () => tell({ page: here + 1, of: pages.length, zoom: Math.round(scale() / UNIT * 100), wide: zoom === 1 });
function shape(p, page) { p.page = page; const v = page.getViewport({ scale: 1 }); if (v.width !== p.w || v.height !== p.h) { p.w = v.width; p.h = v.height; p.el.style.setProperty('--w', p.w); p.el.style.setProperty('--h', p.h); } }

// Only pages near the screen are drawn. One that is far away gives its picture back.
const near = new IntersectionObserver(L => { for (const x of L) { const p = pages[x.target.dataset.n]; p.near = x.isIntersecting; if (p.near) paint(p); else clear(p); } }, { root: box, rootMargin: '900px 0px' });
function clear(p) { p.job?.cancel(); p.job = null; p.at = 0; p.el.replaceChildren(); p.layer = null; }
async function paint(p) {
  const k = scale(); if (p.at === k) return; p.at = k; p.job?.cancel();
  try {
    if (!p.page) shape(p, await doc.getPage(p.n + 1)); if (!p.near || p.at !== k) return;
    let sharp = k * devicePixelRatio; sharp = Math.min(sharp, Math.sqrt(1.6e7 / (p.w * p.h))); const v = p.page.getViewport({ scale: sharp }), c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
    p.job = p.page.render({ canvas: c, viewport: v }); await p.job.promise; if (!p.near || p.at !== k) return; p.job = null;
    const old = p.el.querySelector('canvas'); if (old) return old.replaceWith(c); p.el.prepend(c); await layer(p); await links(p); tell({ drawn: p.n + 1 });
  } catch (e) { if (e.name !== 'RenderingCancelledException') tell({ error: e.message }); }
}
function layer(p) {
  return p.layer ||= (async () => {
    if (!p.page) shape(p, await doc.getPage(p.n + 1)); const el = document.createElement('div'); el.className = 'tx'; p.el.append(el);
    const t = new lib.TextLayer({ textContentSource: await p.page.getTextContent(), container: el, viewport: p.page.getViewport({ scale: 1 }) }); await t.render(); return t;
  })();
}
async function links(p) {
  const v = p.page.getViewport({ scale: 1 }); for (const a of await p.page.getAnnotations()) {
    if (a.subtype !== 'Link' || !(a.url || a.dest)) continue; const [x1, y1] = v.convertToViewportPoint(a.rect[0], a.rect[1]), [x2, y2] = v.convertToViewportPoint(a.rect[2], a.rect[3]), e = document.createElement('a'); const pc = (n, of) => n / of * 100 + '%';
    Object.assign(e.style, { left: pc(Math.min(x1, x2), p.w), top: pc(Math.min(y1, y2), p.h), width: pc(Math.abs(x2 - x1), p.w), height: pc(Math.abs(y2 - y1), p.h) });
    if (a.url) { e.href = a.url; e.target = '_blank'; e.setAttribute('aria-label', a.url); } else { e.href = '#'; e.className = 'jump'; e.setAttribute('aria-label', jump); e.onclick = async ev => { ev.preventDefault(); const d = typeof a.dest === 'string' ? await doc.getDestination(a.dest) : a.dest; if (d) window.pdf.go((typeof d[0] === 'number' ? d[0] : await doc.getPageIndex(d[0])) + 1); }; }
    p.el.append(e);
  }
}
const mid = () => box.scrollTop + box.clientHeight / 3;
box.addEventListener('scroll', () => { const y = mid(); let i = pages.findIndex(p => p.el.offsetTop + p.el.offsetHeight + 14 > y); if (i < 0) i = pages.length - 1; if (i !== here) { here = i; say(); } }, { passive: true });
let later; function redraw() { clearTimeout(later); later = setTimeout(() => pages.forEach(p => p.near && paint(p)), 120); }
// The place you were reading stays where it is.
function resize(fn) { const p = box.scrollTop > 0 && pages[here], part = p ? (mid() - p.el.offsetTop) / p.el.offsetHeight : 0; fn(); size(); if (p) box.scrollTop = p.el.offsetTop + part * p.el.offsetHeight - box.clientHeight / 3; say(); redraw(); }
new ResizeObserver(() => { if (pages.length) resize(() => {}); }).observe(box);
addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); window.pdf.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); }, { passive: false });

/* ---------- finding ---------- */
let hits = [], hit = -1, asked = ''; const texts = [];
async function textOf(i) { return texts[i] ||= (async () => { const c = await (await doc.getPage(i + 1)).getTextContent(), parts = c.items.filter(x => x.str !== undefined).map(x => x.str + (x.hasEOL ? '\n' : '')); return { parts, low: parts.join('').replace(/\n/g, ' ').toLowerCase() }; })(); }
async function mark(at) {
  const p = pages[at.i], t = await layer(p), { parts } = await textOf(at.i), r = new Range(); let n = 0, open = false;
  for (let k = 0; k < parts.length; k++) { const node = t.textDivs[k]?.firstChild, end = n + parts[k].length, clip = x => Math.min(x - n, node?.length || 0); if (!open && at.from < end && node) { r.setStart(node, clip(at.from)); open = true; } if (open && at.from + at.len <= end && node) { r.setEnd(node, clip(at.from + at.len)); break; } n = end; }
  return r;
}
window.pdf = {
  go(n) { const p = pages[Math.min(pages.length, Math.max(1, n)) - 1]; if (p) box.scrollTop = p.el.offsetTop - 8; },
  zoom(by) { resize(() => { zoom = by === 'fit' ? 1 : Math.min(6 * UNIT / fit, Math.max(.2 * UNIT / fit, zoom * by)); }); },
  name(x) { jump = x; document.querySelectorAll('a.jump').forEach(a => a.setAttribute('aria-label', x)); },
  look(css) { for (const k in css) root.style.setProperty(k, css[k]); },
  scroll: v => v === undefined ? box.scrollTop : box.scrollTop = v,
  async find(q, by = 1) {
    q = q.toLowerCase(); if (q !== asked) { asked = q; hits = []; hit = -1; CSS.highlights.clear(); if (!q) return { n: 0, at: 0 }; for (let i = 0; i < pages.length && hits.length < 5000; i++) { const { low } = await textOf(i); if (asked !== q) return null; for (let k = low.indexOf(q); k >= 0; k = low.indexOf(q, k + q.length)) hits.push({ i, from: k, len: q.length }); } hit = hits.findIndex(h => h.i >= here); if (hit > 0 || hits.length) hit = Math.max(0, hit); }
    else if (hits.length) hit = (hit + by + hits.length) % hits.length;
    if (!hits.length) return { n: 0, at: 0 }; const h = hits[hit], r = await mark(h), on = await Promise.all(hits.filter(x => x.i === h.i).slice(0, 300).map(mark)); CSS.highlights.set('found', new Highlight(...on)); CSS.highlights.set('now', new Highlight(r));
    const y = r.getBoundingClientRect(); if (y.top < 40 || y.bottom > box.clientHeight - 60) box.scrollTop += y.top - box.clientHeight / 3; return { n: hits.length, at: hit + 1 };
  },
};
try {
  doc = await lib.getDocument({ url: '/file/' + location.search.slice(1), cMapUrl: '/cmaps/', cMapPacked: true, wasmUrl: '/wasm/', isEvalSupported: false, enableXfa: false }).promise;
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });
  pages = Array.from({ length: doc.numPages }, (_, n) => { const el = document.createElement('div'); el.className = 'pg'; el.dataset.n = n; el.style.setProperty('--w', first.width); el.style.setProperty('--h', first.height); return { n, el, w: first.width, h: first.height, at: 0 }; });
  size(); box.append(...pages.map(p => p.el)); pages.forEach(p => near.observe(p.el)); say(); tell({ ready: true });
} catch (e) { tell({ error: e.name === 'PasswordException' ? _t('This PDF is locked with a password. Open it in another program.') : _t('This PDF is damaged and cannot be shown.'), fatal: true }); }
