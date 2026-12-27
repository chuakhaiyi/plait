/* global $, esc, ic, op, pop, shut, plait */
// Our own versions of the parts a browser or Windows would otherwise draw.

// The focus ring is for people using the keyboard.
pop.keys = false;
addEventListener('keydown', () => { pop.keys = true; }, true); addEventListener('pointerdown', () => { pop.keys = false; }, true);

/* ---------- window buttons ---------- */
const WIN = { min: 'M5 12.500h14', max: 'M7.500 6h9c.8 0 1.500.7 1.500 1.500v9c0 .8-.7 1.500-1.500 1.500h-9c-.8 0-1.500-.7-1.500-1.500V9', back: 'M9 8.500V7c0-.6.4-1 1-1h7c.6 0 1 .4 1 1v7c0 .6-.4 1-1 1h-1.500M7 9.500h6.500c.6 0 1 .4 1 1V17c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1v-5', shut: 'M7 7l10 10M17 7l-3.500 3.500M10.500 13.500 7 17' };
const glyph = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${WIN[n]}"/></svg>`;
function winButtons(big) { $('win').innerHTML = [['min', 'Minimize', 'min'], ['max', big ? 'Restore' : 'Maximize', big ? 'back' : 'max'], ['close', 'Close', 'shut']].map(([v, t, g]) => `<button class="${v}" data-win="${v}" aria-label="${t}" title="${t}">${glyph(g)}</button>`).join(''); }
winButtons(false);
$('win').addEventListener('click', e => { const b = e.target.closest('[data-win]'); if (b) plait.win(b.dataset.win); });

/* ---------- questions that need a clear yes ---------- */
// Resolves to true only when the action button is pressed.
function sure(title, text, action, danger) {
  return new Promise(done => {
    const d = $('sure');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button class="b ${danger ? 'danger' : 'go acc'}" value="yes">${esc(action)}</button><button class="b" value="" autofocus>Cancel</button></div></form>`;
    d.returnValue = ''; d.onclose = () => done(d.returnValue === 'yes'); d.showModal();
  });
}

/* ---------- calendar ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function calendar(el, value, picked) {
  const first = (new Intl.Locale(navigator.language).getWeekInfo?.().firstDay ?? 1) % 7;
  let at = value ? new Date(value + 'T00:00') : new Date();
  const html = () => {
    const m = new Date(at.getFullYear(), at.getMonth(), 1), lead = (m.getDay() - first + 7) % 7, days = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate(), now = iso(new Date());
    const week = [...Array(7)].map((_, i) => new Date(2024, 0, 7 + first + i)); // 7 January 2024 is a Sunday
    return `<div class="cal"><div class="calh"><button class="b ico" data-p="m-1" aria-label="Previous month">${ic('back')}</button><b aria-live="polite">${m.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b><button class="b ico turn" data-p="m1" aria-label="Next month">${ic('back')}</button></div>
    <div class="cald">${week.map(d => `<span aria-hidden="true">${d.toLocaleDateString([], { weekday: 'narrow' })}</span>`).join('')}${'<i></i>'.repeat(lead)}${[...Array(days)].map((_, i) => { const d = new Date(at.getFullYear(), at.getMonth(), i + 1), v = iso(d); return `<button data-p="d${v}" class="${v === now ? 'now' : ''}" tabindex="${v === iso(at) ? 0 : -1}" aria-pressed="${v === value}" aria-label="${d.toLocaleDateString([], { dateStyle: 'full' })}">${i + 1}</button>`; }).join('')}</div>
    ${value ? op('d', ic('shut'), 'No due date') : ''}</div>`;
  };
  const show = () => { $('pop').innerHTML = html(); $('pop').querySelector('[tabindex="0"]')?.focus({ preventScroll: true }); };
  pop(el, html(), v => {
    if (v[0] === 'd') { shut(true); return picked(v.slice(1)); }
    at = new Date(at.getFullYear(), at.getMonth() + Number(v.slice(1)), 1); show();
  });
  $('pop').querySelector('[tabindex="0"]')?.focus({ preventScroll: true, focusVisible: pop.keys });
  $('pop').onkeydown = e => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!n || !e.target.closest('.cald')) return;
    e.preventDefault(); at = new Date(at.getFullYear(), at.getMonth(), at.getDate() + n); show();
  };
}

/* ---------- right-click menu ---------- */
// Windows' spelling suggestions and clipboard come from the main process, the menu itself is ours.
function rightClick(d) {
  const from = document.activeElement, spot = { getBoundingClientRect: () => ({ left: d.x, top: d.y, bottom: d.y, width: 0 }), contains: () => false, isConnected: false };
  const sel = getSelection(), quote = !d.editable && d.selected && work()?.full && !work().chat && document.querySelector('.talk')?.contains(sel.anchorNode) ? sel.toString().trim() : '';
  const L = [...d.suggestions.map((s, i) => op('s' + i, ic('ok'), esc(s))), ...(d.word ? [op('learn', ic('plus'), 'Add to dictionary')] : []),
    ...(d.editable && d.selected ? [op('cut', ic('clip'), 'Cut')] : []), ...(d.selected ? [op('copy', ic('copy'), 'Copy')] : []), ...(quote ? [op('keep', ic('book'), 'Save this passage')] : []), ...(d.editable && d.canPaste ? [op('paste', ic('tray'), 'Paste')] : []), ...(d.link ? [op('link', ic('globe'), 'Copy link')] : [])];
  if (!L.length) return;
  pop(spot, L.join(''), v => { shut(); from?.focus?.({ preventScroll: true }); if (v === 'keep') return keepPassage(quote); if (v[0] === 's' && v !== 'selectAll') plait.clip('replace', d.suggestions[+v.slice(1)]); else if (v === 'learn') plait.clip('learn', d.word); else if (v === 'link') plait.clip('link', d.link); else plait.clip(v); });
}

// A picture that cannot be loaded becomes its description, not a broken icon.
document.addEventListener('error', e => { if (e.target.tagName !== 'IMG') return; const s = document.createElement('span'); s.className = 'soft'; s.textContent = e.target.alt || 'Picture not shown'; e.target.replaceWith(s); }, true);
