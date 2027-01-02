/* global $, I, ic, esc, t, tMsg, AI, R, S, work, drafts, draft, page, storeDrafts, paint */
/* exported mention */
// Something from the chat that you point at in your message: a passage, or a file. In the box and in the chat it is a small tag.
// What is sent is plain text: a quote under your words. So every AI understands it, and waiting, editing, handing over and searching work as for any message.
// src/engine.js uses join and split too, so that a command inside a quoted passage is not taken for yours.
const mention = (() => {
  const MOST = 6000, HEAD = /^> \(Mentioned (?:passage(?:, written by (.*))?|file)\)$/, BLOCK = '> \\(Mentioned [^\\n]*\\)(?:\\n>[^\\n]*)+', TAIL = new RegExp(`(?:^|\\n\\n)(${BLOCK}(?:\\n\\n${BLOCK})*)$`);
  const one = x => x.file ? `> (Mentioned file)\n> ${x.file}` : `> (Mentioned passage${x.by ? `, written by ${x.by}` : ''})\n${x.t.split('\n').map(l => l ? `> ${l}` : '>').join('\n')}`;
  const join = (text, L = []) => [text, ...(L || []).map(one)].filter(Boolean).join('\n\n');
  // { text: your own words, list: what you mentioned, tail: the quotes as they stand in the message }
  function split(all) {
    all = String(all ?? ''); const m = TAIL.exec(all); if (!m) return { text: all, list: [], tail: '' };
    const list = m[1].split(/\n\n(?=> \(Mentioned )/).map(b => { const [h, ...L] = b.split('\n'), x = HEAD.exec(h), body = L.map(l => l.replace(/^> ?/, '')).join('\n'); return !x ? null : / file\)$/.test(h) ? { file: body } : { t: body, ...(x[1] && { by: x[1] }) }; });
    return list.includes(null) ? { text: all, list: [], tail: '' } : { text: all.slice(0, m.index), list, tail: all.slice(m.index) };
  }
  const label = x => x.file ? x.file.split(/[\\/]/).pop() : x.t.replace(/\s+/g, ' ').trim(), same = (a, b) => a.file === b.file && a.t === b.t;
  // One line for places that have no room for tags.
  const brief = all => { const { text, list } = split(all); return [text, ...list.map(x => `“${label(x).slice(0, 60)}${label(x).length > 60 ? '…' : ''}”`)].filter(Boolean).join(' '); };
  if (typeof document === 'undefined') return { join, split, brief };

  const inner = x => `${ic(x.file ? 'file' : 'at')}<span>${esc(label(x).slice(0, 120))}</span>`;
  // In the box: a tag that a click takes away.
  const tags = L => (L || []).map((x, i) => `<button type="button" class="b chip ment" data-a="unmention" data-v="${i}" title="${esc(x.file || x.t.slice(0, 600))}" aria-label="${esc(t('Remove {name}', { name: label(x).slice(0, 80) }))}">${inner(x)}${ic('shut')}</button>`).join('');
  // In a message that was sent: a passage opens with a click, a file has the same menu as everywhere.
  const sent = (L, under) => L.length ? `<div class="ments${under ? ' under' : ''}">${L.map(x => x.file ? `<span class="chip ment" data-path="${esc(x.file)}" title="${esc(x.file)}">${inner(x)}</span>` : `<details class="ment"><summary class="chip">${inner(x)}</summary><p>${x.by ? `<b>${esc(x.by === 'you' ? t('You') : x.by)}</b>` : ''}${esc(x.t)}</p></details>`).join('')}</div>` : '';
  function add(x) {
    const box = $('ask'); if (!box) return; if (x.t) { x.t = x.t.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(); if (x.t.length > MOST) x.t = x.t.slice(0, MOST - 1).replace(/[\ud800-\udbff]$/, '') + '…'; }
    const d = draft(), L = d.q ||= []; if (!L.some(y => same(x, y))) L.push(x); d.at = Date.now(); storeDrafts(); paint(); box.focus({ preventScroll: true });
  }
  // Who wrote the selected text.
  function author(node) { const e = node?.parentElement?.closest('[id^="m-"]'), w = work(); if (!e || !w) return ''; const [, i, j] = e.id.split('-'), m = w.segs[i]?.m[j]; return m?.r === 'you' ? 'you' : AI[m?.ai || w.segs[i]?.ai] || ''; }
  // The selected text, when it can be mentioned: in the chat, or in a file open beside it.
  function chosen() {
    const g = getSelection(); if (R.v !== 'work' || !$('ask') || g.isCollapsed || !g.rangeCount) return null; const at = n => (n?.nodeType === 1 ? n : n?.parentElement)?.closest('.talk, #view'), a = at(g.anchorNode); if (!a || at(g.focusNode) !== a) return null;
    const txt = g.toString().trim(); return txt ? { t: txt, by: a.id === 'view' ? a.querySelector('[aria-selected=true]')?.textContent.trim() || '' : author(g.anchorNode) } : null;
  }
  // A small button beside the selection, so nobody has to know of the right click.
  let pill = null; const hide = () => { pill?.remove(); pill = null; };
  function offer() {
    const x = chosen(); hide(); if (!x) return; const g = getSelection(), L = [...g.getRangeAt(0).getClientRects()].filter(r => r.width > 1); if (!L.length) return; const r = L.at(-1);
    pill = document.createElement('button'); pill.type = 'button'; pill.className = 'b sayit'; pill.innerHTML = `${ic('at')}<span>${esc(t('Mention in the message'))}</span>`; document.body.append(pill);
    const w = pill.offsetWidth, h = pill.offsetHeight, low = r.bottom + 8 + h < innerHeight; pill.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w / 2))}px`; pill.style.top = `${low ? r.bottom + 8 : Math.max(8, L[0].top - h - 8)}px`;
    pill.onpointerdown = e => e.preventDefault(); pill.onclick = () => { hide(); add(x); getSelection().removeAllRanges(); $('ask').focus({ preventScroll: true }); };
  }
  document.addEventListener('pointerup', e => { if (e.button === 0 && !e.target.closest?.('.sayit')) setTimeout(offer); });
  document.addEventListener('keyup', e => { if (e.key === 'Shift' || (e.shiftKey && /^(Arrow|Home|End|Page)/.test(e.key))) offer(); });
  document.addEventListener('selectionchange', () => { if (pill && getSelection().isCollapsed) hide(); });
  document.addEventListener('scroll', hide, true); document.addEventListener('contextmenu', hide, true); document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  return { join, split, brief, tags, sent, add, chosen, author };
})();
if (typeof module !== 'undefined') module.exports = mention;
