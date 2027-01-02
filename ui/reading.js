/* global bunchesOf, $, I, ic, marked, toast, reduced, codeHtml, langName, t, locale */
// How an answer looks. This gives shape to the words and never changes, removes or moves one. Anything the app itself says here is drawn from an
// attribute, so that finding in a conversation and copying an answer see only the answer. An AI cannot write a class, an id or a button: md() takes them out first.
const reading = (() => {
  Object.assign(I, { info: 'M12 4a8 8 0 1 0 8 8M18.900 8A8 8 0 0 0 15.500 4.800M12 11.200v5M12 7.800h.01', warn: 'M10.300 5.300 3.900 16.600c-.7 1.200.2 2.900 1.700 2.900h12.800c1.500 0 2.400-1.700 1.700-2.900L13.700 5.300c-.7-1.300-2.700-1.300-3.400 0M12 9.500v4M12 16.500h.01', wrap: 'M4 6.500h16M4 12h12.500a3 3 0 0 1 0 6H12M14 15.500 11.500 18l2.500 2.500M4 18h4', sort: 'M8 5v14M4.500 15.500C6 16.200 7.300 17.400 8 19c.7-1.600 2-2.800 3.500-3.500M16 19V5M12.500 8.500C14 7.800 15.300 6.600 16 5c.7 1.600 2 2.800 3.500 3.500' });
  const KEEP = 28, HEADS = 'h1,h2,h3,h4,h5,h6,.rd-h', make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const button = (act, icon, name, cls = '') => { const b = make('button', `b ico ${cls}`); b.type = 'button'; b.dataset.a = act; b.title = name; b.setAttribute('aria-label', name); b.innerHTML = ic(icon); return b; };

  /* ---------- Markdown the cleaner would lose: the language of code, ticked boxes, ==marks== ---------- */
  // Held by private characters, like the formulas in extras.js. \ue002 language \ue003, \ue004 an open box, \ue005 a ticked one.
  const safe = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), MARK = /^==(?=[^\s=])([^\n=]*[^\s=])==(?!=)/;
  const rules = {
    renderer: { code: ({ text, lang, escaped }) => `<pre><code>\ue002${safe((lang || '').trim().split(/\s/)[0])}\ue003${escaped ? text : safe(text)}\n</code></pre>\n`, checkbox: ({ checked }) => checked ? '\ue005' : '\ue004' },
    extensions: [{ name: 'mark', level: 'inline', start(s) { if (!s.includes('==')) return; const i = s.search(/(?<![\w=])==(?=[^\s=])/); return i < 0 ? undefined : i; }, tokenizer(s) { const m = MARK.exec(s); if (m) return { type: 'mark', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) }; }, renderer(t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>`; } }],
  };
  marked.use(rules);

  /* ---------- paragraphs ---------- */
  // A long paragraph gets a small gap after a sentence. Only what is already written decides, so a gap never moves while an answer grows.
  const END = /[.!?…]["'”’)\]]*[ \u00a0]+(?=["'“‘(]?[\p{Lu}\d]|$)|[。！？]["”』」）]*(?=.)/gu, SHORTER = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|al|Dr|Mr|Mrs|Ms|Prof|St|No|Fig|Eq|Ch|Sec|Vol|pp?|ca|approx|\p{Lu})\.$/u, WIDE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/, BLOCK = /^(?:UL|OL|P|DIV|PRE|TABLE|BR|BLOCKQUOTE|DETAILS)$/;
  function split(e) {
    const all = e.textContent; if (all.length < 180) return; const half = WIDE.test(all.slice(0, 200)) ? 2 : 1; let run = 0, goal = 360 / half;
    for (const n of [...e.childNodes]) {
      if (n.nodeType !== 3) { run = BLOCK.test(n.nodeName) ? 0 : run + n.textContent.length; continue; }
      const t = n.data; let node = n, at = 0, m; END.lastIndex = 0;
      while ((m = END.exec(t))) {
        const cut = END.lastIndex; if (run + cut - at < goal || (cut === t.length && (!n.nextSibling || BLOCK.test(n.nextSibling.nodeName))) || SHORTER.test(t.slice(Math.max(0, m.index - 8), m.index + 1))) continue;
        const rest = node.splitText(cut - at), space = node.splitText(node.data.trimEnd().length); rest.before(make('span', 'rd-gap', space)); node = rest; at = cut; // the space stays, inside the gap, for people who select and copy run = 0; goal = 240 / half;
      }
      run += t.length - at;
    }
  }

  /* ---------- notes and warnings ---------- */
  const KIND = { note: 'note', info: 'note', tip: 'tip', hint: 'tip', important: 'point', 'key point': 'point', 'key takeaway': 'point', takeaway: 'point', 'bottom line': 'point', 'in short': 'point', 'tl;dr': 'point', remember: 'point', warning: 'warn', caution: 'warn', danger: 'warn', careful: 'warn' }, ICON = { note: 'info', tip: 'bulb', point: 'tag', warn: 'warn' };
  const SAID = new RegExp(`^(\\p{Extended_Pictographic}?\\ufe0f?\\s*)(${Object.keys(KIND).join('|')})\\s*:`, 'iu'), GIT = /^\[!(note|info|tip|important|warning|caution)\][ \t]*/i;
  function call(e, kind) { const box = make('div', `rd-call rd-${kind}`), inner = make('div'); box.setAttribute('role', 'note'); box.innerHTML = ic(ICON[kind]); box.append(inner); e.replaceWith(box); inner.append(...(e.nodeName === 'BLOCKQUOTE' ? e.childNodes : [e])); }
  function label(p) {
    const m = SAID.exec(p.textContent.slice(0, 40)); if (!m) return ''; const first = p.firstChild, bold = first.nodeType === 3 && !first.data.slice(m[1].length).trim() ? first.nextSibling : first;
    if (bold?.nodeName === 'STRONG' || bold?.nodeName === 'B') bold.className = 'rd-tag'; else if (first.nodeType === 3 && first.data.length >= m[0].length) { const rest = first.splitText(m[0].length), word = first.splitText(m[1].length); rest.before(make('strong', 'rd-tag', word)); } else return '';
    return KIND[m[2].toLowerCase()];
  }
  // What the user can do next, as a card. A line goes into the message box when it is pressed. One that starts with "You:" is theirs to do.
  function next(q) {
    const box = make('div', 'rd-next'), L = [...q.querySelectorAll('li')].map(l => l.textContent.trim()).filter(Boolean).slice(0, 5); if (!L.length) return false;
    box.append(make('p', '', t('What next')), ...L.map(txt => { const own = /^you\s*:\s*/i.exec(txt), e = make(own ? 'div' : 'button'); e.innerHTML = `${ic(own ? 'who' : 'back')}<span></span>`; const s = e.lastChild; if (own) { txt = txt.slice(own[0].length); s.append(txt[0].toUpperCase() + txt.slice(1), make('small', '', t('For you to do'))); } else { e.type = 'button'; e.dataset.a = 'nextStep'; e.title = t('Put this in the message box'); e.firstChild.style.transform = 'scaleX(-1)'; s.append(txt); e.insertAdjacentHTML('beforeend', ic('chev', 'chev')); } return e; }));
    q.replaceWith(box); return true;
  }
  function quote(q) {
    const p = q.firstElementChild;
    if (p?.nodeName === 'P') {
      if (/^\[!next\]/i.test(p.textContent)) { if (!next(q)) q.remove(); return; }
      const m = p.firstChild?.nodeType === 3 && GIT.exec(p.firstChild.data);
      if (m) {
        p.firstChild.data = p.firstChild.data.slice(m[0].length); if (p.childNodes[1]?.nodeName === 'BR' && !p.firstChild.data) p.childNodes[1].remove();
        const kind = KIND[m[1].toLowerCase()]; p.before(make('strong', 'rd-tag rd-own', t(m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()))); if (!p.textContent.trim() && !p.children.length) p.remove(); call(q, kind); return;
      }
      const kind = label(p); if (kind) { call(q, kind); return; }
    }
    q.append(button('copyQuote', 'copy', t('Copy'), 'rd-qcopy'));
  }
  function para(p) {
    const n = p.textContent.length, one = p.childNodes.length === 1 && p.firstChild;
    if (one && one.nodeName === 'STRONG' && n <= 90 && !/[.,;!]$/.test(p.textContent)) { p.className = 'rd-h'; p.setAttribute('role', 'heading'); p.setAttribute('aria-level', '4'); return; } // a line that is all bold is a heading by another name
    const kind = label(p); if (kind) { call(p, kind); return; }
    if (n >= 25 && n <= 190 && !/[:!?]\s*$/.test(p.textContent) && !p.querySelector('img,.sum')) p.className = 'rd-lead';
  }

  /* ---------- lists, tables, code ---------- */
  function list(l) {
    const li = l.firstElementChild, in1 = li?.firstElementChild?.nodeName === 'P' ? li.firstElementChild : li, b = in1?.firstChild;
    if (b?.nodeName === 'STRONG' && (/[:：]\s*$/.test(b.textContent) || /^\s*[:：–—-]/.test(b.nextSibling?.data || ''))) l.classList.add('rd-terms');
    if (l.nodeName === 'OL') return; // boxes belong to plain lists
    for (const x of l.children) { const txt = (x.firstElementChild?.nodeName === 'P' && !x.firstChild.data?.trim() ? x.firstElementChild : x).firstChild; if (txt?.nodeType !== 3 || !/^[\ue004\ue005]/.test(txt.data)) continue; const done = txt.data[0] === '\ue005', box = make('span', 'rd-box'); txt.data = txt.data.slice(1); box.setAttribute('role', 'img'); box.setAttribute('aria-label', done ? t('Done') : t('Not done')); if (done) box.innerHTML = ic('ok'); txt.before(box); x.className = done ? 'rd-do rd-done' : 'rd-do'; }
  }
  const NUMBER = /^[~≈<>≤≥±+\-−]?\s?(?:[$€£¥₹]|US\$|RM\s?)?\s?[+\-−]?\d[\d.,\u00a0 ]*(?:\s?[%‰°×]|\s?[a-zA-Zµ°/%²³]{1,6})?$/, NONE = /^(?:[-–—−]|n\/?a)?$/i;
  function table(tbl, live) {
    const wrap = make('div', 'rd-tab'), scroll = make('div', 'rd-scroll'), rows = [...tbl.rows], head = tbl.tHead?.rows[0]; tbl.replaceWith(wrap); scroll.append(tbl); wrap.append(scroll); if (!head) return;
    const body = rows.slice(1); if (body.length > 15) wrap.classList.add('rd-tall');
    [...head.cells].forEach((h, c) => {
      const cells = body.map(r => r.cells[c]).filter(Boolean), said = cells.map(x => x.textContent.trim()).filter(x => !NONE.test(x)), right = said.length > 0 && said.every(x => x.length < 24 && NUMBER.test(x)); if (right) for (const x of [h, ...cells]) if (!x.align) x.className = 'rd-n'; if (said.some(x => x.length > 26)) h.className = 'rd-w'; // words need room, or a narrow window makes them a tall thin strip
     
      if (!live && body.length > 2 && h.textContent.trim()) { h.append(button('sortTable', 'sort', t('Sort by {col}', { col: h.textContent.trim().slice(0, 60) }), 'rd-sort')); h.setAttribute('aria-sort', 'none'); }
    });
    wrap.append(button('copyTable', 'copy', t('Copy table'), 'rd-copy'));
  }
  function code(p, end) {
    const c = p.querySelector('code') || p, m = /^\ue002([^\ue003]*)\ue003/.exec(c.textContent), box = make('div', 'cb');
    if (m) { const txt = c.textContent.slice(m[0].length), rawLang = m[1].trim().toLowerCase().split(/[\s,{:]/)[0].replace(/^\./, ''), name = langName(m[1]), shell = /^(?:sh|bash|zsh|shell|console|shellscript|fish|dockerfile|makefile|make|docker|ps1|powershell|pwsh|psm1|psd1|bat|cmd|batch)$/.test(rawLang) || /^(?:Shell|PowerShell|Batch)$/.test(name); const cut = end ? txt.split('\n').slice(0, -60).join('\n').length : 0; // while a long block grows only its last lines are in view, so only they get colours
      if (txt.length < 120000) { c.innerHTML = codeHtml(txt.slice(cut), m[1]); if (cut) c.prepend(txt.slice(0, cut)); } else c.textContent = txt; if (name && !shell) { box.classList.add('rd-bar'); box.dataset.t = name; } } // shortcut: code over 120 KB stays one colour, so that the page keeps its speed
    const rows = c.textContent.replace(/\n$/, '').split('\n'); p.replaceWith(box); box.append(p);
    if (rows.length > KEEP) { box.classList.add('long'); const b = make('button', 'b rd-more'); b.type = 'button'; b.dataset.a = 'openCode'; b.dataset.t = t('Show all {n} lines', { n: rows.length.toLocaleString(locale()) }); b.dataset.less = t('Show less'); b.setAttribute('aria-label', b.dataset.t); b.setAttribute('aria-expanded', 'false'); box.append(b); }
    if (rows.some(r => r.length > 62)) { const b = button('wrapCode', 'wrap', t('Wrap long lines'), 'rd-wrap'); b.setAttribute('aria-pressed', 'false'); box.append(b); }
    box.append(button('copyCode', 'copy', t('Copy code')));
  }
  const KEY = /^(?:(?:Ctrl|Control|Cmd|Command|Alt|Option|Shift|Win|Windows|Meta|Super|Fn)(?: ?\+ ?[A-Za-z0-9]{1,9}| ?\+ ?[^\sA-Za-z0-9]){1,3}|Enter|Esc|Escape|Tab|Backspace|Delete|Space|Home|End|Page ?(?:Up|Down)|F(?:[1-9]|1[0-2])|[⌘⌥⇧⌃][\w⌘⌥⇧⌃ +]{1,8})$/;
  // Where a link goes, for a link that opens a list item or stands alone. Inside a sentence the words come first, and the tooltip has the address.
  function site(a) { const p = a.parentElement, alone = !a.previousSibling && (p?.nodeName === 'LI' || (p?.nodeName === 'P' && (p.parentElement?.nodeName === 'LI' || p.childNodes.length === 1))); if (!alone) return; try { const u = new URL(a.getAttribute('href')), h = u.hostname.replace(/^www\./, ''); if (/^https?:$/.test(u.protocol) && h && !a.textContent.toLowerCase().includes(h)) a.dataset.t = h; } catch { /* not an address */ } }

  // The pass itself, over cleaned html. With live, an answer that is still being written gets the same shapes without the tools that need all of it. With end, this is the block that grows.
  function reading(box, { live = false, end = false } = {}) {
    const all = s => box.querySelectorAll(s);
    for (const p of all('pre')) code(p, end);
    for (const c of all('code')) if (c.textContent.length < 32 && c.parentElement?.nodeName !== 'PRE' && KEY.test(c.textContent)) c.className = 'rd-key';
    for (const l of all('ul,ol')) list(l);
    for (const tbl of all('table')) table(tbl, live);
    for (const a of all('a[href]')) site(a);
    for (const e of [...box.children]) if (e.nodeName === 'P') para(e); else if (e.nodeName === 'OL') e.classList.add('rd-steps');
    for (const e of [...all('blockquote')]) if (!e.parentElement?.closest('blockquote')) quote(e);
    for (const e of all('p:not(.rd-h),li')) split(e);
    if (!live && box.textContent.length > 1800) { const h = [...box.children].filter(e => e.matches(HEADS)); if (h.length > 2) for (const e of h) { const b = button('foldPart', 'chev', t('Fold this part'), 'rd-fb'); b.setAttribute('aria-expanded', 'true'); e.append(b); } }
    return box;
  }
  reading.rules = rules;

  /* ---------- while an answer is written ---------- */
  // Closes bold, code and links that are half written, so their marks do not flash by. For the last block only.
  reading.mend = t => {
    if (/^ {0,3}(?:```|~~~|\$\$|\\\[|<)|^(?: {4}|\t)/.test(t)) return t;
    const link = t.lastIndexOf(']('), open = link < 0 ? -1 : t.lastIndexOf('[', link); if (open >= 0 && !/[)\n]/.test(t.slice(link)) && (t.slice(0, open).split('`').length % 2)) t = t.slice(0, t[open - 1] === '!' ? open - 1 : open) + t.slice(open + 1, link);
    if (t.split('`').length % 2 === 0) return t.endsWith('`') ? t.slice(0, -1) : t + '`';
    const bold = t.replace(/`[^`]*`/g, '').split('**').length % 2 === 0; if (bold) return /\*\*$/.test(t) ? t.slice(0, -2) : t.endsWith('*') ? t + '*' : t.replace(/\s+$/, '') + '**'; return t;
  };
  // Lets a new block appear softly. The last block is drawn again for every few words, so it goes on from where its appearance was.
  reading.grow = el => { const n = el.childNodes.length, now = performance.now(); if (n !== el._n) { el._n = n; el._at = now; } const e = el.lastElementChild; if (e && now - el._at < 400) { e.classList.add('rd-new'); e.style.animationDelay = `${el._at - now}ms`; } };
  // A copy of an answer for other programs, without the parts that are only for this window.
  reading.bare = el => { el.querySelectorAll('button,svg,.rd-fold>summary').forEach(x => x.remove()); el.querySelectorAll('pre i,.rd-fold,.rd-gap').forEach(x => x.replaceWith(...x.childNodes)); el.querySelectorAll('.rd-box').forEach(x => x.replaceWith(x.closest('.rd-do')?.classList.contains('rd-done') ? '☑ ' : '☐ ')); el.querySelectorAll('*').forEach(x => { for (const a of ['class', 'style', 'role', 'aria-sort', 'aria-level', 'data-t', 'data-less', 'title']) x.removeAttribute(a); }); return el; };

  /* ---------- pressing things ---------- */
  const value = s => { const m = /[+\-−]?\s?[$€£¥₹]?\s?\d[\d,\u00a0 ]*(?:\.\d+)?/.exec(s); if (!m) return -Infinity; const n = +m[0].replace(/−/g, '-').replace(/[^\d.-]/g, ''), u = s.slice(m.index + m[0].length).trim()[0]; return n * ({ k: 1e3, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[u] || 1); };
  const calm = () => reduced.matches || document.documentElement.classList.contains('still');
  const level = h => +h.nodeName[1] || 7;
  const inlineText = el => [...el.childNodes].map(x => x.nodeName === 'BR' ? '\n' : x.nodeType === 3 ? x.data : x.nodeName === 'UL' || x.nodeName === 'OL' ? '' : inlineText(x)).join('').trim();
  const quoteText = el => {
    const out = [], walk = (node, pad = '') => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { const t = c.data.trim(); if (t) out.push(pad + t); continue; }
        const n = c.nodeName;
        if (n === 'OL' || n === 'UL') {
          [...c.children].forEach((li, i) => {
            const pre = n === 'OL' ? `${i + 1}. ` : '- ', t = inlineText(li).replace(/[ \t]+/g, ' ');
            if (t) out.push(pad + pre + t);
            for (const sub of li.children) if (sub.nodeName === 'UL' || sub.nodeName === 'OL') walk({ childNodes: [sub] }, pad + '  ');
          });
        }
        else if (n === 'PRE') { out.push(c.textContent.replace(/\n$/, '')); }
        else if (n === 'BLOCKQUOTE') { walk(c, pad); }
        else if (n === 'P' || /^H[1-6]$/.test(n)) { const t = inlineText(c); if (t) out.push(pad + t); }
        else { const t = inlineText(c); if (t) out.push(pad + t); }
      }
    };
    walk(el);
    return out.join('\n\n');
  };
  reading.act = {
    nextStep(v, b) { const box = $('ask'); if (!box) return; const x = b.querySelector('span').textContent; box.value = box.value.trim() ? `${box.value.trimEnd()}\n${x}` : x; box.focus(); box.setSelectionRange(box.value.length, box.value.length); box.dispatchEvent(new InputEvent('input', { bubbles: true })); },
    copyQuote(v, b) { const q = b.closest('blockquote'); if (!q) return; const box = reading.bare(q.cloneNode(true)), text = quoteText(box); navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([box.innerHTML], { type: 'text/html' }) })]).then(() => toast(t('Copied')), () => navigator.clipboard.writeText(text).then(() => toast(t('Copied')), () => toast(t('Could not copy. Select the text instead.')))); },
    wrapCode(v, b) { b.setAttribute('aria-pressed', String(b.closest('.cb').classList.toggle('wrap'))); },
    openCode(v, b) { const box = b.closest('.cb'), on = box.classList.toggle('all'), less = t('Show less'); b.dataset.less = less; b.setAttribute('aria-expanded', String(on)); b.setAttribute('aria-label', on ? less : b.dataset.t); if (!on) box.scrollIntoView({ block: 'nearest' }); },
    copyTable(v, b) { const tbl = b.closest('.rd-tab').querySelector('table'), text = [...tbl.rows].map(r => [...r.cells].map(c => c.textContent.trim().replace(/\s+/g, ' ')).join('\t')).join('\n'), box = make('div', '', tbl.cloneNode(true)); navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([reading.bare(box).innerHTML], { type: 'text/html' }) })]).then(() => toast(t('Table copied')), () => toast(t('Could not copy. Select the table instead.'))); },
    // First press sorts up, the second down, the third gives the order of the answer back.
    sortTable(v, b) {
      const h = b.closest('th'), tbl = h.closest('table'), body = tbl.tBodies[0], c = h.cellIndex, was = h.getAttribute('aria-sort'), now = was === 'none' ? 'ascending' : was === 'ascending' ? 'descending' : 'none', rows = body._rows ||= [...body.rows], num = h.classList.contains('rd-n'), text = r => r.cells[c]?.textContent.trim() || '', words = new Intl.Collator(locale(), { numeric: true, sensitivity: 'base' });
      for (const x of h.parentElement.cells) if (x.hasAttribute('aria-sort')) x.setAttribute('aria-sort', x === h ? now : 'none'); const up = now === 'ascending' ? 1 : -1;
      body.append(...(now === 'none' ? rows : [...rows].sort((x, y) => up * (num ? value(text(x)) - value(text(y)) || 0 : words.compare(text(x), text(y))))));
    },
    foldPart(v, b) {
      const h = b.closest(HEADS), old = h.nextElementSibling; if (old?.matches('.rd-fold')) { old.open = !old.open; return; }
      const parts = []; for (let e = h.nextElementSibling; e && !(e.matches(HEADS) && level(e) <= level(h)); e = e.nextElementSibling) parts.push(e); if (!parts.length) return;
      const d = make('details', 'rd-fold'), s = make('summary'); s.dataset.t = t('Show this part'); s.setAttribute('aria-label', s.dataset.t); h.after(d); d.append(s, ...parts); b.setAttribute('aria-expanded', 'false');
    },
    toPart(v) { const h = heads[+v]; if (!h?.isConnected) return; for (let d = h.closest('.rd-fold:not([open])'); d; d = d.parentElement.closest('.rd-fold:not([open])')) d.open = true; h.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); h.tabIndex = -1; h.focus({ preventScroll: true, focusVisible: false }); },
  };
  document.addEventListener('toggle', e => { if (e.target.matches?.('.rd-fold')) e.target.previousElementSibling?.querySelector('.rd-fb')?.setAttribute('aria-expanded', String(e.target.open)); }, true);

  /* ---------- the outline of a long answer ---------- */
  // It lies over the page and takes no room, so it never moves the text, and it is outside the conversation, so finding does not meet the headings twice.
  let toc, of = null, heads = [], queued = false;
  const name = h => h.textContent.trim();
  function place() {
    queued = false; const m = $('main'), stage = $('stage'); if (!m || !stage) return; const r = m.getBoundingClientRect(), y = r.top + Math.min(r.height * .35, 240); let el = null;
    const at = bunchesOf(m).find(b => b.getBoundingClientRect().bottom > y); // only the bunch you read in is looked through
    for (const e of at?.querySelectorAll(':scope>.msg.md:not(.wait)') || []) { const b = e.getBoundingClientRect(); if (b.top > y) break; if (b.bottom > y) { el = b.height > r.height * 1.2 ? e : null; break; } }
    if (el !== of || (el && !heads[0]?.isConnected)) {
      of = el; heads = el ? [...el.querySelectorAll(HEADS)].filter(h => !h.closest('li,blockquote,td,.rd-call')) : []; if (heads.length > 14) { const top = [...new Set(heads.map(level))].sort().slice(0, 2); heads = heads.filter(h => top.includes(level(h))); } if (heads.length < 3) heads = [];
      if (heads.length) {
        if (!toc) { toc = make('nav'); toc.id = 'toc'; stage.append(toc); }
        toc.setAttribute('aria-label', t('Parts of this answer'));
        const least = Math.min(...heads.map(level)); toc.replaceChildren(...heads.map((h, i) => { const b = make('button', level(h) > least ? 'sub' : '', make('span', '', name(h))); b.type = 'button'; b.dataset.a = 'toPart'; b.dataset.v = i; return b; }));
      }
    }
    if (!toc) return; toc.classList.toggle('on', heads.length > 0); if (!heads.length) return;
    const s = stage.getBoundingClientRect(), talk = of.closest('.talk').getBoundingClientRect(), free = r.right - talk.right + 28; toc.style.right = `${s.right - r.right + 16}px`; toc.classList.toggle('open', free > 200); toc.style.setProperty('--w', `${Math.min(230, free - 36)}px`);
    let part = 0; heads.forEach((h, i) => { const b = h.getBoundingClientRect(); if (b.height && b.top <= y) part = i; }); [...toc.children].forEach((b, i) => { if (i === part) { if (!b.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'true'); if (toc.scrollHeight > toc.clientHeight) toc.scrollTop = b.offsetTop - toc.clientHeight / 2; } } else b.removeAttribute('aria-current'); });
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  $('main').addEventListener('scroll', soon, { passive: true }); new ResizeObserver(soon).observe($('main'));
  // The soft edges of a wide table follow its scrolling. In a table that fits they would only cost time, and a long chat has hundreds.
  const fits = new ResizeObserver(L => { for (const { target: x } of L) x.classList.toggle('fits', x.scrollWidth <= x.clientWidth); });
  new MutationObserver(L => { soon(); for (const r of L) for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.matches('.rd-scroll')) fits.observe(n); for (const x of n.querySelectorAll('.rd-scroll')) fits.observe(x); } }).observe($('main'), { childList: true, subtree: true });
  return reading;
})();
