/* global S, R, $, I, ic, AI, esc, doing, work, plait, reduced, t, tMsg */
/* exported shots */
// Pictures in the chat hang on a cord in the colour of the AI that brought them, like prints on a line. Opened, one fills the window, and the same line below leads to the others.
Object.assign(I, { eye: 'M3.500 12.500C6 8.500 9 6.500 12 6.500c2 0 4 .900 5.800 2.600M20.500 11.500C18 15.500 15 17.500 12 17.500c-2 0-4-.900-5.800-2.600M14.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0' });
const shots = (() => {
  const IS = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i, ROW = 5, HIGH = 128, base = p => String(p).split(/[\\/]/).pop(), still = () => reduced.matches || S.settings.still, OUT = 'cubic-bezier(.2,.8,.2,1)';
  const src = (x, id = R.id) => x.src || `plait-pic://p/?w=${encodeURIComponent(id)}&${x.s ? `s=${x.s}` : `f=${encodeURIComponent(x.f)}`}`;
  const ROPE = 'M0 5C12 9 20 9 33 6S55 2 67 5 88 9 100 5';
  const rope = () => `<svg class="rope" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="${ROPE}"/></svg>`;

  /* ---------- in the chat ---------- */
  function tile(x, i, before) {
    const wide = x.w && x.h ? Math.round(Math.max(76, Math.min(230, HIGH * x.w / x.h))) : 0, little = x.w && x.w < 160 && x.h < HIGH;
  return `<button type="button" class="shot${little ? ' little' : ''}" data-i="${i}"${x.f ? ` data-pf="${esc(x.f)}"` : ''}${wide ? ` style="width:${wide}px"` : ''} aria-label="${esc(before ? t('{name}, and {n} earlier', { name: x.n, n: before }) : t('Open the picture: {name}', { name: x.n }))}"><img src="${esc(src(x))}" alt="${esc(x.n)}" loading="lazy" decoding="async">${before ? `<span class="shotn">+${before}</span>` : ''}</button>`;
  }
  // The newest ones show, because the last picture is usually the result. The first of them says how many came before.
  function strip(L, ai = '', cls = '') {
    if (!L.length) return ''; const from = Math.max(0, L.length - ROW);
  return `<div class="shots ${ai} ${cls}" data-shots="${esc(JSON.stringify(L))}" role="group" aria-label="${esc(L.length === 1 ? t('Picture') : t('{n} pictures', { n: L.length }))}">${rope()}${L.slice(from).map((x, i) => tile(x, from + i, i ? 0 : from)).join('')}</div>`;
  }
  const said = m => { const d = doing(m); return ['read', 'look', 'write'].includes(d.kind) ? d.what : `${d.did} ${d.what}`.trim(); };
  const steps = (L, ai) => strip(L.flatMap(m => (m.pics || []).map(p => ({ ...p, n: said(m) }))), ai);
  // Pictures you sent, by the names on your message.
  const mine = m => strip((m.files || []).filter(n => IS.test(n)).flatMap(n => { const f = work()?.files.findLast(f => f.name === n || base(f.path) === n); return f ? [{ f: f.path, n }] : []; }), 'acc', 'mine');
  // Pictures an answer left in the folder. An older chat has no copy of them, so there the file itself shows.
  const files = m => m.undone ? '' : strip(m.files.filter(f => f.how !== 'gone' && IS.test(f.f) && f.pic !== 1).slice(0, 24).map(f => ({ ...(f.pic || {}), f: f.f, n: base(f.f) })), m.ai || '');
  // Pictures inside a text. From the web they stay a link: loading one would tell that site what is read here.
  function inText(box, shown) {
    for (const img of box.querySelectorAll('img')) {
      const raw = img.getAttribute('src') || ''; let n = img.alt || '';
 if (/^https?:/i.test(raw)) { const a = document.createElement('a'); a.href = a.title = raw; a.textContent = n || t('Picture on the web'); img.replaceWith(a); continue; }
      if (img.closest('a')) img.closest('a').replaceWith(img);
      const b = document.createElement('button'), own = /^data:/i.test(raw); let x = null;
      if (!own) { let k = raw.split(/[?#]/)[0].replace(/^plait-file\//, ''); try { k = decodeURI(k); } catch { /* as written */ } k = k.replace(/\\/g, '/'); n ||= base(k); x = { ...(shown?.[k] || {}), f: k, n }; img.setAttribute('src', src(x)); b.dataset.pf = k; if (x.w) { img.width = x.w; img.height = x.h; } }
 b.type = 'button'; b.className = 'shot in'; b.dataset.one = JSON.stringify(x || { n: n || t('Picture') }); b.setAttribute('aria-label', t('Open the picture: {name}', { name: n || t('Picture') })); img.alt = n || t('Picture'); img.decoding = 'async'; img.replaceWith(b); b.append(img);
    }
  }

  /* ---------- the large view ---------- */
  const d = document.createElement('dialog'); d.id = 'shotv'; d.tabIndex = -1;
  d.innerHTML = `<header><p><b></b><small></small></p><div class="r"><button class="b svz" data-sv="zoom"></button><button class="b ico" data-sv="copy">${ic('copy')}</button><button class="b ico" data-sv="save">${ic('down')}</button><button class="b ico" data-sv="folder">${ic('tray')}</button><button class="b ico" data-sv="shut">${ic('shut')}</button></div></header><div class="svs"></div><button class="b ico svp" data-sv="prev">${ic('back')}</button><button class="b ico svn turn" data-sv="next">${ic('back')}</button><footer><div class="svl"></div></footer>`;
  document.body.append(d); const [head, stage, prev, next, foot] = d.children, line = foot.firstChild;
  function labelDialog() {
    d.setAttribute('aria-label', t('Picture'));
    for (const [k, key] of Object.entries({ copy: 'Copy the picture', save: 'Save as a file', folder: 'Show in folder', shut: 'Close', prev: 'Previous picture', next: 'Next picture' })) {
      const b = d.querySelector(`[data-sv=${k}]`), label = t(key);
      b.setAttribute('aria-label', label); b.title = label;
    }
  }
  new MutationObserver(() => { labelDialog(); if (d.open && img) { put(); facts(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  let L = [], at = 0, id = '', img = null, fit = 1, z = 1, x = 0, y = 0, gone = null, back = null, leaving = false;
  const fits = () => { const p = L[at], w = img.naturalWidth || p.w || 0, h = img.naturalHeight || p.h || 0, W = stage.clientWidth - 48, H = stage.clientHeight - 12; if (!w || !h) return; fit = Math.min(1, W / w, H / h); img.style.width = `${Math.round(w * fit)}px`; img.style.height = `${Math.round(h * fit)}px`; };
  const top = () => Math.max(3, 3 / fit);
  function put() {
    const w = img.offsetWidth * z, h = img.offsetHeight * z, mx = Math.max(0, (w - stage.clientWidth) / 2 + 24), my = Math.max(0, (h - stage.clientHeight) / 2 + 24); x = z === 1 ? 0 : Math.max(-mx, Math.min(mx, x)); y = z === 1 ? 0 : Math.max(-my, Math.min(my, y));
 img.style.transform = z === 1 ? '' : `translate(${x}px,${y}px) scale(${z})`; stage.classList.toggle('zoomed', z > 1); const b = head.querySelector('.svz'), pct = `${Math.round(fit * z * 100)}%`; b.textContent = pct; b.title = t(z > 1 ? 'Fit the window' : 'Full size'); b.setAttribute('aria-label', t('{percent}. {size}', { percent: pct, size: b.title }));
  }
  // Zooms so that the point under the pointer stays there.
  function zoom(to, cx, cy) { const r = stage.getBoundingClientRect(), px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2; to = Math.max(1, Math.min(top(), to)); if (to < 1.02) to = 1; x = px - (px - x) * to / z; y = py - (py - y) * to / z; z = to; put(); }
  const flip = (cx, cy) => { stage.classList.add('glide'); zoom(z > 1 ? 1 : fit < .98 ? 1 / fit : 2, cx, cy); setTimeout(() => stage.classList.remove('glide'), 300); };
  const thumb = p => { const e = p.el?.isConnected ? p.el : null, r = e?.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight && e.querySelector('img') ? e : null; };
  // From the print in the chat to the whole window and back. A print shows only a part, so the same part is cut out of the large one first.
  function flight(el) {
    const f = el.getBoundingClientRect(), t = img.getBoundingClientRect(); if (!t.width || !f.width) return null; const s = Math.max(f.width / t.width, f.height / t.height), sx = Math.max(0, (t.width - f.width / s) / 2), sb = Math.max(0, t.height - f.height / s);
    return [{ transformOrigin: '0 0', transform: `translate(${f.left - t.left - sx * s}px,${f.top - t.top}px) scale(${s})`, clipPath: `inset(0 ${sx}px ${sb}px ${sx}px round ${9 / s}px)` }, { transformOrigin: '0 0', transform: 'none', clipPath: 'inset(0 0 0 0 round 10px)' }];
  }
  const hideThumb = el => { if (gone) gone.style.visibility = ''; gone = el; if (el) el.style.visibility = 'hidden'; };
  function paint(by) {
    const p = L[at], old = img; img = document.createElement('img'); img.alt = p.n; img.draggable = false; img.src = src(p, id); z = 1; x = y = 0; const mineNow = img; img.onload = () => { if (img === mineNow) { fits(); put(); facts(); } };
    if (p.w && p.h) { img.width = p.w; img.height = p.h; } stage.append(img); if (p.w) fits(); put(); facts();
    if (old) { if (by && !still()) { old.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-by * 70}px 0` }], { duration: 190, easing: OUT }).finished.then(() => old.remove(), () => old.remove()); img.animate([{ opacity: 0, translate: `${by * 70}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 300, easing: OUT }); } else old.remove(); }
    prev.disabled = at === 0; next.disabled = at === L.length - 1; for (const b of [prev, next]) b.hidden = L.length < 2; foot.hidden = L.length < 2;
    const kids = line.querySelectorAll('button'); kids.forEach((b, i) => { b.setAttribute('aria-current', i === at); b.tabIndex = i === at ? 0 : -1; }); const me = kids[at]; if (me) line.scrollTo({ left: me.offsetLeft + me.offsetWidth / 2 - line.clientWidth / 2, behavior: by && !still() ? 'smooth' : 'instant' });
    for (const n of [at + 1, at - 1]) if (L[n]) new Image().src = src(L[n], id); // the neighbours are ready before you ask
  }
  function facts(note) {
 const p = L[at], w = img.naturalWidth || p.w, h = img.naturalHeight || p.h; head.querySelector('b').textContent = p.n; head.querySelector('small').textContent = note ? tMsg(note) : [p.ai && AI[p.ai], L.length > 1 && t('{n} of {total}', { n: at + 1, total: L.length }), w && h && `${w} × ${h}`].filter(Boolean).join(' · ');
    head.querySelector('[data-sv=folder]').hidden = !p.f; for (const k of ['copy', 'save']) head.querySelector(`[data-sv=${k}]`).hidden = !p.s && !p.f;
  }
  function go(n) { n = Math.max(0, Math.min(L.length - 1, n)); if (n === at) return; const by = Math.sign(n - at); at = n; hideThumb(thumb(L[at])); paint(by); }
  // L: { s or f or src, n, w, h, ai, el }. el: its print on the page.
  function show(list, i = 0, work = R.id) {
    if (!list.length || d.open) return; labelDialog(); L = list; at = i; id = work; img = null; leaving = false; stage.replaceChildren(); back = document.activeElement;
 line.innerHTML = L.length < 2 ? '' : `<div>${rope()}${L.map((p, i) => `<button type="button" class="${p.ai || 'acc'}" data-sv="to" data-i="${i}" aria-label="${esc(t('Picture {n}, {name}', { n: i + 1, name: p.n }))}"><img src="${esc(src(p, id))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>`; foot.hidden = L.length < 2;
    d.showModal(); paint(0); d.focus({ preventScroll: true }); const el = thumb(L[at]), start = () => { const F = el && !still() && flight(el); if (F) { hideThumb(el); img.animate(F, { duration: 400, easing: OUT }); } };
    if (!still()) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); if (img.complete && img.naturalWidth) { fits(); put(); } start();
  }
  async function close() {
    if (!d.open || leaving) return; leaving = true; if (z > 1) { z = 1; put(); }
    if (!still()) { const el = thumb(L[at]), F = el && flight(el), end = [d.animate([{ backgroundColor: getComputedStyle(d).backgroundColor }, { backgroundColor: 'transparent' }], { duration: 240, fill: 'forwards' })]; for (const e of [head, foot, prev, next]) end.push(e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })); end.push(F ? img.animate([F[1], F[0]], { duration: 280, easing: OUT, fill: 'forwards' }) : img.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .96 }], { duration: 180, fill: 'forwards' })); await Promise.all(end.map(a => a.finished)).catch(() => {}); hideThumb(null); d.close(); end.forEach(a => a.cancel()); } else { hideThumb(null); d.close(); }
    stage.replaceChildren(); line.replaceChildren(); L = []; img = null; if (back?.isConnected) back.focus({ preventScroll: true });
  }
  async function keep(how, b) {
    const p = L[at]; try { if (how === 'folder') return await plait.viewShow(id, p.f); if (!await plait.picture(id, { ...(p.s ? { s: p.s } : { f: p.f }), n: p.n }, how)) return; b.innerHTML = ic('ok'); setTimeout(() => { b.innerHTML = ic(how === 'copy' ? 'copy' : 'down'); }, 1400); } catch (e) { facts(String(e.message).replace(/^.*?Error: /, '')); }
  }
  d.addEventListener('click', e => { const b = e.target.closest('[data-sv]'); if (!b) return; const k = b.dataset.sv; if (k === 'shut') close(); else if (k === 'prev') go(at - 1); else if (k === 'next') go(at + 1); else if (k === 'to') go(+b.dataset.i); else if (k === 'zoom') flip(); else keep(k, b); });
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key.toLowerCase() === 'c' && !getSelection().toString()) { e.preventDefault(); const b = d.querySelector('[data-sv=copy]'); return b.hidden ? undefined : keep('copy', b); } if (e.ctrlKey || e.altKey) return;
    const f = { Escape: close, ArrowLeft: () => go(at - 1), ArrowRight: () => go(at + 1), Home: () => go(0), End: () => go(L.length - 1), '+': () => zoom(z * 1.3), '=': () => zoom(z * 1.3), '-': () => zoom(z / 1.3), 0: () => zoom(1) }[e.key]; if (f) { e.preventDefault(); e.stopPropagation(); f(); }
  });
  stage.addEventListener('wheel', e => { e.preventDefault(); if (img) zoom(z * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX, e.clientY); }, { passive: false });
  // A press on the picture zooms, a drag moves it, and a press beside it closes.
  stage.onpointerdown = e => { if (e.button) return; e.preventDefault(); const on = e.target === img, from = { x: e.clientX, y: e.clientY, ox: x, oy: y }; let far = false; stage.setPointerCapture(e.pointerId); stage.onpointermove = m => { if (Math.hypot(m.clientX - from.x, m.clientY - from.y) > 4) far = true; if (far && z > 1) { x = from.ox + m.clientX - from.x; y = from.oy + m.clientY - from.y; put(); } }; stage.onpointerup = stage.onpointercancel = u => { stage.onpointermove = stage.onpointerup = stage.onpointercancel = null; if (u.type === 'pointercancel') return; if (!far) return on ? flip(u.clientX, u.clientY) : close(); if (z === 1 && Math.abs(u.clientX - from.x) > 60) go(at + (u.clientX < from.x ? 1 : -1)); }; };
  addEventListener('resize', () => { if (d.open && img) { fits(); put(); } });

  /* ---------- opening one ---------- */
  // Every picture of the chat in the order it stands there, so that the arrows lead from the first try to the result.
  function around(root) {
    const out = []; for (const e of root.querySelectorAll('[data-shots],.shot.in')) {
      if (e.dataset.shots) { const ai = [...e.classList].find(c => AI[c]); JSON.parse(e.dataset.shots).forEach((p, i) => { const el = e.querySelector(`[data-i="${i}"]`); if (!el || el.querySelector('img')) out.push({ ...p, ai, el }); }); } // one that is gone is passed over
      else if (e.querySelector('img')) { const p = JSON.parse(e.dataset.one); out.push({ ...p, ...(!p.f && { src: e.querySelector('img').src }), ai: [...(e.closest('.msg')?.classList || [])].find(c => AI[c]), el: e }); }
    } return out;
  }
  document.addEventListener('click', e => { const b = e.target.closest?.('.shot'); if (!b) return; if (!b.querySelector('img')) return; const G = around(b.closest('.talk,.thp,.vb') || document); show(G, Math.max(0, G.findIndex(p => p.el === b))); });
  // A picture file named somewhere else: the one in the chat if it hangs there, else the file.
  function file(work, f) { const T = document.querySelector('.talk'), G = T && R.id === work ? around(T) : [], low = p => String(p || '').replace(/\\/g, '/').toLowerCase(), i = G.findLastIndex(p => p.f && (low(p.f) === low(f) || low(f).endsWith('/' + low(p.f)))); i >= 0 ? show(G, i, work) : show([{ f, n: base(f) }], 0, work); }
  // A new print swings once on its line when it arrives.
  const hung = new Set(); document.addEventListener('load', e => { const b = e.target.tagName === 'IMG' && e.target.closest('.shots .shot'); if (!b || hung.has(e.target.src)) return; hung.add(e.target.src); if (still() || !S.busy.includes(R.id)) return; b.animate([{ rotate: '5deg', opacity: 0, translate: '0 -8px' }, { rotate: '-3deg', opacity: 1, translate: '0 0', offset: .35 }, { rotate: '1.4deg', offset: .65 }, { rotate: '0deg' }], { duration: 900, easing: 'ease-out' }); }, true);
  return { is: f => IS.test(f), strip, steps, mine, files, inText, show, file };
})();
