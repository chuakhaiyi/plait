/* global blend, S, R, $, I, ic, AI, esc, clip, clock, nm, k, used, sum, work, works, space, threads, view, coord, sources, bib, paper, logo, memory, act, order, last, statement, toast, reduced, plait, oops, t, tMsg, locale */
// The panel beside a chat: who is working now, the plan, what was made, the sources, and the record of who did what. Nothing in it is only for code.
Object.assign(I, { panel: 'M6.500 5h11A2.500 2.500 0 0 1 20 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 16.500v-9A2.500 2.500 0 0 1 6.500 5M14 5v14M16.500 9h1M16.500 12h1', unwind: 'M8.500 5.500C7.500 7.500 6 9 4 10c2 1 3.500 2.500 4.500 4.500M4.500 10H14a5 5 0 0 1 0 9.500h-3' });
const side = (() => {
  const mem = (() => { try { return { on: false, shut: [], ...JSON.parse(localStorage.side || '{}') }; } catch { return { on: false, shut: [] }; } })(), keep = () => { try { localStorage.side = JSON.stringify(mem); } catch { /* only a preference */ } };
  // auto: chats where a thread opened it. closed: chats where you closed it, so it does not come back by itself.
  const auto = new Set, closed = new Set, unwound = new Set, met = new Map, all = new Set(), box = $('who'), stage = $('stage'), few = 5; let was = '', pageOf = null;
  const wanted = () => R.v === 'work' && !!work()?.full && !view.isOpen() && (mem.on || auto.has(R.id)), shown = () => stage.classList.contains('who');
  function fit() { const on = wanted(); stage.classList.toggle('who', on); box.inert = !on; document.querySelector('[data-a=side]')?.setAttribute('aria-pressed', on); if (on) fill(); }
  function button() {
    const w = work(), L = threads.out(), old = met.get(w.id), refs = threads.all().map(m => m.ref); met.set(w.id, new Set(refs));
    if (L.some(m => !old?.has(m.ref)) && !closed.has(w.id) && stage.clientWidth > 860) auto.add(w.id);
    return `<button class="b up sdb ${L.length ? L[0].ai : procs()[0]?.ai || ''}" data-a="side" aria-pressed="${wanted()}" title="${wanted() ? t('Close the overview') : t('Threads, plan, files, sources and who did what')}">${L.length || procs().length ? '<i class="sdl"></i>' : ic('panel')}${L.length ? (L.length === 1 ? t('1 at work') : t('{n} at work', { n: L.length })) : procs().length ? (procs().length === 1 ? t('1 running') : t('{n} running', { n: procs().length })) : t('Overview')}</button>`;
  }

  /* ---------- the parts ---------- */
  const row = (cls, attrs, icon, name, sub, end = '') => `<button class="sdr ${cls}" ${attrs}>${icon}<span><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
  const some = (key, L) => all.has(key) || L.length <= few + 1 ? L.join('') : `${L.slice(0, few).join('')}<button class="b sdm" data-a="sideAll" data-v="${key}">${t('Show all {n}', { n: L.length })}</button>`;
  const base = p => String(p).split(/[\\/]/).pop(), kindIcon = f => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(f) ? 'eye' : /\.(xlsx?|csv|tsv)$/i.test(f) ? 'chart' : /\.(js|ts|py|java|c|cpp|cs|go|rs|html?|css|json|sh|ps1)$/i.test(f) ? 'code' : 'file';
  // Threads you put away are wound on a spool below the others. Its windings have the colours of the AIs that did them. Pressing it unwinds the list.
  function spool(w, put, done) {
    const n = put.length; if (!n && done < 2) return ''; const on = n > 0 && unwound.has(w.id), ais = put.map(m => m.ai).sort(), k = Math.min(5, n), wind = Array.from({ length: k }, (_, i) => `<path class="${ais[Math.floor((i + .5) * n / k)]}" d="M8.500 ${20 - i * 3}c3 1.500 8 1.500 11-1"/>`).join('');
    const pic = `<svg class="spv" viewBox="0 0 28 28" aria-hidden="true"><g>${wind}</g><path class="spf" d="M6.500 5h15M6.500 23h15M9.500 5v18M18.500 5v18"/></svg>`, all = done > 1 ? t('Put away {n} finished', { n: done }) : '';
    return `<div class="spool" data-id="spool">${n ? `<button class="sps" data-a="unwind" aria-expanded="${on}" title="${on ? t('Hide them') : t('Show them, and bring back what you need')}">${pic}<b>${n === 1 ? t('1 put away') : t('{n} put away', { n })}</b>${ic('chev')}</button>${all ? `<button class="b spa" data-a="putAll">${all}</button>` : ''}` : `<button class="sps" data-a="putAll" title="${t('They leave this list and stay in the chat. When their work goes on, they come back by themselves.')}">${pic}<b>${all}</b></button>`}</div>`
      + (on ? `<div class="spl" data-id="spl">${put.map(m => `<div class="sdx" data-id="${esc(m.ref)}"><button class="sdt ${m.ai} is-away" data-a="thread" data-v="${esc(m.ref)}" aria-label="${t('Thread {title}, {ai}, put away', { title: esc(m.part || t('Side question')), ai: AI[m.ai] || '' })}"><span class="thn">${ic(m.ai)}</span><span class="tht"><b>${esc(m.part || t('Side question'))}</b></span></button><button class="b ico sdp" data-a="bringOne" data-v="${esc(m.ref)}" aria-label="${t('Bring back {title}', { title: esc(m.part || t('Side question')) })}" title="${t('Bring back')}">${ic('unwind')}</button></div>`).join('')}${n > 1 ? `<button class="b sdm" data-a="bringAll">${t('Bring back all')}</button>` : ''}</div>` : '');
  }
  const mark = ref => box.querySelector(`.sdx[data-id="${CSS.escape(ref)}"] .thn`)?.getBoundingClientRect(), reel = () => box.querySelector('.spv');
  // Each thread is drawn as a cord from its row to the spool and is wound in, or runs out again. The rows that stay close the gap.
  function wind(L, from, on) {
    const to = reel()?.getBoundingClientRect() || from.spool; if (!to || reduced.matches || S.settings.still) return; const view1 = box.getBoundingClientRect(), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'reel'); svg.setAttribute('aria-hidden', 'true'); document.body.append(svg); let end = 0;
    L.slice(0, 12).forEach((m, i) => {
      const r = on ? from.marks.get(m.ref) : mark(m.ref) || from.marks.get(m.ref); if (!r || r.bottom < view1.top || r.top > view1.bottom) return; const x = r.left + r.width / 2, y = r.top + r.height / 2, X = to.left + to.width / 2, Y = Math.min(view1.bottom - 8, to.top + to.height / 2), d = Y - y, p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', `M${x} ${y}C${x - 16} ${y + d * .3} ${x + 22} ${y + d * .65} ${X} ${Y}`); p.setAttribute('pathLength', '100'); p.style.stroke = `var(--${m.ai})`; svg.append(p); const delay = i * 45, frames = [{ strokeDasharray: '0 200', strokeDashoffset: 0 }, { strokeDasharray: '100 200', strokeDashoffset: 0, offset: .42 }, { strokeDasharray: '100 200', strokeDashoffset: -100 }]; end = Math.max(end, delay + 620);
      p.animate(frames, { duration: 620, delay, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'both', direction: on ? 'normal' : 'reverse' });
    });
    setTimeout(() => svg.remove(), end + 40); reel()?.firstElementChild.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${on ? -2 : 2}px)` }, { transform: 'translateY(0)' }], { duration: 170, iterations: Math.max(2, Math.round(end / 170)) });
    for (const e of box.querySelectorAll('.sdx')) { const was = from.tops.get(e.dataset.id), y = e.offsetTop; if (was === undefined) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: on ? 0 : 200, fill: 'backwards' }); else if (was !== y) e.animate([{ transform: `translateY(${was - y}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  }
  // Shown at once, and taken back if it could not be kept.
  async function put(refs, on, quiet) {
    const id = R.id, L = refs.map(threads.find).filter(m => m && !m.live && !m.wait && threads.away(m) !== on); if (!L.length) return; const see = shown(), from = { spool: reel()?.getBoundingClientRect(), marks: new Map(L.map(m => [m.ref, mark(m.ref)])), tops: new Map([...box.querySelectorAll('.sdx')].map(e => [e.dataset.id, e.offsetTop])) }, held = box.contains(document.activeElement);
    const set = v => { for (const m of L) { const x = R.id === id && threads.find(m.ref); if (x) { if (v) x.away = Date.now(); else delete x.away; } } if (R.v === 'work' && R.id === id) { threads.paint(); fill(); view.refresh(); } };
    set(on); if (see) wind(L, from, on); if (held && !box.contains(document.activeElement)) box.querySelector('.sps')?.focus({ preventScroll: true });
    try { await plait.putAway(id, L.map(m => m.ref), on); } catch (e) { set(!on); return oops(e); }
    if (!quiet) toast(on ? L.length > 1 ? t('{n} threads put away.', { n: L.length }) : t('Thread put away.') : L.length > 1 ? t('{n} threads are back.', { n: L.length }) : t('The thread is back.'), () => { if (R.v === 'work' && R.id === id) put(L.map(m => m.ref), !on, true); else plait.putAway(id, L.map(m => m.ref), !on).catch(oops); });
  }
  const seen = new Set, procs = () => (S.procs || []).filter(p => p.work === R.id);
  const PART = {
    // Commands an AI left running, such as a server. Each can be opened to see what it says, and stopped.
    running() {
      const L = procs(); if (!L.length) return null;
      return [t('Running in the background'), L.length, L.map(p => `<div class="sdx" data-id="${esc(p.id)}"><button class="sdr" data-a="proc" data-v="${esc(p.id)}" aria-expanded="${seen.has(p.id)}" title="${esc(p.cmd)}">${ic('code')}<span><b>${esc(p.cmd)}</b><small>${esc(t('Started {time}', { time: clock(p.at) }))}</small></span></button><button class="b ico sdp on" data-a="procStop" data-v="${esc(p.id)}" aria-label="${esc(t('Stop {title}', { title: p.cmd }))}" title="${esc(t('Stop'))}">${ic('hold')}</button>${seen.has(p.id) ? `<pre class="sdo">${esc(p.tail || t('Nothing printed yet.'))}</pre>` : ''}</div>`).join('')];
    },
    // The board, beside the chat that holds the goal. A chat that does a job shows only that job.
    jobs(w) { const s = space(w.sp); if (coord.lead(w)) return [t('Jobs'), esc(coord.says(s)), coord.list(s.id, true) || `<p class="soft sdn" style="padding:0 10px">${t('None yet.')}</p>`]; if (coord.asked(w)) return [t('Jobs'), t('from this chat'), coord.list(coord.key(w), true, w.id)]; const j = coord.jobOf(w), by = j && coord.chief(j, w.job.sp); return j ? [t('Job'), '', `<p style="margin:2px 10px 8px">${esc(j.want ? t('Done when: {want}', { want: tMsg(j.want) }) : j.t)}</p>${coord.line(j)}${by ? `<button class="b up sda" data-a="work" data-v="${esc(by)}">${ic('coord')}${by === coord.chat(w.job.sp) ? t('The goal of this space') : t('The chat that asked')}</button>` : ''}`] : null; },
    threads(w) {
      const every = threads.all(); if (!every.length) return null; const L = every.filter(m => !threads.away(m)), put = every.filter(threads.away).sort((a, b) => b.away - a.away || b.at - a.at), live = L.filter(m => m.live || m.wait), rank = m => ({ live: 0, wait: 1, bad: 2, off: 3, done: 4 })[threads.state(m)];
      const rows = [...L].sort((a, b) => rank(a) - rank(b) || b.at - a.at).map(m => { const s = threads.state(m); return `<div class="sdx" data-id="${esc(m.ref)}"><button class="sdt ${m.ai} is-${s}" data-a="thread" data-v="${esc(m.ref)}" aria-label="${t('Thread {title}, {ai}, {state}', { title: esc(m.part || t('Side question')), ai: AI[m.ai] || '', state: threads.label(m) })}"><span class="thn">${ic(m.ai)}</span><span class="tht"><b>${esc(m.part || t('Side question'))}</b><small>${esc(clip(threads.now(m), 120))}</small></span><em>${threads.took(m)}</em>${s === 'live' ? threads.strand(m) : ''}</button>${['live', 'wait'].includes(s) ? '' : `<button class="b ico sdp" data-a="putOne" data-v="${esc(m.ref)}" aria-label="${t('Put away {title}', { title: esc(m.part || t('Side question')) })}" title="${t('Put away')}">${ic('spool')}</button>`}</div>`; });
      return [t('Threads'), live.length ? (live.length === 1 ? t('1 at work') : t('{n} at work', { n: live.length })) : L.length > 1 ? t('all done') : '', some('threads', rows) + spool(w, put, L.filter(m => threads.state(m) === 'done').length)];
    },
    plan(w) { const p = w.segs.flatMap(s => s.m.map(m => [m, s.ai])).findLast(([m]) => m.r === 'plan' && m.list?.length); if (!p) return null; const L = p[0].list, n = L.filter(x => x.state === 'done').length; return [t('Plan'), n === L.length ? t('done') : t('{n} of {total} done', { n, total: L.length }), `<div class="${p[1]}">${threads.plan(L)}</div>`]; },
    made(w) {
      const P = new Map; for (const m of view.pages()) P.set(m.id, m); const F = w.files.map((f, i) => [f, i]).filter(([f]) => f.by).reverse();
      const L = [...[...P.values()].reverse().map(m => row('', `data-view="page" data-v="${esc(m.id)}"`, ic('page'), esc(m.title || t('Page')), t('Page'))), ...F.map(([f, i]) => row('', `data-a="file" data-v="${i}" title="${esc(f.path)}"`, ic(kindIcon(f.name)), esc(f.name), t('by {ai}', { ai: AI[f.by] || t('an AI') })))]; return L.length ? [t('Made here'), L.length, some('made', L)] : null;
    },
    sources(w) {
      const L = sources([w]); if (!L.length) return null;
      return [t('Sources'), L.length, `${some('sources', L.reverse().map(x => row('', `data-a="sideUrl" data-v="${esc(x.u)}" title="${esc(x.u)}"`, ic('globe'), esc(clip(x.t, 90)), x.t === x.h ? '' : esc(x.h))))}<button class="b up sda" data-a="sideCite">${ic('book')}${t('Cite these')}</button>`];
    },
    yours(w) { const L = w.files.map((f, i) => [f, i]).filter(([f]) => !f.by); return L.length ? [t('Files you added'), L.length, some('yours', L.map(([f, i]) => row('', `data-a="file" data-v="${i}" title="${esc(f.path)}"`, ic(kindIcon(f.name)), esc(base(f.name)), '')))] : null; },
    record(w) {
      const L = w.segs.map(s => { const n = sum(s.m.filter(m => m.r !== 'aside')), by = new Map; for (const m of s.m) if (m.r === 'aside') by.set(m.ai, (by.get(m.ai) || 0) + 1); return `<li>${nm(s.ai)} <span class="soft">${n ? t('{n} tokens', { n: k(n) }) : ''}</span><p>${esc(clip(s.m.find(m => m.r === 'you')?.t || '', 110))}</p>${by.size ? `<small class="soft">${t('With help from {list}', { list: [...by].map(([a, n]) => `${AI[a] || t('an AI')}${n > 1 ? ` (${n})` : ''}`).join(', ') })}</small>` : ''}</li>`; });
      return [t('Who did what'), '', `<ul class="sdw">${some('record', L)}</ul>${w.chat ? '' : w.statement ? `<label class="lbl" for="stm">${t('AI-use statement')}</label><textarea id="stm">${esc(w.statement)}</textarea><p class="soft sdn">${t('Check it against your course rules.')}</p><button class="b up" data-a="copy">${ic('copy')}${t('Copy')}</button> <button class="b" data-a="stmt">${t('Write again')}</button>` : `<button class="b up sda" data-a="stmt" title="${t('Written from this record, for schools that ask how you used AI')}">${ic('pen')}${t('Write an AI-use statement')}</button>`}`];
    },
    around(w) {
      const s = space(w.sp), on = S.settings.mcp.filter(m => m.app && m.on), dir = (w.cwd || s?.folder || '').split(/[\\/]/).filter(Boolean).slice(-2).join(' / ');
      return [t('Around this chat'), '', [w.due ? row('', 'data-a="more"', ic('clock'), t('Due'), new Date(w.due).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' })) : '', row('', 'data-a="folder"', ic('tray'), t('Folder'), esc(dir || t('Documents / Plait'))),
        s && memory.has(s) ? row('', 'data-a="sideMemory"', ic('bulb'), t('Memory'), t('What {space} remembers', { space: esc(s.name) })) : '', s ? row('', 'data-a="sideRules"', ic('pen'), t('Instructions'), s.about ? esc(clip(s.about, 60)) : t('None yet for this space')) : '',
        row('', 'data-a="tools"', ic('plug'), t('Apps'), on.length ? on.map(m => esc(m.name)).join(', ') : t('Connect Notion, Canva and more'), `<span class="sdl2">${on.slice(0, 4).map(m => logo(m.app)).join('')}</span>`)].join('')];
    },
  };
  let said = '';
  function fill() {
    if (!shown()) return; const w = work(); if (!w?.full) return;
    if (!pageOf?.isConnected || was !== w.id || said !== locale()) { said = locale(); box.innerHTML = `<div><header><h2>${t('Overview')}</h2><button class="b ico" data-a="side" aria-label="${t('Close the overview')}" title="${t('Close')}">${ic('shut')}</button></header>${Object.keys(PART).map(x => `<section data-k="${x}" hidden></section>`).join('')}</div>`; pageOf = box.firstChild; if (was !== w.id) all.clear(); was = w.id; box.scrollTop = 0; }
    for (const el of pageOf.querySelectorAll('section')) {
      const key = el.dataset.k, x = PART[key](w), html = x ? `<details ${mem.shut.includes(key) ? '' : 'open'}><summary>${x[0]}${x[1] ? ` <span>${x[1]}</span>` : ''}${ic('chev', 'chev')}</summary>${x[2]}</details>` : ''; if (el._h === html || (el.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA')) continue;
      el._h = html; blend(el, html); el.hidden = !html;
    }
  }
  box.addEventListener('toggle', e => { const key = e.target.closest?.('section')?.dataset.k; if (!key || !e.target.isConnected) return; const shut = mem.shut.filter(x => x !== key); if (!e.target.open) shut.push(key); if (shut.length === mem.shut.length) return; mem.shut = shut; keep(); fill(); }, true);
  let due = 0; const soon = () => { due ||= setTimeout(() => { due = 0; fill(); }, 200); };
  setInterval(() => { if (shown() && !document.hidden && threads.out().length) fill(); }, 1000);
  return {
    button, fit, soon, put, leave() { stage.classList.remove('who'); box.inert = true; }, draw: fit,
    act: {
      proc(v) { if (!seen.delete(v)) seen.add(v); fill(); }, async procStop(v) { try { await plait.stopProc(v); } catch (e) { oops(e); } },
      side() { if (wanted()) { mem.on = false; auto.delete(R.id); closed.add(R.id); } else { view.close(); mem.on = true; closed.delete(R.id); } keep(); fit(); },
      unwind() { if (!unwound.delete(R.id)) unwound.add(R.id); fill(); if (unwound.has(R.id)) box.querySelector('.spool')?.scrollIntoView({ block: 'nearest' }); }, putOne(v) { put([v], true); }, bringOne(v) { put([v], false); },
      putAll() { put(threads.all().filter(m => threads.state(m) === 'done' && !threads.away(m)).map(m => m.ref), true); }, bringAll() { put(threads.all().filter(threads.away).map(m => m.ref), false); },
      sideAll(v) { all.add(v); fill(); }, sideUrl(v) { view.web(v); }, sideMemory() { const w = work(); act.space(w.sp); act.vault(); },
      sideRules() { const w = work(); act.space(w.sp); const d = document.querySelector('.abt'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); $('sab')?.focus(); } },
      sideCite() { const L = sources([work()]); paper(L.length === 1 ? t('1 source') : t('{n} sources', { n: L.length }), t('In BibTeX, for Zotero, Overleaf and others. Open each page before you cite it: an AI can name a page that does not say what it claims.'), bib(L)); },
    },
  };
})();
