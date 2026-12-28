/* global shots, threads, $, I, S, R, AI, ic, esc, op, pop, shut, toast, oops, sure, md, lines, rich, clock, work, draw, plait, reduced, codeHtml, langOf, DOMPurify */
// The viewer beside the chat: pages the AIs write, and files of the work. Files come through src/viewer.js.
Object.assign(I, { page: 'M6 14V6c0-1.500 1-2.500 2.500-2.500H14l4 4V18c0 1.500-1 2.500-2.500 2.500h-7C7 20.500 6 19.500 6 18M9.500 11h5M9.500 14.500h3.500', less: 'M5 12h14', out: 'M14 5h5v5M19 5 10 14M17 13v4a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4', reload: 'M19 12a7 7 0 1 1-2-4.9M19 4.5v3.5h-3.5', lock: 'M7 11h10a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 7 11M9 11V8a3 3 0 0 1 6 0v3',
  vright: 'M4 17V7c0-1.500 1-2.500 2.500-2.500h11C19 4.500 20 5.500 20 7v10c0 1.500-1 2.500-2.500 2.500h-11C5 19.500 4 18.500 4 17M14.500 8v8', vbottom: 'M4 17V7c0-1.500 1-2.500 2.500-2.500h11C19 4.500 20 5.500 20 7v10c0 1.500-1 2.500-2.500 2.500h-11C5 19.500 4 18.500 4 17M8 14.500h8', vfull: 'M9 4.500H6.500C5 4.500 4 5.500 4 7v2.500M15 4.500h2.500C19 4.500 20 5.500 20 7v2.500M9 19.500H6.500C5 19.500 4 18.500 4 17v-2.500M15 19.500h2.500c1.500 0 2.500-1 2.500-2.500v-2.500' });

const view = (() => {
  const SAVE = { docx: 'Word document', pdf: 'PDF', md: 'Markdown', txt: 'Plain text', html: 'Web page' }, SHOWN = /\.(pdf|docx|xlsx|html?|md|markdown|csv|tsv|png|jpe?g|gif|webp|svg)$/i, ROW = 34;
  const sets = new Map(), met = new Map(), look = { at: 'right', w: .48, h: .5 }; try { Object.assign(look, JSON.parse(localStorage.view || '{}')); } catch { /* start fresh */ }
  let on = '', turn = 0, now = null, edit = null, back = null; // on: the work on screen. now: what is drawn, with find, text and shut of its own. edit: a page being changed by hand
  const stage = $('stage'), el = document.createElement('section'); el.id = 'view'; el.setAttribute('aria-label', 'Viewer'); el.inert = true;
  el.innerHTML = '<div class="vgrip" role="separator" tabindex="0" aria-label="Size of the viewer" title="Drag to resize"><svg preserveAspectRatio="none" viewBox="0 0 8 40" aria-hidden="true"><path d="M2 0C8 10 8 10 4 20S0 30 6 40"/><path d="M6 0C0 10 0 10 4 20s4 10-2 20"/></svg></div><div class="vin"><header class="vh"></header><div class="vs"></div><div class="vb" tabindex="0"></div><div class="vq" role="search"></div></div>'; stage.append(el);
  const [grip, inner] = el.children, [head, bar, box, seek] = inner.children;
  const set = () => sets.get(on), cur = () => set()?.tabs[set().at], isOpen = () => el.classList.contains('on'), name = f => f.split(/[\\/]/).pop(), size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`;
  const all = () => work()?.segs.flatMap(s => s.m).filter(m => m.r === 'page') || [], versions = id => all().filter(m => m.id === id), who = m => m.by === 'you' ? 'you' : AI[m.by] || 'an AI';
  const b = (cmd, icon, label, x = '') => `<button class="b ico" data-view="${cmd}" aria-label="${label}" title="${label}" ${x}>${ic(icon)}</button>`;

  /* ---------- where it stands ---------- */
  const covers = () => look.at === 'full' || stage.clientWidth < 760, span = () => { const W = stage.clientWidth, H = stage.clientHeight; return { w: Math.round(Math.min(W - 340, Math.max(340, W * look.w))), h: Math.round(Math.min(H - 200, Math.max(180, H * look.h))) }; };
  function place() {
    const { w, h } = span(), c = covers(); stage.style.setProperty('--vw', w + 'px'); stage.style.setProperty('--vh', h + 'px'); el.classList.toggle('cover', c); stage.classList.toggle('vr', isOpen() && !c && look.at === 'right'); stage.classList.toggle('vd', isOpen() && !c && look.at === 'bottom'); el.classList.toggle('low', !c && look.at === 'bottom');
    grip.setAttribute('aria-orientation', look.at === 'bottom' ? 'horizontal' : 'vertical'); grip.setAttribute('aria-valuenow', Math.round((look.at === 'bottom' ? look.h : look.w) * 100)); $('main').inert = isOpen() && c;
  }
  const keep = () => { try { localStorage.view = JSON.stringify(look); } catch { /* only a preference */ } };
  new ResizeObserver(place).observe(stage);
  const resize = (x, y) => { const r = stage.getBoundingClientRect(); if (look.at === 'bottom') look.h = Math.min(.85, Math.max(.2, (r.bottom - y) / r.height)); else look.w = Math.min(.8, Math.max(.25, (r.right - x) / r.width)); place(); };
  grip.onpointerdown = e => { if (e.button) return; grip.setPointerCapture(e.pointerId); stage.classList.add('sizing'); let at = null; const mv = v => { at ||= requestAnimationFrame(() => { at = null; resize(v.clientX, v.clientY); }); }, end = () => { grip.removeEventListener('pointermove', mv); stage.classList.remove('sizing'); keep(); }; grip.addEventListener('pointermove', mv); grip.addEventListener('lostpointercapture', end, { once: true }); };
  grip.onkeydown = e => { const n = { ArrowLeft: .03, ArrowUp: .03, ArrowRight: -.03, ArrowDown: -.03 }[e.key]; if (!n) return; e.preventDefault(); if (look.at === 'bottom') look.h = Math.min(.85, Math.max(.2, look.h + n)); else look.w = Math.min(.8, Math.max(.25, look.w + n)); place(); keep(); };

  /* ---------- drawing what is inside ---------- */
  const TYPE = { pdf: 'PDF', word: 'Word', html: 'Web page', md: 'Markdown', table: 'Table', json: 'JSON', image: 'Picture', text: 'Text', other: '' };
  function clean() { if (edit?.changed()) edit.tab.draft = edit.text(); now?.shut?.(); now = null; edit = null; // unsaved writing waits in its tab
    unseek(); box.replaceChildren(); box.className = 'vb'; }
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  const tabs = () => { const s = set(), title = t => t.web ? t.title || hostOf(t.web) : t.th ? threads.title(t.th) : t.page ? versions(t.page).at(-1)?.title || 'Page' : name(t.file); return `<div class="vt ${s.tabs.length > 1 ? 'many' : ''}" role="tablist" aria-label="Open here">${s.tabs.map((t, i) => `<span class="${i === s.at ? 'here' : ''}"><button role="tab" aria-selected="${i === s.at}" tabindex="${i === s.at ? 0 : -1}" data-view="tab" data-v="${i}" ${t.file ? `data-path="${esc(t.file)}"` : ''} title="${esc(t.web || t.file || title(t))}">${t.th ? `<span class="ai ${threads.ai(t.th) || ''}">${ic(threads.ai(t.th) || 'who')}</span>` : ic(t.web ? 'globe' : t.page ? 'page' : 'file')}<b>${esc(title(t))}</b></button>${s.tabs.length > 1 ? `<button class="x" data-view="untab" data-v="${i}" aria-label="Close ${esc(title(t))}">${ic('shut')}</button>` : ''}</span>`).join('')}</div>`; };
  function chrome() {
    if (!cur()) return; const s = scrollOf(head.querySelector('.vt')); head.innerHTML = `${tabs()}<div class="r">${now?.text || now?.rich ? b('copy', 'copy', cur().web ? 'Copy link' : 'Copy') : ''}${cur().th || cur().web ? '' : b('save', 'down', 'Save as a file', 'aria-haspopup="true"')}${b('more', 'more', 'More', 'aria-haspopup="true"')}${b('shut', 'shut', 'Close', 'data-key="Esc"')}</div>`; if (s) head.querySelector('.vt').scrollLeft = s.x; const h = head.querySelector('.here'); if (h && !h.isSameNode(chrome.was)) h.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    const x = now?.bar?.() || ['', '']; bar.classList.toggle('vweb', !!cur().web); bar.classList.toggle('loading', !!now?.loading?.());
    if (cur().web) bar.innerHTML = x[0]; else bar.innerHTML = `<p class="soft">${x[0]}</p><div class="r">${x[1]}</div>`;
  }
  const scrollOf = e => e && { x: e.scrollLeft, y: e.scrollTop };
  // Long texts go in as blocks of 100 lines, so that only the ones on screen are laid out.
  function code(text, lang) {
    const n = text.split('\n').length; let html; if (lang && text.length < 3e5 && typeof codeHtml === 'function') try { html = codeHtml(text, lang); } catch { /* plain is fine */ } html ??= esc(text);
    let open = ''; const L = html.split('\n').map(l => { const start = open; for (const [t] of l.matchAll(/<i [^>]*>|<\/i>/g)) open = t === '</i>' ? '' : t; return start + l + (open && '</i>'); }), out = [];
    for (let i = 0; i < n; i += 100) { const part = L.slice(i, i + 100); out.push(`<div class="cd" style="contain-intrinsic-size:auto ${part.length * 20}px"><span aria-hidden="true">${part.map((_, k) => i + k + 1).join('\n')}</span><pre>${part.join('\n')}\n</pre></div>`); }
    return `<div class="code">${out.join('')}</div>`;
  }
  const more = f => f.cut ? `Only the first ${f.cut} are shown` : '', about = f => [TYPE[f.kind], size(f.size), more(f)].filter(Boolean).join(' · ');
  const DRAW = {
    text(f) { box.innerHTML = code(f.text, typeof langOf === 'function' ? langOf(f.name) : ''); return { text: () => f.text }; },
    json(f) { let t = f.text; if (t.length < 1e6) try { t = JSON.stringify(JSON.parse(t), null, 2); } catch { /* shown as it is */ } box.innerHTML = code(t, 'json'); return { text: () => f.text }; },
    md(f, k) { let raw = k?.was ?? f.text.length > 5e5; const fn = r => { raw = r; box.innerHTML = r ? code(f.text, 'markdown') : `<article class="md doc">${md(f.text)}</article>`; }; fn(raw); return { was: () => raw, text: () => f.text, rich: () => raw ? null : box.querySelector('.doc'), as: true, bar: () => [about(f), two('raw', 'Page', 'Text', raw)], act: { raw(v) { fn(!!+v); } } }; },
    word(f) { box.innerHTML = `<article class="md doc word">${DOMPurify.sanitize(f.html, { ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'i', 'u', 's', 'mark', 'sup', 'sub', 'code', 'a', 'img', 'br', 'span', 'div', 'table', 'tr', 'td'], ALLOWED_ATTR: ['class', 'href', 'src', 'alt', 'colspan'] })}</article><p class="vn soft">Text, lists, tables and pictures. Page layout, headers and footnotes are not shown.</p>`; return { rich: () => box.querySelector('.doc'), text: () => box.querySelector('.doc').innerText }; },
    image(f) { box.classList.add('pic'); box.innerHTML = `<img alt="${esc(f.name)}" src="${f.src}">`; const i = box.firstChild; i.onload = () => { if (now) { now.dim = i.naturalWidth ? ` · ${i.naturalWidth} × ${i.naturalHeight}` : ''; chrome(); } }; return { find: null, bar: () => [about(f) + (now?.dim || ''), two('big', 'Fit', 'Full size', box.classList.contains('big'))], act: { big(v) { box.classList.toggle('big', !!+v); } } }; },
    table: table, pdf: pdf,
    html(f, k) {
      let raw = !!k?.was; const off = /<(?:script|link|img|iframe|video|audio|source)\b[^>]*?\b(?:src|href)\s*=\s*["']?(?!data:|blob:|#)[^"'\s>]/i.test(f.text) || /@import|url\(\s*["']?(?:https?:)?\/\//i.test(f.text);
      const fn = r => { raw = r; box.innerHTML = r ? code(f.text, 'html') : ''; if (!r) { box.append(room(f.url)); if (off) box.insertAdjacentHTML('beforeend', '<p class="vn soft">This page asks for other files or the web. Here it runs closed off, so those parts are missing.</p>'); } }; fn(raw);
      return { was: () => raw, text: () => f.text, find: (q, by) => raw ? inText(q, by) : inRoom(q, by), bar: () => [about(f), two('raw', 'Page', 'Code', raw)], act: { raw(v) { fn(!!+v); } } };
    },
    other(f) { box.innerHTML = `<div class="vo">${ic('file')}<h2>${esc(f.name)}</h2><p class="soft">${size(f.size)}. ${esc(f.why || 'Plait cannot show this type of file.')}</p><div class="acts"><button class="b up" data-view="folder">${ic('tray')}Show in folder</button></div></div>`; return { find: null, bar: () => ['', ''] }; },
  };
  const two = (cmd, x, y, second) => `<div class="seg3" role="group"><button class="b" data-view="${cmd}" data-v="" aria-pressed="${!second}">${x}</button><button class="b" data-view="${cmd}" data-v="1" aria-pressed="${!!second}">${y}</button></div>`;
  // The closed room for web pages and PDFs, see src/viewer.js.
  function room(url) { const w = document.createElement('webview'); w.setAttribute('partition', 'plait-view'); w.setAttribute('src', url); return w; }
  function inRoom(q, by) { const w = box.querySelector('webview'); if (!q) { w.stopFindInPage('clearSelection'); return { n: 0, at: 0 }; } return new Promise(r => { const t = setTimeout(r, 1500, { n: 0, at: 0 }), fn = e => { if (!e.result.finalUpdate) return; w.removeEventListener('found-in-page', fn); clearTimeout(t); r({ n: e.result.matches, at: e.result.activeMatchOrdinal }); }; w.addEventListener('found-in-page', fn); w.findInPage(q, { forward: by > 0, findNext: inRoom.q !== q }); inRoom.q = q; }); }
  const tone = () => { const s = document.createElement('i'), v = {}; el.append(s); for (const [k, c] of [['--bg', '--well'], ['--soft', '--soft'], ['--acc', '--accent']]) { s.style.color = `var(${c})`; v[k] = getComputedStyle(s).color; } s.remove(); return v; };
  function pdf(f, keepAt) {
    const w = room(f.url), st = { page: 1, of: 0, zoom: 100, wide: true }, run = x => w.executeJavaScript(x).catch(() => null); w.classList.add('dim');
    w.addEventListener('console-message', e => { if (!e.message.startsWith('plait:') || now?.w !== w) return; const x = JSON.parse(e.message.slice(6)); if (x.ready) { run(`pdf.look(${JSON.stringify(tone())})${keepAt ? `;pdf.scroll(${Number(keepAt.y)})` : ''}`).then(() => w.classList.remove('dim')); } if (x.fatal) { now = { ...DRAW.other({ ...f, why: x.error }), f }; chrome(); return; } if (x.of) { Object.assign(st, x); const p = bar.querySelector('.pn'); if (!p) chrome(); else { if (document.activeElement !== p) p.value = st.page; bar.querySelector('.pof').textContent = `of ${st.of}`; bar.querySelector('.pz').textContent = `${st.zoom}%`; } } });
    box.append(w); return { w, tone: () => run(`pdf.look(${JSON.stringify(tone())})`), scroll: () => run('pdf.scroll()'), find: (q, by) => run(`pdf.find(${JSON.stringify(q)},${by})`), act: { zin() { run('pdf.zoom(1.2)'); }, zout() { run('pdf.zoom(1/1.2)'); }, zfit() { run('pdf.zoom("fit")'); } }, go: n => run(`pdf.go(${Number(n) || 1})`),
      bar: () => st.of ? [`<label>Page <input class="pn" inputmode="numeric" value="${st.page}" aria-label="Page"></label> <span class="pof">of ${st.of}</span>`, `${b('zout', 'less', 'Smaller')}<button class="b pz" data-view="zfit" title="Fit the width">${st.zoom}%</button>${b('zin', 'plus', 'Larger')}`] : ['', ''] };
  }

  /* ---------- tables ---------- */
  function csv(t, tab) {
    const first = t.slice(0, 5000).split('\n')[0].replace(/"[^"]*"/g, ''), sep = tab ? '\t' : [',', ';', '\t', '|'].map(c => [c, first.split(c).length]).sort((x, y) => y[1] - x[1])[0][0], rows = []; let row = [], i = 0;
    for (const n = t.length; i < n;) {
      let v = ''; if (t[i] === '"') { i++; for (;;) { const q = t.indexOf('"', i); if (q < 0) { v += t.slice(i); i = n; break; } v += t.slice(i, q); i = q + 1; if (t[i] !== '"') break; v += '"'; i++; } }
      let e = i; while (e < n && t[e] !== sep && t[e] !== '\n') e++; v += t.slice(i, e).replace(/\r$/, ''); row.push(v); i = e + 1; if (e >= n || t[e] === '\n') { if (row.length > 1 || row[0]) rows.push(row); row = []; } else if (i >= n) row.push('');
    }
    if (row.length) rows.push(row); return rows;
  }
  const num = v => { const x = v.replace(/[\s,%$€£¥]|RM/g, ''); return x === '' ? NaN : Number(x); };
  function table(f, k) {
    const list = f.sheets || [{ name: '', rows: csv(f.text, /\.tsv$/i.test(f.name)) }]; let at = 0, rows, titles, order, by = -1, down = false, cols, hit = [], hi = -1, first = 0, wasQ = '';
    box.innerHTML = '<div class="gr" role="grid"><div class="gh" role="row"></div><div class="gb"></div></div>'; const g = box.firstChild, [gh, gb] = g.children;
    const letter = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
    function sheet(i) {
      at = i; rows = list[i].rows; const top = rows[0] || []; titles = rows.length > 1 && top.length && top.every(v => v.trim() && Number.isNaN(num(v))) ? top : null; first = titles ? 1 : 0; cols = Math.min(200, rows.reduce((n, r) => Math.max(n, r.length), 0)); by = -1; down = false; hit = []; hi = -1; wasQ = '';
      const w = Array.from({ length: cols }, (_, c) => Math.min(38, Math.max(4, (top[c] || '').length + 2))), hop = Math.ceil(rows.length / 1500); for (let k = 1; k < rows.length; k += k < 200 ? 1 : hop) for (let c = 0; c < cols; c++) w[c] = Math.max(w[c], Math.min(38, (rows[k][c] || '').length)); g.style.setProperty('--c', `${String(rows.length).length + 3}ch ${w.map(n => n + 4 + 'ch').join(' ')}`); sort();
    }
    function sort() {
      order = Array.from({ length: rows.length - first }, (_, i) => i + first);
      if (by >= 0) { const v = r => rows[r][by] || '', nums = order.map(r => num(v(r))), isNum = order.every((r, i) => !v(r).trim() || !Number.isNaN(nums[i])), order2 = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }), sign = down ? -1 : 1; if (isNum) { const key = new Map(order.map((r, i) => [r, nums[i]])); order.sort((x, y) => { const a = key.get(x), c = key.get(y); return Number.isNaN(a) ? Number.isNaN(c) ? 0 : 1 : Number.isNaN(c) ? -1 : (a - c) * sign; }); } else order.sort((x, y) => !v(x) ? !v(y) ? 0 : 1 : !v(y) ? -1 : order2.compare(v(x), v(y)) * sign); } // empty cells stay at the end
      gh.innerHTML = `<span role="columnheader" aria-label="Row"></span>${Array.from({ length: cols }, (_, c) => `<button role="columnheader" data-view="sort" data-v="${c}" aria-sort="${by === c ? down ? 'descending' : 'ascending' : 'none'}"><b>${esc(titles ? titles[c] || '' : letter(c))}</b>${by === c ? ic(down ? 'down' : 'up') : ''}</button>`).join('')}`; g.setAttribute('aria-rowcount', rows.length); gb.style.height = order.length * ROW + 'px'; paint.was = ''; paint();
    }
    function paint() { const from = Math.max(0, Math.floor(box.scrollTop / ROW) - 10), to = Math.min(order.length, from + Math.ceil(box.clientHeight / ROW) + 22), key = `${from}-${to}-${hi}-${by}${down}`; if (key === paint.was) return; paint.was = key; gb.innerHTML = order.slice(from, to).map((r, i) => `<div role="row" aria-rowindex="${r + 1}" class="${hit[hi] === r ? 'hit' : ''}" style="top:${(from + i) * ROW}px"><span class="soft">${r + 1}</span>${Array.from({ length: cols }, (_, c) => { const v = rows[r][c] || ''; return `<span role="gridcell" class="${v && !Number.isNaN(num(v)) ? 'n' : ''}"${v.length > 36 ? ` title="${esc(v.slice(0, 600))}"` : ''}>${esc(v.length > 300 ? v.slice(0, 300) + '…' : v)}</span>`; }).join('')}</div>`).join(''); }
    let raf; const onScroll = () => { raf ||= requestAnimationFrame(() => { raf = 0; paint(); }); }; box.addEventListener('scroll', onScroll, { passive: true }); const ro = new ResizeObserver(() => paint()); ro.observe(box); if (k?.was && list[k.was[0]]) { sheet(k.was[0]); [, by, down] = k.was; if (by >= cols) by = -1; sort(); } else sheet(0);
    return { was: () => [at, by, down], text: () => rows.map(r => r.join('\t')).join('\n'), shut() { box.removeEventListener('scroll', onScroll); ro.disconnect(); }, bar: () => [`${(rows.length - first).toLocaleString()} rows, ${cols} columns${f.cut || list[at].cut ? ', cut short' : ''}`, list.length > 1 ? `<div class="seg3">${list.slice(0, 12).map((s, i) => `<button class="b" data-view="sheet" data-v="${i}" aria-pressed="${i === at}">${esc(s.name)}</button>`).join('')}</div>` : ''],
      act: { sheet(v) { sheet(+v); box.scrollTop = 0; }, sort(v) { if (by !== +v) { by = +v; down = false; } else if (!down) down = true; else { by = -1; down = false; } sort(); gh.querySelector(`[data-v="${v}"]`)?.focus({ preventScroll: true }); } },
      find(q, dir) { q = q.toLowerCase(); if (q !== wasQ) { wasQ = q; hit = q ? order.filter(r => rows[r].some(v => v.toLowerCase().includes(q))) : []; hi = hit.length ? 0 : -1; } else if (hit.length) hi = (hi + dir + hit.length) % hit.length; if (hi >= 0) box.scrollTop = Math.max(0, order.indexOf(hit[hi]) * ROW - box.clientHeight / 3); paint(); return { n: hit.length, at: hi + 1, unit: 'rows' }; } };
  }

  /* ---------- pages ---------- */
  function page(t) {
    const L = versions(t.page); if (!L.length) { box.innerHTML = '<div class="vo"><p class="soft">This page is no longer in this conversation.</p></div>'; return { find: null, bar: () => ['', ''] }; }
    const n = Math.min(t.n ?? L.length, L.length), m = L[n - 1], last = n === L.length; let diff = !!t.diff && n > 1;
    const text = () => { box.innerHTML = `<article class="md doc"><h1>${esc(m.title)}</h1>${md(m.t)}</article>`; };
    if (diff) plait.pageDiff(on, t.page, n).then(d => { if (cur() === t && t.diff && now?.m === m) { box.innerHTML = `<article class="doc"><h1>${esc(m.title)}</h1>${d.length ? `<pre class="diff">${lines(d)}</pre>` : '<p class="soft">Only the title changed.</p>'}</article>`; } }, oops); else text();
    return { m, as: true, text: () => `# ${m.title}\n\n${m.t}`, rich: () => diff ? null : box.querySelector('.doc'), what: { page: t.page, n },
      bar: () => [`${L.length > 1 ? `${b('older', 'back', 'Earlier version', n < 2 ? 'disabled' : '')}<span>Version ${n} of ${L.length}</span>${b('newer', 'back', 'Later version', last ? 'disabled' : '').replace('b ico', 'b ico turn')}` : ''}<span class="vw">${n > 1 ? 'Changed' : 'Written'} by ${esc(who(m))}, ${clock(m.at)}</span>`, `${n > 1 ? `<button class="b" data-view="diff" aria-pressed="${diff}">What changed</button>` : ''}${last ? `<button class="b up" data-view="edit">${ic('pen')}Edit</button>` : `<button class="b up" data-view="use">Use this version</button>`}`],
      act: { older() { step(-1); }, newer() { step(1); }, diff() { t.diff = !diff; show(true); }, edit: write, async use() { await put(t.page, m.t, m.title); } } };
    function step(d) { const k = n + d; if (k === L.length) delete t.n; else t.n = k; show(); }
  }
  async function put(id, t, title) {
    try {
      const m = await plait.pageEdit(on, id, { t, title }), c = cur(); if (m && !versions(id).some(x => x.at === m.at)) work().segs.at(-1).m.push(m); if (c?.page === id) { delete c.n; delete c.draft; c.diff = false; } edit = null;
      toast(m ? `Saved as version ${versions(id).length}. The AIs see it from now on.` : 'Nothing was changed.'); show(); draw();
    } catch (e) { oops(e); }
  }
  // Writing in a page: the text on one side, how it will look on the other.
  function write() {
    const t = cur(), m = versions(t.page).at(-1); clean(); const d = t.draft || { t: m.t, title: m.title, n: versions(t.page).length }; delete t.draft; edit = { tab: t, n: d.n }; box.className = 'vb write';
    box.innerHTML = `<div><input class="fld wt" maxlength="120" value="${esc(d.title)}" aria-label="Title"><textarea class="wx" aria-label="Text, in Markdown" spellcheck="true"></textarea></div><article class="md doc" aria-label="How it looks"></article>`; const [side, doc] = box.children, [wt, wx] = side.children; wx.value = d.t; let k; const seeIt = () => { doc.innerHTML = `<h1>${esc(wt.value)}</h1>${md(wx.value)}`; }; seeIt(); box.oninput = () => { clearTimeout(k); k = setTimeout(seeIt, 160); };
    wx.onscroll = () => { doc.scrollTop = wx.scrollTop / Math.max(1, wx.scrollHeight - wx.clientHeight) * (doc.scrollHeight - doc.clientHeight); };
    const changed = () => wx.value !== m.t || wt.value.trim() !== m.title; const leave = async () => { if (changed() && !await sure('Leave without saving?', 'What you wrote here is not kept.', 'Leave', true)) return; edit = null; show(); }; Object.assign(edit, { changed, text: () => ({ t: wx.value, title: wt.value, n: d.n }), save: () => changed() ? put(t.page, wx.value, wt.value) : leave() });
    now = { find: null, shut() { box.oninput = null; clearTimeout(k); }, bar: () => [`<span class="wl"></span>`, `<button class="b look" data-view="peek" aria-pressed="false">Preview</button><button class="b" data-view="leave">Cancel</button><button class="b go acc" data-view="keep" title="Save" data-key="Ctrl S">Save</button>`], act: { leave, keep() { edit.save(); }, peek(v, x) { x.setAttribute('aria-pressed', box.classList.toggle('peek')); } } };
    chrome(); wx.focus({ preventScroll: true }); wx.setSelectionRange(0, 0);
  }

  /* ---------- finding ---------- */
  function inText(q, by) {
    const root = box; if (inText.q !== q || inText.root !== root.firstChild) {
      inText.q = q; inText.root = root.firstChild; inText.at = -1; const L = inText.L = []; CSS.highlights.delete('vfound'); CSS.highlights.delete('vnow'); if (!q) return { n: 0, at: 0 };
      const nodes = []; let t = '', was = null; const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const n = walk.currentNode, p = n.parentElement.closest('p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,.cd>span,div'); if (p?.matches('.cd>span')) continue; if (p !== was) t += '\n'; was = p; nodes.push([t.length, n]); t += n.data; }
      const low = t.toLowerCase(), k = q.toLowerCase(); if (low.length === t.length) for (let i = low.indexOf(k), at = 0; i >= 0 && L.length < 2000; i = low.indexOf(k, i + k.length)) { while (at + 1 < nodes.length && nodes[at + 1][0] <= i) at++; let e = at; const end = i + k.length; while (e + 1 < nodes.length && nodes[e + 1][0] < end) e++; const r = new Range(); r.setStart(nodes[at][1], i - nodes[at][0]); r.setEnd(nodes[e][1], Math.min(nodes[e][1].length, end - nodes[e][0])); L.push(r); }
      CSS.highlights.set('vfound', new Highlight(...L));
    }
    const L = inText.L; if (!L.length) return { n: 0, at: 0 }; inText.at = (inText.at + by + L.length) % L.length; const r = L[inText.at]; CSS.highlights.set('vnow', new Highlight(r)); r.startContainer.parentElement.scrollIntoView({ block: 'center', inline: 'nearest' }); return { n: L.length, at: inText.at + 1 };
  }
  const canFind = () => now && now.find !== null;
  async function find(by = 1) { const f = seek.querySelector('input'), q = f?.value || ''; if (!f || !canFind()) return; const r = await (now.find || inText)(q, by); if (r && seek.querySelector('input')?.value === q) seek.querySelector('.vfn').textContent = r.n ? `${r.at} of ${r.n}${r.unit ? ' ' + r.unit : ''}` : q ? 'Not here' : ''; }
  function seeker() { if (!canFind()) return; if (!seek.classList.contains('on')) { seek.innerHTML = `<input class="bare" placeholder="Find here" aria-label="Find here"><span class="soft vfn" aria-live="polite"></span>${b('fprev', 'up', 'Previous', 'data-key="Shift Enter"')}${b('fnext', 'down', 'Next', 'data-key="Enter"')}${b('funseek', 'shut', 'Close', 'data-key="Esc"')}`; seek.classList.add('on'); let k; seek.querySelector('input').oninput = () => { clearTimeout(k); k = setTimeout(find, 120, 1); }; } const f = seek.querySelector('input'); f.focus(); f.select(); }
  function unseek() { if (!seek.classList.contains('on')) return false; if (now?.w) now.find('', 1); else if (box.querySelector('webview')) box.querySelector('webview').stopFindInPage?.('clearSelection'); seek.classList.remove('on'); seek.innerHTML = ''; inText.q = null; CSS.highlights.delete('vfound'); CSS.highlights.delete('vnow'); return true; }

  // Built-in browser tab: sandboxed live webview with an address bar and one-click handoff to the user's default browser.
  function webTab(t) {
    const w = document.createElement('webview'); w.setAttribute('partition', 'plait-web'); w.setAttribute('src', t.web);
    const st = { url: t.web, loading: true, back: false, fwd: false, err: '' };
    const cleanUrl = u => { try { const x = new URL(u), p = (x.pathname === '/' ? '' : x.pathname) + x.search + x.hash; return [x.hostname.replace(/^www\./, ''), p]; } catch { return [u, '']; } };
    const syncNav = () => { try { st.back = w.canGoBack(); st.fwd = w.canGoForward(); } catch { /* not ready yet */ } };
    const paintBar = () => {
      if (now?.web !== w) return;
      const inp = bar.querySelector('.vaddr'), focused = document.activeElement === inp;
      const b1 = bar.querySelector('[data-view=wback]'), b2 = bar.querySelector('[data-view=wfwd]'), b3 = bar.querySelector('[data-view=wgo]');
      if (b1) b1.disabled = !st.back; if (b2) b2.disabled = !st.fwd;
      if (b3) { b3.innerHTML = ic(st.loading ? 'shut' : 'reload'); b3.title = st.loading ? 'Stop loading' : 'Reload'; b3.setAttribute('aria-label', b3.title); }
      bar.classList.toggle('loading', st.loading);
      if (!focused && inp) inp.value = st.url;
      const show = bar.querySelector('.vshow'); if (show) { const [h, p] = cleanUrl(st.url); show.innerHTML = `<b>${esc(h)}</b>${p ? `<span>${esc(p)}</span>` : ''}`; }
      const lock = bar.querySelector('.vlock'); if (lock) lock.innerHTML = ic(/^https:/i.test(st.url) ? 'lock' : 'globe');
    };
    const updateUrl = u => { if (!u || !/^https?:\/\//i.test(u)) return; st.url = t.web = u; st.err = ''; syncNav(); paintBar(); };
    w.addEventListener('did-start-loading', () => { st.loading = true; paintBar(); });
    w.addEventListener('did-stop-loading', () => { st.loading = false; syncNav(); paintBar(); });
    w.addEventListener('did-navigate', e => updateUrl(e.url));
    w.addEventListener('did-navigate-in-page', e => { if (e.isMainFrame) updateUrl(e.url); });
    w.addEventListener('page-title-updated', e => { if (e.title) { t.title = e.title; if (now?.web === w) { const tabEl = head.querySelector('.vt .here b'); if (tabEl) tabEl.textContent = e.title; } } });
    w.addEventListener('did-fail-load', e => { if (e.isMainFrame && e.errorCode !== -3) { st.loading = false; st.err = e.errorDescription || 'Page could not load'; paintBar(); } });
    const go = raw => { let u = String(raw || '').trim(); if (!u) return; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { new URL(u); } catch { return toast('Enter a valid web address.'); } st.url = t.web = u; w.loadURL(u); paintBar(); };
    box.append(w);
    return {
      web: w, loading: () => st.loading, text: () => st.url, find: (q, by) => inRoom(q, by), go,
      bar: () => {
        const [h, p] = cleanUrl(st.url);
        return [`<div class="wnav">${b('wback', 'back', 'Back', st.back ? '' : 'disabled')}${b('wfwd', 'back', 'Forward', st.fwd ? '' : 'disabled').replace('b ico', 'b ico turn')}${b('wgo', st.loading ? 'shut' : 'reload', st.loading ? 'Stop loading' : 'Reload')}</div><div class="vurl"><span class="vlock" aria-hidden="true">${ic(/^https:/i.test(st.url) ? 'lock' : 'globe')}</span><div class="vaddr-wrap"><span class="vshow" aria-hidden="true"><b>${esc(h)}</b>${p ? `<span>${esc(p)}</span>` : ''}</span><input class="bare vaddr" type="url" value="${esc(st.url)}" aria-label="Address" spellcheck="false" autocomplete="off"></div><button class="b ico vout" data-view="openOut" aria-label="Open in default browser" title="Open in default browser">${ic('out')}</button></div><i class="vload" aria-hidden="true"></i>`, ''];
      },
      act: {
        wback() { if (w.canGoBack()) w.goBack(); },
        wfwd() { if (w.canGoForward()) w.goForward(); },
        wgo() { st.loading ? w.stop() : w.reload(); },
        openOut() { plait.openLink(st.url); },
      },
    };
  }

  /* ---------- opening and closing ---------- */
  async function show(keepAt) {
    const t = cur(), my = ++turn; if (!t) return hide(); let f = null; const at = keepAt && { ...scrollOf(box), was: now?.was?.(), y: now?.scroll ? await now.scroll() : box.scrollTop };
    if (t.file) { chrome(); try { f = await plait.viewOpen(on, t.file); } catch (e) { f = { kind: 'other', name: name(t.file), size: 0, why: '', bad: String(e.message).replace(/^.*?Error: /, '') }; } if (my !== turn) return; }
    clean(); if (t.draft) return write(); if (f?.bad) { box.innerHTML = `<div class="vo">${ic('file')}<h2>${esc(f.name)}</h2><p class="soft">${esc(f.bad)}</p></div>`; now = { find: null }; } else { now = f ? DRAW[f.kind](f, at) : t.web ? webTab(t) : t.th ? threads.page(t, box) : page(t); if (f) { now.f = f; now.bar ||= () => [about(f), '']; } }
    chrome(); if (at && !now.w && !now.web) { box.scrollLeft = at.x; box.scrollTop = at.y; } else if (!at) box.scrollTop = t.th && threads.find(t.th)?.live ? 1e7 : 0; if (!t.file) plait.viewRest();
  }
  const activeSetId = () => R.v === 'work' && work()?.full ? R.id : R.v === 'vault' ? 'space:' + R.id : 'web';
  function open(id, t, focus = true) {
    id ||= activeSetId(); if (!on) on = id;
    const s = sets.get(id) || sets.set(id, { tabs: [], at: 0, open: false }).get(id), i = s.tabs.findIndex(x => t.web ? x.web === t.web : t.th ? x.th === t.th : t.page ? x.page === t.page : !!t.file && x.file === t.file); if (i < 0) { if (s.tabs.length >= 12) s.tabs.shift(); s.tabs.push(t); s.at = s.tabs.length - 1; } else { s.at = i; if (t.page) { delete s.tabs[i].n; Object.assign(s.tabs[i], t); } }
    s.open = true; if (id !== on) return; if (focus) back = document.activeElement; reveal(); show(); if (focus && !t.web) box.focus({ preventScroll: true });
  }
  function reveal() { el.classList.add('on'); el.inert = false; place(); side.fit(); }
  function hide(quiet) { if (!isOpen()) return; const had = el.contains(document.activeElement); turn++; el.classList.remove('on'); el.inert = true; place(); side.fit(); plait.viewRest(); setTimeout(() => { if (!isOpen()) { clean(); head.innerHTML = bar.innerHTML = ''; } }, reduced.matches || S.settings.still ? 0 : 420); if (had && !quiet) (back?.isConnected ? back : $('ask'))?.focus({ preventScroll: true }); }
  // True when there was something to close.
  function close() { if (!isOpen()) return false; if (edit?.changed()) toast('What you wrote waits here until you save it.'); set().open = false; hide(); return true; }
  const DO = {
    page(v) { const [id, n] = v.split('|'), L = versions(id); open(on, { page: id, ...(n && +n < L.length && { n: +n }) }); }, file(v) { shots.is(v) ? shots.file(on, v) : open(on, { file: v }); }, shut: close,
    tab(v) { set().at = +v; return show(); }, async untab(v) { const s = set(), x = s.tabs[v]; if ((x.draft || (+v === s.at && edit?.changed())) && !await sure('Close without saving?', 'What you wrote in this page is not kept.', 'Close', true)) return; if (+v === s.at) edit = null; s.tabs.splice(+v, 1); if (!s.tabs.length) return close(); const was = s.at; if (+v < s.at || s.at === s.tabs.length) s.at--; if (+v === was) show(); else chrome(); },
    copy() { const e = now.rich?.(); if (e) return rich(e, now.text()); navigator.clipboard.writeText(now.text()).then(() => toast('Copied'), () => toast('Could not copy. Select the text instead.')); },
    save(v, x) { const t = cur(), what = now?.what || (t.page ? { page: t.page } : { file: t.file }); if (!now?.as) return keepAs(what); pop(x, `<p class="lbl">Save as</p>${Object.entries(SAVE).map(([k, n]) => op(k, ic(k === 'md' || k === 'txt' ? 'file' : 'page'), n)).join('')}`, how => { shut(); keepAs(what, how); }); },
    card(v, x) { const id = on; pop(x, `<p class="lbl">Save as</p>${Object.entries(SAVE).map(([k, n]) => op(k, ic(k === 'md' || k === 'txt' ? 'file' : 'page'), n)).join('')}`, how => { shut(); keepAs({ page: v }, how, id); }); },
    more(v, x) { pop(x, `<p class="lbl">Where it opens</p>${op('right', ic('vright'), 'At the side', '', look.at === 'right')}${op('bottom', ic('vbottom'), 'Below the chat', '', look.at === 'bottom')}${op('full', ic('vfull'), 'Over the chat', '', look.at === 'full')}<div style="height:6px"></div>${canFind() ? op('find', ic('find'), 'Find here', 'Ctrl F') : ''}${cur().file ? op('folder', ic('tray'), 'Show in folder') : ''}`, y => { shut(); if (y === 'find') return seeker(); if (y === 'folder') return DO.folder(); look.at = y; keep(); place(); }); },
    folder() { plait.viewShow(on, cur().file).catch(oops); }, fnext() { find(1); }, fprev() { find(-1); }, funseek() { unseek(); box.focus(); },
  };
  async function keepAs(what, how, id = on) { try { const f = await plait.viewSave(id, what, how); if (f) toast(`Saved ${f}.`, () => plait.showSaved(), 'Show'); } catch (e) { oops(e); } }

  document.addEventListener('click', e => {
    const x = e.target.closest?.('[data-view]'); if (x) { const f = DO[x.dataset.view] || now?.act?.[x.dataset.view]; f?.(x.dataset.v || '', x); if (now?.act?.[x.dataset.view] && x.isConnected && bar.contains(x) && !edit && !cur()?.web) chrome(); return; }
    const a = e.target.closest?.('a[href]'), h = a?.getAttribute('href'); if (!h) return;
    // An external web link opens in Plait's built-in browser.
    if (/^https?:\/\//i.test(h)) { e.preventDefault(); open(activeSetId(), { web: h }); return; }
    // A link to a file next to the work opens here.
    if ((a.closest('.talk,.vb .doc')) && !/^([a-z][\w+.-]*:|#|\/\/)/i.test(h) && R.v === 'work') { e.preventDefault(); let f = h.split('#')[0].replace(/^plait-file\//, ''); try { f = decodeURI(f); } catch { /* as written */ } if (shots.is(f) && !el.contains(a)) return shots.file(R.id, f); const near = el.contains(a) && cur()?.file; open(R.id, { file: near && /[\\/]/.test(near) && !/^(\/|[a-z]:)/i.test(f) ? near.replace(/[^\\/]*$/, '') + f : f }); }
  });
  el.addEventListener('focusin', e => { if (e.target.matches('.vaddr')) e.target.select(); });
  el.addEventListener('keydown', e => {
    const ctrl = e.ctrlKey && !e.altKey, k = e.key.toLowerCase();
    if (e.key === 'Escape' && !$('pop').classList.contains('open')) { e.preventDefault(); e.stopPropagation(); if (e.target.matches('.vaddr')) { e.target.value = cur()?.web || ''; e.target.blur(); } else if (!unseek()) close(); else box.focus(); }
    else if (ctrl && k === 'f') { e.preventDefault(); e.stopPropagation(); seeker(); } else if (ctrl && k === 'l' && cur()?.web) { e.preventDefault(); bar.querySelector('.vaddr')?.focus(); } else if (edit && ctrl && (k === 's' || k === 'enter')) { e.preventDefault(); e.stopPropagation(); edit.save(); }
    else if (e.key === 'Enter' && seek.contains(e.target) && e.target.tagName === 'INPUT') { e.preventDefault(); find(e.shiftKey ? -1 : 1); } else if (e.key === 'Enter' && e.target.matches('.pn')) { now.go(e.target.value); e.target.blur(); } else if (e.key === 'Enter' && e.target.matches('.vaddr')) { e.preventDefault(); now.go(e.target.value); e.target.blur(); }
    else if (e.target.matches('[role=tab]') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { const s = set(), n = (s.at + (e.key === 'ArrowRight' ? 1 : -1) + s.tabs.length) % s.tabs.length; DO.tab(n).then(() => { head.querySelector('[aria-selected=true]')?.focus(); }); }
  });
  new MutationObserver(() => now?.tone?.()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

  return {
    isOpen, pages: () => all(),
    // Pictures open large, unless asked for at the side.
    file: (id, f, beside) => shots.is(f) && !beside ? shots.file(id, f) : open(id, { file: f }), page: (id, p, n) => open(id, { page: p, ...(n && { n }) }), web: url => { if (/^https?:\/\//i.test(url)) open(activeSetId(), { web: url }); }, close,
    // from: the thread on screen, whose tab the next one takes over.
    thread(id, ref, from) { const s = sets.get(id); if (from && s && !s.tabs.some(x => x.th === ref)) from.th = ref; open(id, { th: ref }); }, saveAs: (p, spot) => DO.card(p, spot), showing: ref => isOpen() && cur()?.th === ref, refresh() { if (isOpen()) chrome(); }, tick(ref) { if (isOpen() && cur()?.th === ref) now?.tick?.(); },
    // After every draw of the app: follows the work on screen, and shows what the AIs did to a page.
    draw() {
      const id = activeSetId(), s = sets.get(id);
      if (id !== on) { if (isOpen()) { clean(); hide(true); } on = id; if (s?.open) { reveal(); show(); } }
      if (R.v !== 'work' || !work()?.full) return; const L = all(), old = met.get(id), fresh = L.at(-1); met.set(id, new Set(L.map(m => m.id)));
      if (old && fresh && !old.has(fresh.id) && fresh.by !== 'you' && !covers() && !edit) return open(id, { page: fresh.id }, false); // a new page opens by itself, as long as it does not cover the chat
      const t = cur(); if (isOpen() && t?.th) now?.tick?.(); if (!isOpen() || !t?.page) return; const v = versions(t.page); if (edit) { const e = bar.querySelector('.wl'), text = v.length > edit.n ? `${who(v.at(-1))} changed this page meanwhile. Both versions are kept.` : ''; if (e && e.textContent !== text) e.textContent = text; } else if (now?.m && t.n === undefined && now.m !== v.at(-1) && (now.m.t !== v.at(-1)?.t || now.m.at !== v.at(-1)?.at)) show(true);
    },
    on(d) {
      if (d.web) return open(activeSetId(), { web: d.web });
      if (d.download) return toast('Open in your browser to download this file.', () => plait.openLink(d.download), 'Open');
      if (d.key) { if (!isOpen()) return; if (d.key === 'find') seeker(); else if (!unseek()) close(); return; }
      if (d.id === on && isOpen() && cur()?.file === d.file) { if (d.gone) bar.querySelector('p').textContent = 'This file was deleted or moved.'; else show(true); }
    },
    // In the chat: the newest version is a card, the last one of each earlier answer is a quiet line.
    card(m, key) {
      const L = versions(m.id), i = L.indexOf(m), n = i + 1, all = work().segs.flatMap(s => s.m), next = L[n] && !all.slice(all.indexOf(m), all.indexOf(L[n])).some(x => x.r === 'you'); if (next) return '';
      if (n < L.length) return `<p class="did soft" id="${key}"><button class="b pgl" data-view="page" data-v="${esc(m.id)}|${n}">${ic(m.by === 'you' ? 'pen' : 'page')}${m.by === 'you' ? 'You edited' : n > 1 ? 'Changed' : 'Wrote'} ${esc(m.title)}${L.length > 1 ? `, version ${n}` : ''}</button></p>`;
      return `<div class="pgc" id="${key}"><button data-view="page" data-v="${esc(m.id)}"><span class="mini" aria-hidden="true"><b>${esc(m.title.slice(0, 60))}</b>${esc(m.t.slice(0, 420).replace(/[#*_`>|]+/g, ''))}</span><span><strong>${esc(m.title)}</strong><small class="soft">${n > 1 ? `Version ${n}` : 'Page'}${m.by === 'you' ? ', edited by you' : ''}, about ${words(m.t).toLocaleString()} words</small></span></button><button class="b ico" data-view="card" data-v="${esc(m.id)}" aria-label="Save as a file" title="Save as a file" aria-haspopup="true">${ic('down')}</button></div>`;
    },
    // Files an answer made that are worth opening, to stand under its list of changes.
    files(m) { const L = m.undone ? [] : m.files.filter(f => f.how !== 'gone' && SHOWN.test(f.f) && !shots.is(f.f)); return L.length ? `<div class="pgf">${L.slice(0, 6).map(f => `<button class="b up" data-view="file" data-v="${esc(f.f)}" title="${esc(f.f)}">${ic('file')}<span>${esc(name(f.f))}</span></button>`).join('')}</div>` : ''; },
  };
  function words(t) { return (t.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length; }
})();
