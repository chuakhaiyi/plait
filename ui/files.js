/* global $, I, ic, op, pop, shut, toast, oops, sure, esc, S, work, plait, view, composer, R, t */
/* exported fileUnder, fileOps, fileDo */
// The menu of a file: wherever one is named in the window, a right click offers the same things.
Object.assign(I, { away: 'M13 5h6v6M19 5l-8.500 8.500M16 13.500v3A2.500 2.500 0 0 1 13.500 19h-6A2.500 2.500 0 0 1 5 16.500v-6A2.500 2.500 0 0 1 7.500 8h3', at: 'M15.500 12a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0v1.500c0 1.300.900 2.200 2.100 2.200 1.500 0 2.400-1.500 2.400-3.700a8 8 0 1 0-3.200 6.400', route: 'M5 7l4.500 5L5 17M12 17.500h7' });
const PATHY = /^(?:[a-z]:[\\/]|\.{0,2}[\\/])?[^\n<>|"?*:]{1,240}$/i;
// What the pointer is on: { file } to look up, { page }, or null.
function named(x, y) {
  const e = document.elementFromPoint(x, y), w = work(), up = s => e?.closest(s); if (!e || R.v !== 'work' || !w?.full) return null; let b;
  if ((b = up('[data-path]'))) return { file: b.dataset.path };
  if ((b = up('[data-pf]'))) return { file: b.dataset.pf };
  if ((b = up('[data-view=file]'))) return { file: b.dataset.v };
  if ((b = up('[data-a=seeChange]'))) { const [key, i] = b.dataset.v.split('|'); return { file: w.segs.flatMap(s => s.m).find(m => m.key === key)?.files[i]?.f }; }
  if ((b = up('#who [data-a=file]'))) return { file: w.files[b.dataset.v]?.path };
  if ((b = up('[data-view=page]'))) return { page: b.dataset.v };
  if ((b = up('.you > small'))) { const c = document.caretPositionFromPoint(x, y), t = b.textContent, L = t.split(', '); let n = 0; const hit = L.length < 2 ? L[0] : L.find(s => (n += s.length + 2) > (c?.offset ?? 0)); return { file: w.files.findLast(f => f.name === hit)?.path }; }
  if ((b = up('.md a[href]'))) { const h = b.getAttribute('href'); if (/^(?:[a-z][a-z\d+.-]+:|#|\/\/)/i.test(h)) return null; try { return { file: decodeURIComponent(h.split('#')[0]) }; } catch { return null; } }
  if ((b = up('.md code, .thl p, .did p')) && !up('pre')) { const t = b.textContent.trim().replace(/:\d+(?:[:-]\d+)?$/, ''); return PATHY.test(t) && /[\\/.]/.test(t) ? { file: t } : null; }
  return null;
}
// Only a file that is there and that Plait may open for this chat gets the menu.
async function fileUnder(x, y) {
  const n = named(x, y); if (!n) return null; if (n.page) return n; if (!n.file) return null; const id = R.id;
  try { const f = await plait.fileAct(id, n.file, 'is'); return f && { ...f, id, file: n.file }; } catch { return null; }
}
const fileOps = f => f.page ? op('f-page', ic('vright'), esc(t('Open at the side'))) + op('f-save', ic('down'), esc(t('Save as a file')))
  : `<p class="fname" title="${esc(f.path)}">${esc(f.name)}</p>${op('f-side', ic('vright'), esc(t('Open at the side')))}${op('f-open', ic('away'), esc(t(f.runs ? 'Run it' : 'Open in its own program')))}${op('f-show', ic('tray'), esc(t('Show in folder')))}<hr>${op('f-path', ic('copy'), esc(t('Copy full path')))}${f.rel ? op('f-rel', ic('route'), esc(t('Copy short path'))) : ''}${$('ask') ? op('f-say', ic('at'), esc(t('Mention in the message'))) : ''}`;
async function fileDo(v, f, spot) {
  try {
    if (v === 'f-page') return view.page(R.id, f.page.split('|')[0], +f.page.split('|')[1] || undefined);
    if (v === 'f-save') return view.saveAs(f.page.split('|')[0], spot);
    if (v === 'f-side') return view.file(f.id, f.file, true);
    if (v === 'f-say') { const box = $('ask'); if (!box) return; const gap = box.s && !/\s/.test(box.v[box.s - 1]) ? ' ' : ''; box.focus(); box.put(`${gap}\`${f.rel || f.path}\` `, 'paste'); return; }
    if (v === 'f-open' && f.runs && !await sure(t('Run {name}?', { name: f.name }), t('This file is a program or a script. It can do anything on this computer that you can. Run it only if you know what it does.'), t('Run it'), true)) return;
    await plait.fileAct(f.id, f.file, v.slice(2), true); if (v === 'f-path' || v === 'f-rel') toast(t('Copied'));
  } catch (e) { oops(e); }
}
