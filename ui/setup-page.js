/* global setup */
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kind = location.hash.slice(1), LOGO = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="s1" d="M5 3C5 9 19 9 19 15c0 3-2 5-4 6"/><path class="s2" d="M19 3c0 2.500-1.900 4.100-4.300 5.400M9.600 11C7 12.200 5 13.300 5 15c0 3 2 5 4 6"/><path class="s3" d="M12 3v2.300M12 13.300V21"/></svg>';
$('brand').innerHTML = LOGO + '<b>Plait</b>';

/* A real three-strand plait: each strand swings side to side, and its depth decides which one passes over. */
const strands = colours => {
  const parts = [], at = (i, x) => 60 + 27 * Math.sin(x / 40 + i * 2.0944);
  for (let i = 0; i < 3; i++) for (let x = -8; x < 568; x += 6) { let d = ''; for (let k = -1; k <= 7; k += 2) d += `${d ? 'L' : 'M'}${x + k} ${at(i, x + k).toFixed(1)}`; parts.push([Math.sin(2 * (x / 40 + i * 2.0944)), d, colours[i]]); }
  return parts.sort((a, b) => a[0] - b[0]).map(([, d, c]) => `<path d="${d}" fill="none" stroke="var(--sheet)" stroke-width="15"/><path d="${d}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`).join('');
};
$('braid').innerHTML = `<defs><clipPath id="c"><rect id="r" width="${kind === 'uninstall' ? 560 : 0}" height="120"/></clipPath></defs><g>${strands(Array(3).fill('var(--lift)'))}</g><g clip-path="url(#c)">${strands(['var(--claude)', 'var(--chatgpt)', 'var(--gemini)'])}</g>`;
const fill = n => $('r').setAttribute('style', `width:${n * 5.6}px`);

let s = {}, on = { desktop: true, data: false };
const sw = (k, name, note) => `<div class="opt"><span id="l-${k}">${name}<small>${note}</small></span><button class="switch acc" role="switch" aria-checked="${on[k]}" aria-labelledby="l-${k}" data-k="${k}"><i></i></button></div>`;
const btn = (act, name, cls = '') => `<button class="b ${cls}" data-do="${act}">${name}</button>`;
const page = (h, p, more, acts) => { $('main').innerHTML = `<h1>${h}</h1>${p}${more}<div class="acts">${acts}</div>`; $('main').querySelector('.go')?.focus({ focusVisible: false }); };
function first() {
  if (kind === 'problem') return page(esc(s.title), `<p class="bad">${esc(s.text)}</p>`, '', btn('folder', 'Open data folder') + btn('close', 'Close', 'go acc'));
  if (kind === 'uninstall') return page('Remove Plait?', '<p>Files your AIs made in Documents stay where they are.</p>', sw('data', 'Also delete my conversations', 'This cannot be undone. Settings and saved keys go too.'), btn('close', 'Keep Plait') + btn('go', on.data ? 'Remove and delete' : 'Remove', 'go no'));
  if (kind === 'setup') return page(s.again ? 'Install this version of Plait' : 'Install Plait', `<p>${s.again ? 'It replaces the one you have. Your conversations stay.' : 'Claude, ChatGPT, Gemini and your other AIs, in one place.'}</p>`, sw('desktop', 'Shortcut on the desktop', 'You will also find Plait in the Start menu.'), btn('go', 'Install', 'go acc'));
  page('Updating Plait', '<p class="count" id="n">Your conversations stay as they are.</p>', '', '');
}
function show(d) {
  if (d.busy) { $('x').disabled = true; if (kind !== 'update') page(kind === 'uninstall' ? 'Removing Plait' : 'Installing Plait', '<p class="count" id="n" role="status">Starting</p>', '', ''); if (kind === 'uninstall') fill(0); }
  if (d.percent !== undefined) { fill(d.percent); if ($('n')) $('n').textContent = `${d.percent}%`; }
  if (d.done) { $('x').disabled = false; if (kind === 'setup') page('Plait is ready', '<p>Open it from your desktop or the Start menu any time.</p>', '', btn('close', 'Close') + btn('launch', 'Open Plait', 'go acc')); if (kind === 'uninstall') page('Plait is removed', `<p>${on.data ? 'Your conversations were deleted too.' : 'Your conversations are kept, in case you come back.'}</p>`, '', btn('close', 'Close', 'go acc')); }
  if (d.error) { $('x').disabled = false; fill(0); page('That did not work', `<p class="bad" role="alert">${esc(d.error)}</p>`, '', btn('close', 'Close') + btn('go', 'Try again', 'go acc')); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'x') return setup.call('close');
  if (b.dataset.k) { on[b.dataset.k] = !on[b.dataset.k]; b.setAttribute('aria-checked', on[b.dataset.k]); if (kind === 'uninstall') document.querySelector('[data-do=go]').textContent = on.data ? 'Remove and delete' : 'Remove'; return; }
  if (b.dataset.do) setup.call(b.dataset.do, on);
});
setup.on(show);
setup.call('state').then(x => { s = x || {}; first(); setup.call('ready'); });
