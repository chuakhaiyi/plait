/* global $, esc, ic, op, LOGO, setAIs, tray */
// The menu by the clock: what is running, what runs next, and the way back in or out.
(async () => {
  const s = await tray('state'), d = document.documentElement; d.dataset.theme = s.dark ? 'dark' : 'light';
  for (const [k, v] of [['--th', s.look.tint], ['--tc', s.look.tintc], ['--ah', s.look.accent], ['--sd', s.look.depth]]) d.style.setProperty(k, v); setAIs(s.look.custom, s.look.hues, s.look.marks);
  const when = t => new Date(t).toLocaleString([], { ...(t - Date.now() > 432e5 && { weekday: 'long' }), hour: '2-digit', minute: '2-digit' });
  $('tray').innerHTML = `<div class="brand">${LOGO}<b>Plait</b></div>${s.now.map(w => `<button class="op ${esc(w.ai)}" data-p="work" data-v="${esc(w.id)}">${ic(w.ai)}<span>${esc(w.t)}<small>${w.ask ? 'Needs your answer' : 'Working'}</small></span></button>`).join('')}${s.more ? `<p class="soft">And ${s.more} more</p>` : ''}${s.next ? `<p class="soft">Next: ${esc(s.next.name)}, ${esc(when(s.next.next))}</p>` : s.now.length ? '' : '<p class="soft">Nothing is running.</p>'}<div class="end">${op('show', ic('send'), 'Open Plait')}${s.update ? op('update', ic('sync'), 'Restart and update', esc(s.update)) : ''}${op('quit', ic('shut'), 'Quit Plait', s.now.length ? 'Stops what is running' : '')}</div>`;
  document.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) tray(b.dataset.p, b.dataset.v); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return tray('close'); const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return;
    e.preventDefault(); const L = [...document.querySelectorAll('.op')], i = L.indexOf(document.activeElement); L[(i < 0 && n < 0 ? 0 : i + n + L.length) % L.length].focus();
  });
  await tray('size', $('tray').offsetHeight);
})();
