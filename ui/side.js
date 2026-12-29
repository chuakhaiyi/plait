/* global S, R, $, I, ic, AI, esc, clip, nm, k, used, sum, work, works, space, threads, view, coord, sources, bib, paper, logo, memory, act, order, last, statement, toast, reduced */
// The panel beside a chat: who is working now, the plan, what was made, the sources, and the record of who did what. Nothing in it is only for code.
Object.assign(I, { panel: 'M6.500 5h11A2.500 2.500 0 0 1 20 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 16.500v-9A2.500 2.500 0 0 1 6.500 5M14 5v14M16.500 9h1M16.500 12h1' });
const side = (() => {
  const mem = (() => { try { return { on: false, shut: [], ...JSON.parse(localStorage.side || '{}') }; } catch { return { on: false, shut: [] }; } })(), keep = () => { try { localStorage.side = JSON.stringify(mem); } catch { /* only a preference */ } };
  // auto: chats where a thread opened it. closed: chats where you closed it, so it does not come back by itself.
  const auto = new Set, closed = new Set, met = new Map, all = new Set(), box = $('who'), stage = $('stage'), few = 5; let was = '', pageOf = null;
  const wanted = () => R.v === 'work' && !!work()?.full && !view.isOpen() && (mem.on || auto.has(R.id)), shown = () => stage.classList.contains('who');
  function fit() { const on = wanted(); stage.classList.toggle('who', on); box.inert = !on; document.querySelector('[data-a=side]')?.setAttribute('aria-pressed', on); if (on) fill(); }
  function button() {
    const w = work(), L = threads.out(), old = met.get(w.id), refs = threads.all().map(m => m.ref); met.set(w.id, new Set(refs));
    if (L.some(m => !old?.has(m.ref)) && !closed.has(w.id) && stage.clientWidth > 860) auto.add(w.id);
    return `<button class="b up sdb ${L.length ? L[0].ai : ''}" data-a="side" aria-pressed="${wanted()}" title="${wanted() ? 'Close the overview' : 'Threads, plan, files, sources and who did what'}">${L.length ? '<i class="sdl"></i>' : ic('panel')}${L.length ? `${L.length} at work` : 'Overview'}</button>`;
  }

  /* ---------- the parts ---------- */
  const row = (cls, attrs, icon, name, sub, end = '') => `<button class="sdr ${cls}" ${attrs}>${icon}<span><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
  const some = (key, L) => all.has(key) || L.length <= few + 1 ? L.join('') : `${L.slice(0, few).join('')}<button class="b sdm" data-a="sideAll" data-v="${key}">Show all ${L.length}</button>`;
  const base = p => String(p).split(/[\\/]/).pop(), kindIcon = f => /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(f) ? 'eye' : /\.(xlsx?|csv|tsv)$/i.test(f) ? 'chart' : /\.(js|ts|py|java|c|cpp|cs|go|rs|html?|css|json|sh|ps1)$/i.test(f) ? 'code' : 'file';
  const PART = {
    // The board, beside the coordinator's own chat. A chat that does a job shows only that job.
    jobs(w) { const s = space(w.sp); if (coord.lead(w)) return ['Jobs', esc(coord.says(s)), coord.list(s.id, true) || '<p class="soft sdn" style="padding:0 10px">None yet.</p>']; const j = coord.jobOf(w); return j ? ['Job', '', `<p style="margin:2px 10px 8px">${esc(j.want ? `Done when: ${j.want}` : j.t)}</p>${coord.chat(w.job.sp) ? `<button class="b up sda" data-a="work" data-v="${esc(coord.chat(w.job.sp))}">${ic('coord')}Its coordinator</button>` : ''}`] : null; },
    threads(w) {
      const L = threads.all(); if (!L.length) return null; const live = L.filter(m => m.live || m.wait), rank = m => ({ live: 0, wait: 1, bad: 2, off: 3, done: 4 })[threads.state(m)];
      const rows = [...L].sort((a, b) => rank(a) - rank(b) || b.at - a.at).map(m => { const s = threads.state(m); return `<button class="sdt ${m.ai} is-${s}" data-a="thread" data-v="${esc(m.ref)}" aria-label="Thread ${esc(m.part || 'Side question')}, ${AI[m.ai] || ''}, ${threads.label(m)}"><span class="thn">${ic(m.ai)}</span><span class="tht"><b>${esc(m.part || 'Side question')}</b><small>${esc(clip(threads.now(m), 120))}</small></span><em>${threads.took(m)}</em>${s === 'live' ? threads.strand(m) : ''}</button>`; });
      return ['Threads', live.length ? `${live.length} at work` : L.length > 1 ? 'all done' : '', some('threads', rows)];
    },
    plan(w) { const p = w.segs.flatMap(s => s.m.map(m => [m, s.ai])).findLast(([m]) => m.r === 'plan' && m.list?.length); if (!p) return null; const L = p[0].list, n = L.filter(x => x.state === 'done').length; return ['Plan', n === L.length ? 'done' : `${n} of ${L.length} done`, `<div class="${p[1]}">${threads.plan(L)}</div>`]; },
    made(w) {
      const P = new Map; for (const m of view.pages()) P.set(m.id, m); const F = w.files.map((f, i) => [f, i]).filter(([f]) => f.by).reverse();
      const L = [...[...P.values()].reverse().map(m => row('', `data-view="page" data-v="${esc(m.id)}"`, ic('page'), esc(m.title || 'Page'), 'Page')), ...F.map(([f, i]) => row('', `data-a="file" data-v="${i}" title="${esc(f.path)}"`, ic(kindIcon(f.name)), esc(f.name), `by ${AI[f.by] || 'an AI'}`))]; return L.length ? ['Made here', L.length, some('made', L)] : null;
    },
    sources(w) {
      const L = sources([w]); if (!L.length) return null;
      return ['Sources', L.length, `${some('sources', L.reverse().map(x => row('', `data-a="sideUrl" data-v="${esc(x.u)}" title="${esc(x.u)}"`, ic('globe'), esc(clip(x.t, 90)), x.t === x.h ? '' : esc(x.h))))}<button class="b up sda" data-a="sideCite">${ic('book')}Cite these</button>`];
    },
    yours(w) { const L = w.files.map((f, i) => [f, i]).filter(([f]) => !f.by); return L.length ? ['Files you added', L.length, some('yours', L.map(([f, i]) => row('', `data-a="file" data-v="${i}" title="${esc(f.path)}"`, ic(kindIcon(f.name)), esc(base(f.name)), '')))] : null; },
    record(w) {
      const L = w.segs.map(s => { const n = sum(s.m.filter(m => m.r !== 'aside')), by = new Map; for (const m of s.m) if (m.r === 'aside') by.set(m.ai, (by.get(m.ai) || 0) + 1); return `<li>${nm(s.ai)} <span class="soft">${n ? `${k(n)} tokens` : ''}</span><p>${esc(clip(s.m.find(m => m.r === 'you')?.t || '', 110))}</p>${by.size ? `<small class="soft">With help from ${[...by].map(([a, n]) => `${AI[a] || 'an AI'}${n > 1 ? ` (${n})` : ''}`).join(', ')}</small>` : ''}</li>`; });
      return ['Who did what', '', `<ul class="sdw">${some('record', L)}</ul>${w.chat ? '' : w.statement ? `<label class="lbl" for="stm">AI-use statement</label><textarea id="stm">${esc(w.statement)}</textarea><p class="soft sdn">Check it against your course rules.</p><button class="b up" data-a="copy">${ic('copy')}Copy</button> <button class="b" data-a="stmt">Write again</button>` : `<button class="b up sda" data-a="stmt" title="Written from this record, for schools that ask how you used AI">${ic('pen')}Write an AI-use statement</button>`}`];
    },
    around(w) {
      const s = space(w.sp), on = S.settings.mcp.filter(m => m.app && m.on), dir = (w.cwd || s?.folder || '').split(/[\\/]/).filter(Boolean).slice(-2).join(' / ');
      return ['Around this chat', '', [w.due ? row('', 'data-a="more"', ic('clock'), 'Due', new Date(w.due).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'long' })) : '', row('', 'data-a="folder"', ic('tray'), 'Folder', esc(dir || 'Documents / Plait')),
        s && memory.has(s) ? row('', 'data-a="sideMemory"', ic('bulb'), 'Memory', `What ${esc(s.name)} remembers`) : '', s ? row('', 'data-a="sideRules"', ic('pen'), 'Instructions', s.about ? esc(clip(s.about, 60)) : 'None yet for this space') : '',
        row('', 'data-a="tools"', ic('plug'), 'Apps', on.length ? on.map(m => esc(m.name)).join(', ') : 'Connect Notion, Canva and more', `<span class="sdl2">${on.slice(0, 4).map(m => logo(m.app)).join('')}</span>`)].join('')];
    },
  };
  function fill() {
    if (!shown()) return; const w = work(); if (!w?.full) return;
    if (!pageOf?.isConnected || was !== w.id) { box.innerHTML = `<div><header><h2>Overview</h2><button class="b ico" data-a="side" aria-label="Close the overview" title="Close">${ic('shut')}</button></header>${Object.keys(PART).map(x => `<section data-k="${x}" hidden></section>`).join('')}</div>`; pageOf = box.firstChild; if (was !== w.id) all.clear(); was = w.id; box.scrollTop = 0; }
    for (const el of pageOf.querySelectorAll('section')) {
      const key = el.dataset.k, x = PART[key](w), html = x ? `<details ${mem.shut.includes(key) ? '' : 'open'}><summary>${x[0]}${x[1] ? ` <span>${x[1]}</span>` : ''}${ic('chev', 'chev')}</summary>${x[2]}</details>` : ''; if (el._h === html || (el.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA')) continue;
      const at = el.contains(document.activeElement) && [...el.querySelectorAll('button,summary')].indexOf(document.activeElement); el._h = html; el.innerHTML = html; el.hidden = !html; if (at !== false && at >= 0) el.querySelectorAll('button,summary')[at]?.focus({ preventScroll: true });
    }
  }
  box.addEventListener('toggle', e => { const key = e.target.closest?.('section')?.dataset.k; if (!key || !e.target.isConnected) return; const shut = mem.shut.filter(x => x !== key); if (!e.target.open) shut.push(key); if (shut.length === mem.shut.length) return; mem.shut = shut; keep(); fill(); }, true);
  let due = 0; const soon = () => { due ||= setTimeout(() => { due = 0; fill(); }, 200); };
  setInterval(() => { if (shown() && !document.hidden && threads.out().length) fill(); }, 1000);
  return {
    button, fit, soon, leave() { stage.classList.remove('who'); box.inert = true; }, draw: fit,
    act: {
      side() { if (wanted()) { mem.on = false; auto.delete(R.id); closed.add(R.id); } else { view.close(); mem.on = true; closed.delete(R.id); } keep(); fit(); },
      sideAll(v) { all.add(v); fill(); }, sideUrl(v) { view.web(v); }, sideMemory() { const w = work(); act.space(w.sp); act.vault(); },
      sideRules() { const w = work(); act.space(w.sp); const d = document.querySelector('.abt'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); $('sab')?.focus(); } },
      sideCite() { const L = sources([work()]); paper(`${L.length} source${L.length > 1 ? 's' : ''}`, 'In BibTeX, for Zotero, Overleaf and others. Open each page before you cite it: an AI can name a page that does not say what it claims.', bib(L)); },
    },
  };
})();
