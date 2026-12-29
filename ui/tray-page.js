/* global $, esc, ic, op, LOGO, setAIs, tray, t, setLang, locale */
// The menu by the clock: what is running, what runs next, and the way back in or out.
(async () => {
  const s = await tray('state'), d = document.documentElement; setLang(s.lang || 'en'); d.dataset.theme = s.dark ? 'dark' : 'light';
  for (const [k, v] of [['--th', s.look.tint], ['--tc', s.look.tintc], ['--ah', s.look.accent], ['--sd', s.look.depth]]) d.style.setProperty(k, v); setAIs(s.look.custom, s.look.hues, s.look.marks);
  const when = ms => new Date(ms).toLocaleString(locale(), { ...(ms - Date.now() > 432e5 && { weekday: 'long' }), hour: '2-digit', minute: '2-digit' });
  $('tray').innerHTML = `<div class="brand">${LOGO}<b>Plait</b></div>${s.now.map(w => `<button class="op ${esc(w.ai)}" data-p="work" data-v="${esc(w.id)}">${ic(w.ai)}<span>${esc(w.t)}<small>${esc(w.ask ? t('Needs your answer') : t('Working'))}</small></span></button>`).join('')}${s.more ? `<p class="soft">${esc(t('And {n} more', { n: s.more }))}</p>` : ''}${s.next ? `<p class="soft">${esc(t('Next: {name}, {when}', { name: s.next.name, when: when(s.next.next) }))}</p>` : s.now.length ? '' : `<p class="soft">${esc(t('Nothing is running.'))}</p>`}<div class="end">${op('show', ic('send'), esc(t('Open Plait')))}${s.update ? op('update', ic('sync'), esc(t('Restart and update')), esc(s.update)) : ''}${op('quit', ic('shut'), esc(t('Quit Plait')), s.now.length ? esc(t('Stops what is running')) : '')}</div>`;
  document.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) tray(b.dataset.p, b.dataset.v); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return tray('close'); const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return;
    e.preventDefault(); const L = [...document.querySelectorAll('.op')], i = L.indexOf(document.activeElement); L[(i < 0 && n < 0 ? 0 : i + n + L.length) % L.length].focus();
  });
  await tray('size', $('tray').offsetHeight);
})();
