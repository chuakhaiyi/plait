/* global setup, t, tMsg, setLang */
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kind = location.hash.slice(1), LOGO = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path class="s1" d="M5 3C5 9 19 9 19 15c0 3-2 5-4 6"/><path class="s2" d="M19 3c0 2.500-1.900 4.100-4.300 5.400M9.600 11C7 12.200 5 13.300 5 15c0 3 2 5 4 6"/><path class="s3" d="M12 3v2.300M12 13.300V21"/></svg>';
document.documentElement.classList.add(kind); $('braid').setAttribute('preserveAspectRatio', 'xMidYMid slice');
$('brand').innerHTML = LOGO + '<b>Plait</b>';

/* A real three-strand plait: each strand swings side to side, and its depth decides which one passes over. */
const strands = colours => {
  const parts = [], at = (i, x) => 60 + 27 * Math.sin(x / 40 + i * 2.0944);
  for (let i = 0; i < 3; i++) for (let x = -8; x < 568; x += 6) { let d = ''; for (let k = -1; k <= 7; k += 2) d += `${d ? 'L' : 'M'}${x + k} ${at(i, x + k).toFixed(1)}`; parts.push([Math.sin(2 * (x / 40 + i * 2.0944)), d, colours[i]]); }
  return parts.sort((a, b) => a[0] - b[0]).map(([, d, c]) => `<path d="${d}" fill="none" stroke="var(--sheet)" stroke-width="15"/><path d="${d}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`).join('');
};
$('braid').innerHTML = `<defs><clipPath id="c"><rect id="r" width="${kind === 'uninstall' ? 560 : 0}" height="120"/></clipPath></defs><g>${strands(Array(3).fill('var(--lift)'))}</g><g clip-path="url(#c)">${strands(['var(--claude)', 'var(--chatgpt)', 'var(--gemini)'])}</g>`;
const fill = n => $('r').setAttribute('style', `width:${n * 5.6}px`);

let s = {}, on = { desktop: true, startup: false, update: true, data: false }, step = 0;
const row = (path, name, note, k) => `<div class="opt"><span>${esc(name)}<small class="where" title="${esc(path)}"><bdi>${esc(path)}</bdi></small><small>${esc(note)}</small></span>${k ? `<button class="b up" data-pick="${k}" aria-label="${esc(t('Change: {name}', { name }))}">${esc(t('Change'))}</button>` : ''}</div>`;
let how = 'usual', one = '', usual = {};
// Most people press Next, or want everything on another drive. Only a few want three places.
const WAYS = [['usual', 'Usual places'], ['one', 'One folder'], ['each', 'Choose each']];
function places() {
  const three = open => row(dirs.app, t('Program'), s.again ? t('It stays where it is.') : t('About 320 MB.'), !s.again && open && 'app') + row(dirs.data, t('Conversations and settings'), t('Only on this computer. A synced folder such as OneDrive can damage them.'), open && 'data') + row(dirs.files, t('Files your AIs make'), t('Each space gets its own folder in here.'), open && 'files');
  if (s.again) return three(true);
  const tabs = `<div class="seg3" role="group" aria-label="${esc(t('Where things go'))}">${WAYS.map(([k, n]) => `<button class="b" data-how="${k}" aria-pressed="${how === k}">${esc(t(n))}</button>`).join('')}</div>`;
  return tabs + (how !== 'one' ? three(how === 'each') : row(one, t('Everything in one folder'), t('Pick any drive or folder. Plait makes the rest inside it:'), 'one') + `<ul class="tree">${[[t('Program'), t('about 320 MB, replaced by updates')], [t('Conversations'), t('your chats and settings')], [t('Files'), t('what your AIs make')]].map(([n, note]) => `<li><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 18.500v-12h6l2 2.500h9v9.500z"/></svg><b>${esc(n)}</b><span>${esc(note)}</span></li>`).join('')}</ul>`);
}
let dirs = {};
const sw = (k, name, note) => `<div class="opt"><span id="l-${k}">${esc(name)}<small>${esc(note)}</small></span><button class="switch acc" role="switch" aria-checked="${on[k]}" aria-labelledby="l-${k}" data-k="${k}"><i></i></button></div>`;
const btn = (act, name, cls = '') => `<button class="b ${cls}" data-do="${act}">${esc(name)}</button>`;
const page = (h, p, more, acts) => { $('main').innerHTML = `<h1>${h}</h1>${p}${more}<div class="acts">${acts}</div>`; $('main').querySelector('.go')?.focus({ focusVisible: false }); };
function first() {
  if (kind === 'problem') return page(esc(tMsg(s.title)), `<p class="bad">${esc(tMsg(s.text))}</p>`, '', (s.back ? btn('back', t('Use the earlier copy')) : '') + btn('folder', t('Open data folder')) + btn('close', t('Close'), 'go acc'));
  if (kind === 'uninstall') return page(esc(t('Remove Plait?')), `<p>${esc(t('Files your AIs made in Documents stay where they are.'))}</p>`, sw('data', t('Also delete my conversations'), t('This cannot be undone. Settings and saved keys go too.')), btn('close', t('Keep Plait')) + btn('go', on.data ? t('Remove and delete') : t('Remove'), 'go no'));
  if (kind === 'setup') return step ? page(esc(t('How should it start?')), `<p>${esc(t('You can change these later.'))}</p>`, sw('desktop', t('Shortcut on the desktop'), t('You will also find Plait in the Start menu.')) + sw('startup', t('Open when Windows starts'), t('Off for most people.')) + sw('update', t('Update by itself'), t('Looks for a new version when Plait opens.')), btn('back', t('Back')) + btn('go', t('Install'), 'go acc'))
    : page(esc(s.again ? t('Install this version of Plait') : t('Where should things go?')), `<p>${esc(s.again ? t('It replaces the one you have. Your conversations stay.') : t('Not sure? Press Next.'))}</p>`, places() + '<p class="bad" id="fe" role="alert"></p>', btn('next', t('Next'), 'go acc'));
  page(esc(t('Updating Plait')), `<p class="count" id="n">${esc(t('Your conversations stay as they are.'))}</p>`, '', '');
}
function show(d) {
  if (d.busy) { $('x').disabled = true; if (kind !== 'update') page(esc(kind === 'uninstall' ? t('Removing Plait') : t('Installing Plait')), `<p class="count" id="n" role="status">${esc(t('Starting'))}</p>`, '', ''); if (kind === 'uninstall') fill(0); }
  if (d.percent !== undefined) { fill(d.percent); if ($('n')) $('n').textContent = `${d.percent}%`; }
  if (d.done) { $('x').disabled = false; if (kind === 'setup') page(esc(t('Plait is ready')), `<p>${esc(t('Open it from your desktop or the Start menu any time.'))}</p>`, '', btn('close', t('Close')) + btn('launch', t('Open Plait'), 'go acc')); if (kind === 'uninstall') page(esc(t('Plait is removed')), `<p>${esc(on.data ? t('Your conversations were deleted too.') : t('Your conversations are kept, in case you come back.'))}</p>`, '', btn('close', t('Close'), 'go acc')); }
  if (d.error) { $('x').disabled = false; fill(0); page(esc(t('That did not work')), `<p class="bad" role="alert">${esc(tMsg(d.error))}</p>`, '', btn('close', t('Close')) + btn('go', t('Try again'), 'go acc')); }
}
let inOne = {};
async function choose(kind) { const r = await setup.call('pick', { kind, dirs }); if (!r) return false; dirs = r.dirs; if (r.one) { one = r.one; inOne = r.dirs; } return true; }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'x') return setup.call('close');
  if (b.dataset.k) { on[b.dataset.k] = !on[b.dataset.k]; b.setAttribute('aria-checked', on[b.dataset.k]); if (kind === 'uninstall') document.querySelector('[data-do=go]').textContent = on.data ? t('Remove and delete') : t('Remove'); return; }
  if (b.dataset.how && b.dataset.how !== how) {
    const k = b.dataset.how; if (k === 'one' && !one) { if (!(await choose('one'))) return; } how = k; if (k === 'usual') dirs = { ...usual }; if (k === 'one') dirs = { ...inOne }; first(); return document.querySelector(`[data-how=${k}]`)?.focus();
  }
  if (b.dataset.pick) { if (await choose(b.dataset.pick)) first(); return; }
  if (b.dataset.do === 'back' && kind !== 'problem') { step = 0; return first(); }
  if (b.dataset.do === 'next') { b.disabled = true; const no = await setup.call('check', dirs); b.disabled = false; if (no) { $('fe').textContent = tMsg(no); return; } step = 1; return first(); }
  if (b.dataset.do) setup.call(b.dataset.do, { ...on, ...(kind === 'setup' && dirs) });
});
setup.on(show);
setup.call('state').then(x => { s = x || {}; if (typeof setLang === 'function') setLang(s.lang || 'en'); dirs = { app: s.target, data: s.data, files: s.files }; usual = { ...dirs }; first(); setup.call('ready'); });
