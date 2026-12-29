/* global shots, $, esc, ic, op, pop, shut, sure, coord, toast, oops, plait, act, S, R:writable, moveTo, works, work, space, change, draw, clip, AI, spIcon, dialog, k, marked, DOMPurify, temml, mathRules, statement, calendar, due, saveSettings, clock, nm */
// Reading and keeping answers: formulas, code, changes, finding inside a conversation, export and saved passages.

/* ---------- text of an answer ---------- */
// Formulas and buttons are added after cleaning, so nothing an AI writes can make them. A formula's place is held by two private characters.
let sums = []; const hold = (t, wide) => `\ue000${sums.push([t, wide]) - 1}\ue001`;
marked.use(mathRules(hold));
// A full path would be taken for an unknown kind of address and dropped.
marked.use({ walkTokens(t) { if ((t.type === 'image' || t.type === 'link') && /^[a-z]:[\\/]/i.test(t.href)) t.href = 'plait-file/' + t.href.replace(/\\/g, '/'); else if (t.type === 'image' && /^file:\/\/\//i.test(t.href)) t.href = 'plait-file/' + t.href.slice(8); } });
const formula = ([t, wide]) => { const e = document.createElement(wide ? 'div' : 'span'); e.className = 'sum'; try { e.innerHTML = temml.renderToString(t, { displayMode: wide, trust: false, throwOnError: true }); } catch { const c = document.createElement('code'); c.textContent = t; e.replaceChildren(c); } return e; };
// AIs write full Windows paths as they are. Spaces and backslashes in one would end the link, so it gets the brackets Markdown wants. Code stays as it is.
const pathed = t => /\]\([^)\n]*[ \\]/.test(t) ? t.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((x, i) => i % 2 ? x : x.replace(/(\]\()[ \t]*((?:file:\/\/\/)?[a-z]:[\\/][^)\n<>"]*|[^)\n<>":]*\.(?:png|jpe?g|gif|webp|svg))[ \t]*\)/gi, (all, a, p) => /[ \\]/.test(p) ? `${a}<${p.trim().replace(/\\/g, '/')}>)` : all)).join('') : t;
function md(t, o) {
  sums = []; const box = DOMPurify.sanitize(marked.parse(pathed(String(t).replace(/[\ue000-\ue005]/g, '')), { gfm: true, breaks: true }).replaceAll('href="file:///', 'href="plait-file/'), { FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'textarea', 'option', 'optgroup', 'datalist', 'label', 'fieldset', 'legend', 'dialog', 'audio', 'video', 'map', 'area', 'marquee'], FORBID_ATTR: ['style', 'class', 'id', 'title', 'name', 'role', 'tabindex', 'popover', 'bgcolor', 'background', 'color', 'face'], ALLOW_ARIA_ATTR: false, ALLOW_DATA_ATTR: false, RETURN_DOM_FRAGMENT: true });
  if (sums.length) {
    const nodes = [], walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); while (walk.nextNode()) if (walk.currentNode.data.includes('\ue000')) nodes.push(walk.currentNode);
    for (const n of nodes) n.replaceWith(...n.data.split(/(\ue000\d+\ue001)/).filter(Boolean).map(x => x[0] === '\ue000' && sums[+x.slice(1, -1)] ? formula(sums[+x.slice(1, -1)]) : x));
    for (const e of box.querySelectorAll('[alt*="\ue000"]')) e.alt = e.alt.replace(/\ue000(\d+)\ue001/g, (_, i) => sums[+i]?.[0] || '');
  }
  for (const a of box.querySelectorAll('a[href]')) a.title = a.getAttribute('href'); // see where a link goes before pressing it
  shots.inText(box, o?.shown); reading(box, o);
  const out = document.createElement('div'); out.append(box); return out.innerHTML;
}

/* ---------- changes to files ---------- */
const lines = L => L.map(([c, t]) => c === '~' ? '<i class="gap"></i>' : `<span class="${c === '+' ? 'ad' : c === '-' ? 'de' : ''}">${c === ' ' ? ' ' : c} ${esc(t)}\n</span>`).join('');
const count = (a, d) => a === undefined ? '' : `<b class="ad">+${a}</b> <b class="de">−${d || 0}</b>`;
// A patch as Codex gives it. A new file comes as its plain text.
function patch(p) { const L = p.split('\n'); if (L.at(-1) === '') L.pop(); if (!L.some(l => l.startsWith('@@'))) return L.map(l => ['+', l]); const out = []; for (const l of L) { if (l.startsWith('@@')) out.push(['~', '']); else if (/^(---|\+\+\+) /.test(l) && !out.length) continue; else if ('+- '.includes(l[0] || ' ')) out.push([l[0] || ' ', l.slice(1)]); } return out[0]?.[0] === '~' ? out.slice(1) : out; }
const diffView = f => { const L = f.lines || patch(f.patch || ''), a = f.add ?? L.filter(l => l[0] === '+').length, d = f.del ?? L.filter(l => l[0] === '-').length; return `<div class="df"><p title="${esc(f.path)}">${ic('file')}<span>${esc(f.path.split(/[\\/]/).pop())}${f.to ? ` moves to ${esc(f.to)}` : ''}</span>${count(a, d)}</p><pre class="diff">${lines(L)}${f.more ? `<i class="gap"></i>${f.more} more lines, shown below\n` : ''}</pre></div>`; };
function filesCard(m) {
  const n = m.files.length, add = m.files.reduce((s, f) => s + (f.add || 0), 0), del = m.files.reduce((s, f) => s + (f.del || 0), 0);
  return `<details class="did chg"><summary class="soft">${ic('file')}${m.undone ? 'Taken back: ' : 'Changed '}${n === 1 ? esc(m.files[0].f) : `${n} files`} ${m.undone ? '' : count(add, del)}${m.check ? `<em class="ck ${m.check}">${({ passed: 'Checked', failed: 'Check failed', none: 'Not checked' })[m.check]}</em>` : ''}${ic('chev', 'chev')}</summary>${m.files.slice(0, 40).map((f, i) => `<button class="op" data-a="seeChange" data-v="${esc(m.key)}|${i}">${ic('file')}<span>${esc(f.f)}<small>${({ new: 'New', gone: 'Deleted', edit: 'Changed' })[f.how]}${f.sure ? '' : ', maybe not by this answer'}</small></span>${count(f.add, f.del)}</button>`).join('')}${n > 40 ? `<p>and ${n - 40} more</p>` : ''}${m.undone ? (m.left?.length ? `<p>Left as they are, because they changed since or could not be saved: ${esc(m.left.join(', '))}</p>` : '') : !m.files.some(f => f.sure) ? '<p>Plait is not sure that this answer made these changes, so it does not offer to undo them.</p>' : `<div class="acts"><button class="b up" data-a="undoFiles" data-v="${esc(m.key)}">${ic('back')}Undo these changes</button></div>`}</details>`;
}

/* ---------- finding inside a conversation ---------- */
const look = { list: [], at: 0 }, ranges = q => {
  const out = [], box = document.querySelector('.talk'), low = q.toLowerCase(); if (!box || !low) return out;
  // shortcut: a phrase that runs across bold or linked text is not found, join neighbouring text if people miss that
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode, t = n.data.toLowerCase(); if (t.length !== n.data.length) continue; for (let i = t.indexOf(low); i >= 0; i = t.indexOf(low, i + low.length)) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + low.length); out.push(r); } }
  return out;
};
// Messages off screen have a guessed height until they are drawn, so the place moves while scrolling to it. Look again until it stays.
function bring(el, block = 'center', left = 6) { if (!el.isConnected) return; el.scrollIntoView({ block }); if (left) setTimeout(bring, 40, el, block, left - 1); }
// Long messages of yours are cut off, with a button on the fade that opens them. What you opened stays open while the chat is redrawn.
const longs = (() => {
  const open = new Set(), key = id => `${R.id}|${id}`, words = t => { const n = t.trim().split(/\s+/).length; return n > 1 ? `${n.toLocaleString()} words` : `${t.length.toLocaleString()} characters`; };
  const show = (msg, on) => { msg.classList.toggle('all', on); msg.nextElementSibling?.matches('.unf') && msg.nextElementSibling.setAttribute('aria-expanded', on); };
  return {
    button: (t, id) => `<button class="b unf" data-a="unfold" data-v="${id}" aria-expanded="false" aria-controls="${id}">${ic('chev', 'chev')}<span>Show full message</span><span>Show less</span><small>${words(t)}</small></button>`,
    set(msg, on) { open[on ? 'add' : 'delete'](key(msg.id)); show(msg, on); if (!on && msg.getBoundingClientRect().top < 0) bring(msg, 'start', 2); },
    keep() { for (const k of open) if (k.startsWith(R.id + '|')) { const e = $(k.slice(R.id.length + 1)); if (e?.matches('.msg.long:not(.all)')) show(e, true); } },
    // One that waits to be read: its first words, and all of it when you press them.
    line: t => t.length > 160 || t.includes('\n') ? `<details class="qall"><summary><span>${esc(clip(t, 160))}</span><span>Show less</span>${ic('chev', 'chev')}</summary><p>${esc(t)}</p></details>` : `<span>${esc(t)}</span>`,
  };
})();
const unlook = () => { CSS.highlights.delete('found'); CSS.highlights.delete('now'); look.list = []; };
function lookAt(i) {
  const L = look.list; look.at = L.length ? (i + L.length) % L.length : 0; if ($('fn')) $('fn').textContent = L.length ? `${look.at + 1} of ${L.length}` : $('fq').value ? 'Not here' : ''; if (!L.length) return;
  const r = L[look.at], el = r.startContainer.parentElement; for (let d = el.closest('details:not([open])'); d; d = d.parentElement.closest('details:not([open])')) d.open = true; const cutOff1 = el.closest('.msg.long'); if (cutOff1) longs.set(cutOff1, true); else el.closest('.long')?.classList.add('all');
  CSS.highlights.set('now', new Highlight(r)); bring(el);
}
function lookFor(q, i = 0) { unlook(); look.list = ranges(q); CSS.highlights.set('found', new Highlight(...look.list)); lookAt(i); }
function finder(q = '') {
  if (R.v !== 'work') return act.find(); const b = $('inf'); draw(); // the whole conversation, not only the last screens
  if (!b.classList.contains('on')) { b.innerHTML = `<input id="fq" class="bare" placeholder="Find in this conversation" aria-label="Find in this conversation"><span id="fn" class="soft" aria-live="polite"></span><button class="b ico" data-a="fprev" aria-label="Previous" title="Previous" data-key="Shift Enter">${ic('up')}</button><button class="b ico" data-a="fnext" aria-label="Next" title="Next" data-key="Enter">${ic('down')}</button><button class="b ico" data-a="fshut" aria-label="Close" title="Close" data-key="Esc">${ic('shut')}</button>`; b.classList.add('on'); }
  if (q) $('fq').value = q; $('fq').focus(); $('fq').select(); lookFor($('fq').value.trim());
}
const unfind = () => { if (!$('inf').classList.contains('on')) return false; $('inf').classList.remove('on'); $('inf').innerHTML = ''; unlook(); return true; };
// Opens a search result at the message that holds the word.
let jump = null;
function land() {
  if (!jump || R.id !== jump.id) return; const { s, m, q } = jump; jump = null; const el = $(`m-${s}-${m}`); if (!el) return;
  for (let d = el.closest('details:not([open])'); d; d = d.parentElement.closest('details:not([open])')) d.open = true; const word = q.split(/\s+/).find(x => el.textContent.toLowerCase().includes(x)) || q;
  look.list = ranges(word); CSS.highlights.set('found', new Highlight(...look.list)); const i = look.list.findIndex(r => el.contains(r.startContainer)); if (i >= 0) { CSS.highlights.set('now', new Highlight(look.list[i])); bring(look.list[i].startContainer.parentElement); } else bring(el, 'start');
}

/* ---------- a list's own menu ---------- */
function rowMenu(id, x, y) {
  const w = works.get(id) || act.known(id); if (!w) return; const spot = { getBoundingClientRect: () => ({ left: x, top: y, bottom: y, width: 1 }), contains: () => false, isConnected: false };
  pop(spot, w.chat ? op('move', ic('tray'), 'Keep in a space') + op('export', ic('down'), 'Save as a file') : op('name', ic('pen'), 'Rename') + op('label', ic('tag'), 'Label', w.label || 'No label') + op('pin', ic('up'), w.pin ? 'Unpin' : 'Pin to the top') + op('move', ic('tray'), 'Move to a space') + op('export', ic('down'), 'Save as a file') + op('rep', ic('auto'), 'Repeat this') + op('del', ic('bin'), 'Delete'), v => {
    shut(); if (v === 'label') return act.label(id, spot); if (v === 'pin') return change(id, { pin: !w.pin }); if (v === 'export') return exportMenu(spot, { id }); if (v === 'del') return act.drop(id); if (v === 'rep') return act.repeat(id);
    if (v === 'move') return pop(spot, [...S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === w.sp)), w.chat ? '' : op('', spIcon(), 'Unfiled', '', !space(w.sp))].join('') || '<p class="soft" style="padding:10px">Make a space first.</p>', sp => { shut(); moveTo(id, sp); });
    pop(spot, `<label class="lbl" for="rn">New name</label><input class="fld" id="rn" maxlength="90" value="${esc(w.t)}">`, () => {}); $('rn').select(); $('rn').onkeydown = e => { if (e.key !== 'Enter') return; const t = e.target.value.trim(); shut(); if (t) change(id, { t }); };
  });
}
function exportMenu(el, what) { pop(el, '<p class="lbl">Save as</p>' + op('docx', ic('file'), 'Word document') + op('pdf', ic('file'), 'PDF') + op('md', ic('file'), 'Markdown'), async how => { shut(); try { const f = await plait.export(what, how); if (f) toast(`Saved ${f}.`, () => plait.showSaved(), 'Show'); } catch (e) { oops(e); } }); }

/* ---------- a whole space ---------- */
const paper = (title, note, text) => { const d = dialog(`<h2>${esc(title)}</h2><p class="soft hintx">${esc(note)}</p><textarea class="fld paper" id="pp" aria-label="${esc(title)}">${esc(text)}</textarea><div class="acts"><button type="button" class="b go acc" data-a="copyPaper">${ic('copy')}Copy</button><button type="button" class="b" data-a="shutPaper">Close</button></div>`, async () => {}); return d; };
const LINK = /https?:\/\/[^\s<>()[\]"'`\\|]+(?:\([^\s<>()]*\)[^\s<>()[\]"'`\\|]*)*/g;
// Web pages named in answers, with the words of the link as their title.
function sources(ws) {
  const out = new Map;
  for (const w of ws) for (const s of w.segs) for (const m of s.m) {
    if (!['ai', 'aside', 'page'].includes(m.r) || !m.t) continue; const named = new Map([...m.t.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)/g)].map(x => [x[2], x[1].replace(/[*_`]/g, '')]));
    for (let [u] of m.t.matchAll(LINK)) { u = u.replace(/[.,;:!?*_]+$/, ''); let h; try { h = new URL(u).hostname.replace(/^www\./, ''); } catch { continue; } const old = out.get(u); if (!old || (old.t === old.h && named.has(u))) out.set(u, { u, h, t: named.get(u) || h, at: m.at, w: w.t }); }
  }
  return [...out.values()];
}
const bib = L => { const used = new Set; return L.map(x => { let key = x.h.split('.').slice(-2)[0].replace(/\W/g, '') + new Date(x.at || Date.now()).getFullYear(), n = 0; const base = key; while (used.has(key)) key = base + String.fromCharCode(97 + n % 26) + (n++ > 25 ? n : ''); used.add(key); return `@online{${key},\n  title = {${x.t.replace(/[{}\\]/g, '')}},\n  url = {${x.u}},\n  urldate = {${new Date(x.at || Date.now()).toLocaleDateString('sv')}},\n}`; }).join('\n\n'); };
function about(s) {
  const kept = S.settings.keep.filter(x => x.sp === s.id), shelf = s.shelf || [];
  return `<details class="abt" ${about.open === s.id ? 'open' : ''}><summary><span>${ic('book')}What every AI should know here</span><small class="soft">${[s.about ? 'Instructions' : '', s.check ? 'A check' : '', shelf.length ? `${shelf.length} file${shelf.length > 1 ? 's' : ''}` : '', kept.length ? `${kept.length} saved` : ''].filter(Boolean).join(', ') || 'Nothing yet'}</small>${ic('chev', 'chev')}</summary>
  ${memory.row(s)}
  <label class="lbl" for="sab">Instructions for this space</label><textarea class="fld" id="sab" maxlength="4000" placeholder="For example: Use Harvard references. Explain steps, do not only give answers.">${esc(s.about || '')}</textarea>
  <div class="lbl">Files for every conversation here</div><div class="chips">${shelf.map((f, i) => `<button class="b chip" data-a="unshelve" data-v="${i}" title="Remove from this list. The file stays in the folder.">${ic('file')}${esc(f)}${ic('shut')}</button>`).join('')}<button class="b up" data-a="shelve">${ic('plus')}Add files</button></div>
  <label class="lbl" for="sck">Check to run after changes</label><input class="fld one" id="sck" maxlength="300" spellcheck="false" value="${esc(s.check || '')}" placeholder="For code, for example: npm test"><p class="soft hintx">The AIs see the real result, so they can fix what fails.${s.auto ? '' : ' Plait asks before it runs.'}</p>
  ${s.check ? `<div class="autock"><span>Run it without asking after every change<small class="soft">It runs code the AI just wrote, with your rights on this computer.</small></span><button class="switch" role="switch" data-a="autoCheck" aria-checked="${!!s.auto}" aria-label="Run the check without asking"><i></i></button></div>` : ''}
  ${kept.length ? `<div class="lbl">Saved passages</div>${kept.map(x => `<blockquote class="kept"><p>${esc(x.t)}</p><footer class="soft">${esc(x.from)}, ${esc(x.by || '')} ${works.has(x.work) ? `<button class="b" data-a="work" data-v="${esc(x.work)}">Open</button>` : ''}<button class="b" data-a="copyKept" data-v="${esc(x.id)}">Copy</button><button class="b" data-a="unkeep" data-v="${esc(x.id)}">Remove</button></footer></blockquote>`).join('')}` : ''}</details>`;
}
// Text you selected in an answer, kept with its space.
function keepPassage(text) {
  const w = work(), node = getSelection().anchorNode?.parentElement?.closest('[id^="m-"]'), i = node ? +node.id.split('-')[1] : w.segs.length - 1, m = node && w.segs[i]?.m[+node.id.split('-')[2]], x = { id: crypto.randomUUID(), sp: space(w.sp) ? w.sp : '', work: w.id, from: w.t, by: m?.r === 'you' ? 'you' : AI[m?.ai || w.segs[i]?.ai] || '', t: text.slice(0, 4000), at: Date.now() };
  S.settings.keep.unshift(x); saveSettings(); toast(x.sp ? `Saved in ${space(w.sp).name}.` : 'Saved. Move this conversation to a space to see it there.');
}
const rich = (el, text) => { const c = reading.bare(el.cloneNode(true)); return navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([c.innerHTML], { type: 'text/html' }) })]).then(() => toast('Copied'), () => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Could not copy. Select the text instead.'))); };

const moreAct = {
  copyCode(v, el) { navigator.clipboard.writeText(el.parentElement.querySelector('pre').textContent.replace(/\n$/, '')).then(() => toast('Copied'), () => toast('Could not copy. Select the text instead.')); },
  unfold(v, el) { const msg = v ? $(v) : el; if (!msg || (msg === el && (msg.classList.contains('all') || String(getSelection())))) return; /* a click in an open one, or one that marks text, is for reading */ longs.set(msg, !msg.classList.contains('all')); },
  async seeChange(v, el) { if (el.nextElementSibling?.matches('.diff')) return el.nextElementSibling.remove(); const [key, i] = v.split('|'); try { const c = (await plait.changed(R.id, key))[+i]; el.insertAdjacentHTML('afterend', `<pre class="diff">${c?.known ? lines(c.lines) : 'This file is not text, or is too large to show.'}</pre>`); } catch (e) { oops(e); } },
  async undoFiles(v) { if (!await sure('Undo these changes?', 'The files this answer wrote go back to how they were before it. Files changed since then, or that may be yours, are left alone.', 'Undo changes')) return; try { const left = await plait.undo(R.id, v); for (const s of work().segs) { const i = s.m.findIndex(m => m.key === v); if (i >= 0) s.m[i] = { ...s.m[i], undone: true, left }; } draw(); toast(left.length ? `Done, except ${left.length} that changed since.` : 'The files are back as they were.'); } catch (e) { oops(e); } },
  fnext() { lookAt(look.at + 1); }, fprev() { lookAt(look.at - 1); }, fshut() { unfind(); $('ask')?.focus(); },
  export(v, el) { exportMenu(el, R.v === 'space' ? { sp: R.id } : { id: R.id }); },
  async spmore(v, el) { const s = space(R.id); pop(el, (coord.has(s) ? '' : op('co', ic('coord'), 'Turn on the coordinator', 'It splits work into jobs and checks them')) + op('st', ic('pen'), 'AI-use statement', 'For everything in this space') + op('src', ic('globe'), 'Sources', 'Web pages the AIs named') + op('ex', ic('down'), 'Save as a file', 'All conversations here'), async x => { shut(); if (x === 'co') return act.coOn(); if (x === 'ex') return exportMenu(el, { sp: s.id }); const ws = await plait.whole({ sp: s.id }); if (!ws.length) return toast('Nothing here yet.'); if (x === 'st') return paper('AI-use statement', 'Written from your record. Check it against your course rules, and add what you checked and changed.', ws.map(w => w.statement || statement(w)).join('\n\n\n')); const L = sources(ws); if (!L.length) return toast('No web pages were named in this space.'); paper(`${L.length} source${L.length > 1 ? 's' : ''}`, 'In BibTeX, for Zotero, Overleaf and others. Open each page before you cite it: an AI can name a page that does not say what it claims.', bib(L)); }); },
  copyPaper(v, el) { navigator.clipboard.writeText($('pp').value).then(() => { el.textContent = 'Copied'; }); }, shutPaper(v, el) { el.closest('dialog').close(); },
  async shelve() { const f = await plait.pickFiles(); if (!f.length) return; about.open = R.id; try { await plait.shelve(R.id, f); } catch (e) { oops(e); } },
  async autoCheck() { const s = space(R.id); if (!s.auto && !await sure('Run it without asking?', `Plait then runs "${s.check}" after every change here. The command runs code an AI has just written, with your rights on this computer. Turn this on only for projects you trust.`, 'Turn on')) return; s.auto = !s.auto; about.open = s.id; saveSettings(); draw(); },
  unshelve(v) { const s = space(R.id); s.shelf.splice(+v, 1); about.open = s.id; saveSettings(); draw(); },
  copyKept(v) { navigator.clipboard.writeText(S.settings.keep.find(x => x.id === v).t).then(() => toast('Copied')); },
  unkeep(v) { const L = S.settings.keep, i = L.findIndex(x => x.id === v), x = L[i]; L.splice(i, 1); about.open = R.id; saveSettings(); draw(); toast('Removed.', () => { L.splice(i, 0, x); saveSettings(); draw(); }); },
  folder() { plait.openFolder(R.id); },
};
