/* global setup */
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
const row = (path, name, note, k) => `<div class="opt"><span>${name}<small class="where" title="${esc(path)}"><bdi>${esc(path)}</bdi></small><small>${note}</small></span>${k ? `<button class="b up" data-pick="${k}" aria-label="Change: ${name}">Change</button>` : ''}</div>`;
let how = 'usual', one = '', usual = {};
// Most people press Next, or want everything on another drive. Only a few want three places.
const WAYS = [['usual', 'Usual places'], ['one', 'One folder'], ['each', 'Choose each']];
function places() {
  const three = open => row(dirs.app, 'Program', s.again ? 'It stays where it is.' : 'About 320 MB.', !s.again && open && 'app') + row(dirs.data, 'Conversations and settings', 'Only on this computer. A synced folder such as OneDrive can damage them.', open && 'data') + row(dirs.files, 'Files your AIs make', 'Each space gets its own folder in here.', open && 'files');
  if (s.again) return three(true);
  const tabs = `<div class="seg3" role="group" aria-label="Where things go">${WAYS.map(([k, n]) => `<button class="b" data-how="${k}" aria-pressed="${how === k}">${n}</button>`).join('')}</div>`;
  return tabs + (how !== 'one' ? three(how === 'each') : row(one, 'Everything in one folder', 'Pick any drive or folder. Plait makes the rest inside it:', 'one') + `<ul class="tree">${[['Program', 'about 320 MB, replaced by updates'], ['Conversations', 'your chats and settings'], ['Files', 'what your AIs make']].map(([n, t]) => `<li><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.500 18.500v-12h6l2 2.500h9v9.500z"/></svg><b>${n}</b><span>${t}</span></li>`).join('')}</ul>`);
}
let dirs = {};
const sw = (k, name, note) => `<div class="opt"><span id="l-${k}">${name}<small>${note}</small></span><button class="switch acc" role="switch" aria-checked="${on[k]}" aria-labelledby="l-${k}" data-k="${k}"><i></i></button></div>`;
const btn = (act, name, cls = '') => `<button class="b ${cls}" data-do="${act}">${name}</button>`;
const page = (h, p, more, acts) => { $('main').innerHTML = `<h1>${h}</h1>${p}${more}<div class="acts">${acts}</div>`; $('main').querySelector('.go')?.focus({ focusVisible: false }); };
function first() {
  if (kind === 'problem') return page(esc(s.title), `<p class="bad">${esc(s.text)}</p>`, '', (s.back ? btn('back', 'Use the earlier copy') : '') + btn('folder', 'Open data folder') + btn('close', 'Close', 'go acc'));
  if (kind === 'uninstall') return page('Remove Plait?', '<p>Files your AIs made in Documents stay where they are.</p>', sw('data', 'Also delete my conversations', 'This cannot be undone. Settings and saved keys go too.'), btn('close', 'Keep Plait') + btn('go', on.data ? 'Remove and delete' : 'Remove', 'go no'));
  if (kind === 'setup') return step ? page('How should it start?', '<p>You can change these later.</p>', sw('desktop', 'Shortcut on the desktop', 'You will also find Plait in the Start menu.') + sw('startup', 'Open when Windows starts', 'Off for most people.') + sw('update', 'Update by itself', 'Looks for a new version when Plait opens.'), btn('back', 'Back') + btn('go', 'Install', 'go acc'))
    : page(s.again ? 'Install this version of Plait' : 'Where should things go?', `<p>${s.again ? 'It replaces the one you have. Your conversations stay.' : 'Not sure? Press Next.'}</p>`, places() + '<p class="bad" id="fe" role="alert"></p>', btn('next', 'Next', 'go acc'));
  page('Updating Plait', '<p class="count" id="n">Your conversations stay as they are.</p>', '', '');
}
function show(d) {
  if (d.busy) { $('x').disabled = true; if (kind !== 'update') page(kind === 'uninstall' ? 'Removing Plait' : 'Installing Plait', '<p class="count" id="n" role="status">Starting</p>', '', ''); if (kind === 'uninstall') fill(0); }
  if (d.percent !== undefined) { fill(d.percent); if ($('n')) $('n').textContent = `${d.percent}%`; }
  if (d.done) { $('x').disabled = false; if (kind === 'setup') page('Plait is ready', '<p>Open it from your desktop or the Start menu any time.</p>', '', btn('close', 'Close') + btn('launch', 'Open Plait', 'go acc')); if (kind === 'uninstall') page('Plait is removed', `<p>${on.data ? 'Your conversations were deleted too.' : 'Your conversations are kept, in case you come back.'}</p>`, '', btn('close', 'Close', 'go acc')); }
  if (d.error) { $('x').disabled = false; fill(0); page('That did not work', `<p class="bad" role="alert">${esc(d.error)}</p>`, '', btn('close', 'Close') + btn('go', 'Try again', 'go acc')); }
}
let inOne = {};
async function choose(kind) { const r = await setup.call('pick', { kind, dirs }); if (!r) return false; dirs = r.dirs; if (r.one) { one = r.one; inOne = r.dirs; } return true; }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'x') return setup.call('close');
  if (b.dataset.k) { on[b.dataset.k] = !on[b.dataset.k]; b.setAttribute('aria-checked', on[b.dataset.k]); if (kind === 'uninstall') document.querySelector('[data-do=go]').textContent = on.data ? 'Remove and delete' : 'Remove'; return; }
  if (b.dataset.how && b.dataset.how !== how) {
    const k = b.dataset.how; if (k === 'one' && !one) { if (!(await choose('one'))) return; } how = k; if (k === 'usual') dirs = { ...usual }; if (k === 'one') dirs = { ...inOne }; first(); return document.querySelector(`[data-how=${k}]`)?.focus();
  }
  if (b.dataset.pick) { if (await choose(b.dataset.pick)) first(); return; }
  if (b.dataset.do === 'back' && kind !== 'problem') { step = 0; return first(); }
  if (b.dataset.do === 'next') { b.disabled = true; const no = await setup.call('check', dirs); b.disabled = false; if (no) { $('fe').textContent = no; return; } step = 1; return first(); }
  if (b.dataset.do) setup.call(b.dataset.do, { ...on, ...(kind === 'setup' && dirs) });
});
setup.on(show);
setup.call('state').then(x => { s = x || {}; dirs = { app: s.target, data: s.data, files: s.files }; usual = { ...dirs }; first(); setup.call('ready'); });
