/* global $, esc, ic, op, pop, shut, plait, reduced, S, toast, two, readTime, t, locale */
// Our own versions of the parts a browser or Windows would otherwise draw.

// The focus ring is for people using the keyboard.
pop.keys = false;
addEventListener('keydown', () => { pop.keys = true; }, true); addEventListener('pointerdown', () => { pop.keys = false; }, true);

/* ---------- window buttons ---------- */
const WIN = { min: 'M5 12.500h14', max: 'M7.500 6h9c.8 0 1.500.7 1.500 1.500v9c0 .8-.7 1.500-1.500 1.500h-9c-.8 0-1.500-.7-1.500-1.500V9', back: 'M9 8.500V7c0-.6.4-1 1-1h7c.6 0 1 .4 1 1v7c0 .6-.4 1-1 1h-1.500M7 9.500h6.500c.6 0 1 .4 1 1V17c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1v-5', shut: 'M7 7l10 10M17 7l-3.500 3.500M10.500 13.500 7 17' };
const glyph = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${WIN[n]}"/></svg>`;
function winButtons(big) {
  winButtons.big = big;
  $('win').innerHTML = [['min', t('Minimize'), 'min'], ['max', t(big ? 'Restore' : 'Maximize'), big ? 'back' : 'max'], ['close', t('Close'), 'shut']].map(([v, label, g]) => `<button class="${v}" data-win="${v}" aria-label="${esc(label)}" title="${esc(label)}">${glyph(g)}</button>`).join('');
}
winButtons(false);
new MutationObserver(() => winButtons(!!winButtons.big)).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
$('win').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) plait.win(b.dataset.win); });

/* ---------- questions that need a clear yes ---------- */
// Resolves to true only when the action button is pressed.
function sure(title, text, action, danger) {
  return new Promise(done => {
    const d = $('sure');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="b ${danger ? 'danger' : 'go acc'}" value="yes">${esc(action)}</button><button class="b" value="" autofocus>${esc(t('Cancel'))}</button></div></form>`;
    d.returnValue = ''; d.onclose = () => done(d.returnValue === 'yes'); d.showModal();
  });
}

/* ---------- calendar ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// One month as buttons. Days before "min" cannot be chosen.
function calHtml(at, value, min = '') {
  const loc = locale(), first = (new Intl.Locale(loc).getWeekInfo?.().firstDay ?? 1) % 7, m = new Date(at.getFullYear(), at.getMonth(), 1), lead = (m.getDay() - first + 7) % 7, days = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate(), now = iso(new Date());
  const week = [...Array(7)].map((_, i) => new Date(2024, 0, 7 + first + i)); // 7 January 2024 is a Sunday
  return `<div class="cal"><div class="calh"><button class="b ico" data-p="m-1" aria-label="${esc(t('Previous month'))}" ${min && iso(m) <= min ? 'disabled' : ''}>${ic('back')}</button><b aria-live="polite">${esc(m.toLocaleDateString(loc, { month: 'long', year: 'numeric' }))}</b><button class="b ico turn" data-p="m1" aria-label="${esc(t('Next month'))}">${ic('back')}</button></div>
    <div class="cald">${week.map(d => `<span aria-hidden="true">${esc(d.toLocaleDateString(loc, { weekday: 'narrow' }))}</span>`).join('')}${'<i></i>'.repeat(lead)}${[...Array(days)].map((_, i) => { const d = new Date(at.getFullYear(), at.getMonth(), i + 1), v = iso(d); return `<button data-p="d${v}" class="${v === now ? 'now' : ''}" tabindex="${v === iso(at) ? 0 : -1}" aria-pressed="${v === value}" aria-label="${esc(d.toLocaleDateString(loc, { dateStyle: 'full' }))}" ${v < min ? 'disabled' : ''}>${i + 1}</button>`; }).join('')}</div></div>`;
}
const calMonth = (at, by) => new Date(at.getFullYear(), at.getMonth() + by, 1);
// Arrow keys walk through the days.
function calKeys(e, at, show) {
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!n || !e.target.closest('.cald')) return;
  e.preventDefault(); show(new Date(at.getFullYear(), at.getMonth(), at.getDate() + n)); $('pop').querySelector('.cald [tabindex="0"]')?.focus({ preventScroll: true });
}
function calendar(el, value, picked) {
  let at = value ? new Date(value + 'T00:00') : new Date();
  const html = () => calHtml(at, value) + (value ? op('d', ic('shut'), esc(t('No due date'))) : ''), show = d => { at = d; $('pop').innerHTML = html(); };
  shut(); // it opens from a menu on the same button, which would otherwise count as closing that menu
  pop(el, html(), v => { if (v[0] === 'd') { shut(true); return picked(v.slice(1)); } show(calMonth(at, Number(v.slice(1)))); $('pop').querySelector(`[data-p="${v}"]`)?.focus({ preventScroll: true }); });
  $('pop').querySelector('.cald [tabindex="0"]')?.focus({ preventScroll: true, focusVisible: pop.keys });
  $('pop').onkeydown = e => calKeys(e, at, show);
}

/* ---------- time dial ---------- */
// One minute is one pixel. The dial has no end: past noon or midnight it moves the AM/PM switch by itself.
const isH12 = () => !!new Intl.DateTimeFormat(locale(), { hour: 'numeric' }).resolvedOptions().hour12;
const dialHtml = () => `<div class="dial acc"><div class="dh"><label for="aat">${esc(t('At'))}</label><input class="fld" id="aat" maxlength="8" autocomplete="off" spellcheck="false">${isH12() ? `<div class="ap" role="group" aria-label="${esc(t('Half of the day'))}"><button data-h="0">${esc(t('AM'))}</button><button data-h="1">${esc(t('PM'))}</button></div>` : ''}</div><div class="dt" tabindex="0" role="slider" aria-label="${esc(t('Time'))}" aria-valuemin="0" aria-valuemax="1439">${'<span aria-hidden="true"></span>'.repeat(9)}</div></div>`;
function dial(box, value, changed) {
  const h12 = isH12(), D = box.querySelector('.dt'), F = box.querySelector('input'), L = [...D.querySelectorAll('span')], wrap = x => ((x % 1440) + 1440) % 1440, snap = x => Math.round(x / 5) * 5;
  let m = readTime(value), to = m, raf = 0, from = null, wheel = 0;
  const paint = () => { D.style.setProperty('--x', `${-m}px`); const h = Math.round(m / 60); L.forEach((e, i) => { const n = h + i - 4, H = wrap(n * 60) / 60; e.style.transform = `translateX(${n * 60 - m}px)`; e.style.opacity = Math.min(1, Math.max(0, (138 - Math.abs(n * 60 - m)) / 40)); e.textContent = h12 ? H % 12 || 12 : H; e.className = i === 4 ? 'near' : ''; }); };
  const say = x => { const mins = wrap(x), h = Math.floor(mins / 60), mm = two(mins % 60); F.value = `${h12 ? h % 12 || 12 : two(h)}:${mm}`; box.dataset.pm = h > 11; box.querySelectorAll('[data-h]').forEach(b => b.setAttribute('aria-pressed', !!+b.dataset.h === h > 11)); D.setAttribute('aria-valuenow', mins); D.setAttribute('aria-valuetext', new Date(2024, 0, 7, h, mins % 60).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })); };
  function turn(x) {
    cancelAnimationFrame(raf); to = x; say(to); let was = performance.now();
    const step = now => { if (!D.isConnected) return; m += (to - m) * (1 - Math.exp((was - now) / 80)); was = now; if (Math.abs(to - m) < .3) { m = to = wrap(to); return paint(); } paint(); raf = requestAnimationFrame(step); };
    if (reduced.matches || S.settings.still) { m = to = wrap(to); paint(); } else raf = requestAnimationFrame(step);
  }
  const set = x => { const mins = wrap(x); turn(x); changed(`${two(Math.floor(mins / 60))}:${two(mins % 60)}`); };
  D.onpointerdown = e => { if (e.button) return; D.setPointerCapture(e.pointerId); cancelAnimationFrame(raf); from = { x: e.clientX, m, far: 0, L: [[e.timeStamp, e.clientX]] }; D.classList.add('held'); };
  D.onpointermove = e => { if (!from) return; const d = e.clientX - from.x; from.far = Math.max(from.far, Math.abs(d)); m = from.m - d; from.L = [...from.L.filter(p => e.timeStamp - p[0] < 80), [e.timeStamp, e.clientX]]; paint(); say(snap(m)); };
  D.onpointerup = D.onpointercancel = e => {
    if (!from) return; const f = from, r = D.getBoundingClientRect(), [t0, x] = f.L[0], ms = e.timeStamp - t0; from = null; D.classList.remove('held');
    if (e.type === 'pointerup' && f.far < 4) return set(snap(m + e.clientX - r.left - r.width / 2)); // a tap goes to that place
    set(snap(m - (ms > 8 && e.type === 'pointerup' ? (e.clientX - x) / ms * 150 : 0))); // a flick carries on
  };
  D.onkeydown = e => { const n = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -60, PageUp: 60 }[e.key]; if (!n) return; e.preventDefault(); set(Math.abs(n) === 5 ? snap(to + n) : to + n); };
  D.addEventListener('wheel', e => { e.preventDefault(); wheel += e.deltaY || e.deltaX; const n = Math.trunc(wheel / 33); if (n) { wheel -= n * 33; set(snap(to + n * 5)); } }, { passive: false });
  box.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => { if (b.getAttribute('aria-pressed') !== 'true') set(to + (+b.dataset.h ? 720 : -720)); }; });
  F.onchange = () => { const mins = readTime(F.value, h12 ? wrap(to) >= 720 : undefined); if (mins === null) { say(to); return toast(t('Write the time like 8:30 or 17:30.')); } set(to + wrap(mins - to + 720) - 720); };
  paint(); say(m);
}

/* ---------- right-click menu ---------- */
// Windows' spelling suggestions and clipboard come from the main process, the menu itself is ours.
let clicked = null; addEventListener('contextmenu', e => { clicked = { x: e.clientX, y: e.clientY }; }, true); // the page's own measure, so it is right at every text size
// The word is replaced by us. Opening the menu moves the focus, and Windows then no longer knows which word was meant.
function wordAt(box, word, x, y) {
  if (!word || !box) return null; const ask = box.id === 'ask', text = ask ? box.v : box.value; if (typeof text !== 'string') return null;
  let at = box.selectionStart; if (ask) { const c = document.caretPositionFromPoint(x, y); at = c && box.contains(c.offsetNode) ? box.pos(c.offsetNode, c.offset) : box.s; }
  let from = -1, best = -1; while ((from = text.indexOf(word, from + 1)) >= 0) { const far = i => i > at ? i - at : Math.max(0, at - i - word.length); if (best < 0 || far(from) < far(best)) best = from; }
  return best < 0 ? null : put => { if (ask) return text === box.v && box.put(put, 'paste', best, best + word.length); if (text !== box.value) return; box.setRangeText(put, best, best + word.length, 'end'); box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' })); };
}
async function rightClick(d) {
  if (clicked) Object.assign(d, clicked); const file = d.editable ? null : await fileUnder(d.x, d.y);
  const from = document.activeElement, spot = { getBoundingClientRect: () => ({ left: d.x, top: d.y, bottom: d.y, width: 1 }), contains: () => false, isConnected: false };
  const url = document.elementFromPoint(d.x, d.y)?.closest('.t-url')?.textContent, ask = url ? composer.address(url) : ''; let to = ask; if (to) d.link = to; else if (/^https?:/i.test(d.link)) to = d.link;
  const sel = getSelection(), quote = !d.editable && d.selected && work()?.full && !work().chat && document.querySelector('.talk')?.contains(sel.anchorNode) ? sel.toString().trim() : '', said = d.editable ? null : mention.chosen();
  const swap = wordAt(from, d.word, d.x, d.y);
  const L = [...d.suggestions.map((s, i) => op('s' + i, ic('pen'), esc(s))), ...(d.word ? [op('learn', ic('plus'), esc(t('Add to dictionary')))] : []),
    ...(d.editable && d.selected ? [op('cut', ic('clip'), esc(t('Cut')))] : []), ...(d.selected ? [op('copy', ic('copy'), esc(t('Copy')))] : []), ...(said ? [op('say', ic('at'), esc(t('Mention in the message')))] : []), ...(quote ? [op('keep', ic('book'), esc(t('Save this passage')))] : []), ...(d.editable && d.canPaste ? [op('paste', ic('tray'), esc(t('Paste')))] : []), ...(to ? [op('open', ic('globe'), esc(t('Open here'))), op('openOut', ic('out'), esc(t('Open in default browser')))] : []), ...(d.link && (to || !file) ? [op('link', ic('copy'), esc(t('Copy link')))] : [])];
  if (file) L.push(`${L.length ? '<hr>' : ''}${fileOps(file)}`);
  if (!L.length) return;
  pop(spot, L.join(''), v => { shut(); if (/^f-/.test(v)) return fileDo(v, file, spot); from?.focus?.({ preventScroll: true }); if (v === 'say') return mention.add(said); if (v === 'keep') return keepPassage(quote); if (v === 'open') return view.web(to); if (v === 'openOut') return plait.openLink(to); if (/^s\d/.test(v)) { const s = d.suggestions[+v.slice(1)]; swap ? swap(s) : plait.clip('replace', s); } else if (v === 'learn') plait.clip('learn', d.word); else if (v === 'link') plait.clip('link', d.link); else plait.clip(v); });
}

// A picture that cannot be loaded becomes its description, not a broken icon.
document.addEventListener('error', e => { if (e.target.tagName !== 'IMG') return; const s = document.createElement('span'); s.className = 'soft'; s.textContent = e.target.alt || t('Picture not shown'); e.target.replaceWith(s); }, true);
