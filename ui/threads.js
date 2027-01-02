/* global lights, shots, stepRow, compactSteps, atWork, nowText, $, I, ic, AI, esc, md, S, R, work, doing, plait, view, oops, clip, usageLine, sync, act, elapsed, rich, toast, reduced, side, t, tMsg, locale */
// Threads: helpers that work beside the chat. In the chat they part from its cord and are tied back in when they are done.
// The card is made once and then only its rows change, so that nothing jumps or starts again while they work.
Object.assign(I, { spark: 'M12 4c.600 4.500 3 7.200 7.500 8-4.500.800-6.900 3.500-7.500 8-.600-4.500-3-7.200-7.500-8C9 11.200 11.400 8.500 12 4', hold: 'M7.500 7.500h9v9h-9z', spool: 'M6 4.500h12M6 19.500h12M9 4.500v15M15 4.500v15M9 8.500l6 2M9 12l6 2M9 15.500l6 2' });
const threads = (() => {
  const all = () => work()?.segs.flatMap(s => s.m).filter(m => m.th) || [], find = ref => all().find(m => m.ref === ref), first = t => (String(t || '').split('\n').map(l => l.replace(/^[#>*\-\s]+|[*_`]+/g, '').trim()).find(Boolean) || '');
  const time = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : t('{h} h {m} min', { h: Math.floor(s / 3600), m: Math.floor(s % 3600 / 60) }); }, took = m => m.wait ? '' : time((m.live ? Date.now() : m.end || m.at) - m.at);
  const state = m => m.wait ? 'wait' : m.live ? 'live' : m.stopped ? 'off' : m.error ? 'bad' : 'done', steps = n => n ? (n === 1 ? t('1 step') : t('{n} steps', { n })) : '';
  const isAway = m => !!m.away && !m.live && !m.wait, last = m => m.log?.at(-1), now = m => {
    const s = state(m); if (s === 'wait') return t('Waits for its turn'); if (s === 'off') return t('Stopped by you'); if (s === 'bad') return tMsg(m.error); const said = m.say?.findLast(x => x.t);
    if (s === 'live') { if (m.say?.at(-1)?.live) return t('Answering you'); const p = m.plan?.find(x => x.state === 'now'); if (p) return tMsg(p.t); if (m.t && !last(m)?.name) return t('Writing its report'); if (!m.step) return last(m)?.say ? first(last(m).say) : t('Getting started'); const d = doing(m.step); return tMsg(`${d.now} ${d.what}`.trim()); }
    if (m.kind === 'read' && m.reads && !said) { const s = m.pages ? (m.pages === 1 ? t('Read 1 page') : t('Read {n} pages', { n: m.pages })) : m.reads.length > 1 ? t('Read {n} texts', { n: m.reads.length }) : t('Read it'); return m.seen ? `${s} · ${m.seen === 1 ? t('1 picture') : t('{n} pictures', { n: m.seen })}` : s; }
    return first(said?.r === 'ai' ? said.t : m.t) || t('Done');
  };
  // How far the strand has come. A plan says it. Without one it grows with every step and never claims to be nearly there.
  const far = m => { const s = state(m); if (s === 'done') return 1; if (m.plan?.length) return Math.max(.06, m.plan.filter(x => x.state === 'done').length / m.plan.length * .94); return s === 'wait' ? 0 : .06 + .78 * (1 - Math.exp(-(m.n || 0) / 16)); };
  const y = x => 7 - 3.4 * Math.sin(x / 11), W = 132, wave = to => { let d = 'M2 7'; for (let x = 4; x <= to; x += 3) d += `L${x} ${y(x - 2).toFixed(1)}`; return d; };
  const strand = m => lay(far(m), m.n);
  function lay(f, steps) {
    const to = 2 + (W - 4) * f, n = Math.min(steps || 0, 22), knots = Array.from({ length: n }, (_, i) => { const x = 2 + (to - 6) * (i + 1) / (n + 1); return `<circle cx="${x.toFixed(1)}" cy="${y(x - 2).toFixed(1)}" r="2.2"/>`; }).join('');
    return `<svg class="ths" viewBox="0 0 ${W} 14" aria-hidden="true"><path class="rest" d="${wave(W - 2)}"/>${to > 5 ? `<path class="on" d="${wave(to)}"/>` : ''}<g>${knots}</g></svg>`;
  }
  const OUT = 'M-30 0C-30 20 -22 30 3 30', BACK = 'M3 30C-22 30 -30 42 -30 62';
  const row = m => `<svg class="thb" viewBox="0 0 34 62" aria-hidden="true"><path d="${OUT}"/><path class="back" d="${BACK}"/>${lights(OUT)}</svg><span class="thn">${ic(m.ai)}</span><span class="tht"><b></b><small></small></span><span class="thr"><span></span><em></em></span>`;
  const label = m => { const s = ({ wait: 'waits', live: 'works', off: 'stopped', bad: 'not finished', done: 'done' })[state(m)]; return t(s); };
  function fill(b, m) {
    const cls = `th ${m.ai} is-${state(m)}${m.up ? ' in' : ''}${view.showing?.(m.ref) ? ' here' : ''}${isAway(m) ? ' is-away' : ''}`; if (b.className !== cls) b.className = cls;
    const [, icon, tt, r] = b.children; if (b._ai !== m.ai) { b._ai = m.ai; icon.innerHTML = ic(m.ai); }
    const put = (e, x) => { if (e.textContent !== x) e.textContent = x; }; put(tt.children[0], m.part || t('Side question')); put(tt.children[1], state(m) === 'done' && b.nextElementSibling?.matches('.than') ? t('Answers you from its earlier work') : clip(now(m), 150)); put(r.children[1], [isAway(m) && t('Put away'), steps(m.n), took(m)].filter(Boolean).join(' · '));
    const k = `${m.n}|${far(m).toFixed(3)}`; if (b._k !== k) { b._k = k; r.children[0].innerHTML = strand(m); }
    b.setAttribute('aria-label', t('Thread {title}, {ai}, {state}. {now}', { title: m.part || t('Side question'), ai: AI[m.ai], state: label(m), now: now(m) }));
  }
  function head(L) {
    const n = s => L.filter(m => s.includes(state(m))).length, on = n(['live', 'wait']), bad = n(['bad', 'off']), done = n(['done']);
    if (on) return done ? (on === 1 ? t('1 thread at work, {done} done', { done }) : t('{n} threads at work, {done} done', { n: on, done })) : (on === 1 ? t('1 thread at work') : t('{n} threads at work', { n: on }));
    if (bad) return L.length === 1 ? t('1 thread, {bad} not finished', { bad }) : t('{n} threads, {bad} not finished', { n: L.length, bad });
    return L.length > 1 ? t('{n} threads, all done', { n: L.length }) : '';
  }
  // Those that work side by side are tied in at the AI that leads or judges them. L: [{ k, ai, st }], y: where a strand ends in its row. Threads, comparisons and reviews share it.
  function tie(e, L, lead, over, y = 21) {
    const n = L.length, h = n * 62, k = `${lead}|${L.map(x => x.k + x.ai).join()}`; if (e._k !== k) { e._k = k; e.style.height = `${h}px`; e.innerHTML = `<svg width="50" height="${h}" viewBox="0 0 50 ${h}">${L.map((x, i) => { const y0 = i * 62 + y, d = `M0 ${y0}C34 ${y0} 14 ${h / 2} 50 ${h / 2}`; return `<g class="${x.ai}"><path d="${d}"/><path class="on" pathLength="1" d="${d}"/></g>`; }).join('')}</svg><span class="thn">${ic(lead)}</span>`; e.offsetWidth; }
    e.querySelectorAll('g').forEach((g, i) => { g.setAttribute('class', `${L[i].ai} is-${L[i].st}`); }); e.className = `thj ${lead}${over ? ' is-done' : ''}`;
  }
  // What these threads are for: the skill that started them, when there was one.
  function kindOf(m) { if (m.kind === 'read' && m.reads) return t('Reading for {ai}', { ai: AI[m.by] }); const M = work().segs.flatMap(s => s.m), from = M.slice(0, M.indexOf(m)), i = from.findLastIndex(x => x.r === 'you' && !x.btw), said = [from[i], ...from.slice(i + 1).filter(x => x.r === 'tool')].map(x => /^\/(council|swarm)\b/.exec(x?.t || '')?.[1]).find(Boolean); return said === 'council' ? t('Council') : said ? t('Swarm') : t('Threads'); }
  // Redrawn from what is known now, without touching anything that stayed the same.
  function paint() {
    if (R.v !== 'work') return; const known = new Map(all().map(m => [m.ref, m]));
    for (const c of document.querySelectorAll('.thc')) { const L = [...c.querySelectorAll('.th')].map(b => { const m = known.get(b.dataset.v); if (m) fill(b, m); return m; }).filter(Boolean), [h, sub] = c.firstElementChild.children; if (!L.length) continue; const t0 = head(L), t1 = L.length === 1 && kindOf(L[0]) === t('Threads') ? '' : kindOf(L[0]); if (sub.textContent !== t0) sub.textContent = t0; if (h.textContent !== t1) h.textContent = t1; c.firstElementChild.hidden = !t0 && !t1;
      const e = c.querySelector('.thj'), seg = work().segs.find(s => s.m.includes(L[0])), on = !!e && !!seg && L.length > 1; if (!e) continue; c.classList.toggle('tied', on); e.hidden = !on; if (on) tie(e, L.map(m => ({ k: m.ref, ai: m.ai, st: state(m) })), seg.ai, L.every(m => state(m) === 'done')); }
    answers();
  }
  // A thread that goes on later in the chat. pass: your message went to it, so its answer stands here, read from the thread itself and never kept twice.
  const back = (m, id) => { const th = find(m.ref); return th ? `<section class="thc thg ${th.ai}" aria-label="${t('Thread')}"><p class="tmh" hidden><b></b> <span class="soft"></span></p><button class="th ${th.ai}" id="${m.pass ? `t${id}` : id}" data-a="thread" data-v="${esc(m.ref)}">${row(th)}</button>${m.pass ? `<div class="msg md than" id="${id}" data-of="${esc(m.id)}" data-v="${esc(m.ref)}"></div>${m.t ? `<p class="tok"><button class="b ico" data-a="copyMsg" data-v="${id}" aria-label="${t('Copy')}" title="${t('Copy')}">${ic('copy')}</button></p>` : ''}` : ''}</section>` : ''; };
  function answers() {
    for (const e of document.querySelectorAll('.than')) {
      const m = find(e.dataset.v), x = m?.say?.find(y => y.of === e.dataset.of), key = x ? `${x.t.length}|${!!x.live}|${!!x.shown}|${x.error || ''}` : ''; if (e._k === key) continue; e._k = key;
      e.classList.toggle('wait', !!x?.live && !!x.t); e.innerHTML = !x ? '' : `${x.t ? md(x.t, { live: x.live, shown: x.shown }) : ''}${x.error && !x.t ? `<p class="soft">${esc(tMsg(x.error))}</p>` : ''}`;
    }
  }
  let due = 0; const soon = () => { due ||= setTimeout(() => { due = 0; paint(); }, 120); };
  setInterval(() => { if (R.v === 'work' && !document.hidden && document.querySelector('.th.is-live')) paint(); }, 1000);

  /* ---------- one thread, open beside the chat ---------- */
  // What it said stands between its steps. Repeated steps are put together, as in the main chat.
  const stepsOf = log => { const out = []; let run = []; const flush = () => { out.push(...compactSteps(run).map(r => stepRow(r))); run = []; }; for (const x of log) if (x.say) { flush(); out.push(`<p class="ths-say">${esc(x.say)}</p>`); } else run.push(x); flush(); return out; };
  const plan = (L, open) => `<ul class="plan">${L.map(p => `<li class="p-${p.state}">${p.state === 'done' ? ic('ok') : '<i></i>'}<span>${esc(tMsg(p.t))}</span></li>`).join('')}</ul>`;
  const mdCache = new Map(), renderDone = x => {
    const k = `${locale()}|${x.t.length}|${x.shown ? x.shown.length : 0}|${x.t}`;
    if (mdCache.has(k)) return mdCache.get(k);
    const h = md(x.t, { live: false, shown: x.shown });
    if (mdCache.size > 60) mdCache.delete(mdCache.keys().next().value);
    mdCache.set(k, h); return h;
  };
  // The main AI has the report of its own thread, and what m.told counts. Only what it does not know yet can be sent, so the button never stands under the answer to its own task.
  const knows = (m, i) => { if (i === 'root') return m.told != null || !!m.live || !(m.error || m.stopped); const x = m.say[i]; return !!x.of || (m.told == null ? !!m.live : i < m.told); };
  const byYou = (m, i) => { const q = m.say.slice(0, i).findLast(x => x.r === 'you'); return !!q && !q.by && !m.say[i].of; };
  const msgBar = (key, sent, known, yours, hint) => `<p class="tok thtok">${sent ? `<span class="thsent">${ic('ok')}${t('Sent to main chat')}</span>` : known && yours ? `<span class="thsent quiet">${ic('ok')}${t('The main chat knows this')}</span>` : ''}<button class="b ico" data-view="thcopy" data-v="${key}" aria-label="${t('Copy')}" title="${t('Copy')}">${ic('copy')}</button>${sent || known ? '' : `<button class="b thsend" data-view="thmain" data-v="${key}" title="${t('Send this to the main chat so the main AI acts on it')}">${ic('back')}<span>${t('Send to main chat')}</span></button>${hint ? `<span class="soft">${t('or it goes along with your next message there')}</span>` : ''}`}</p>`;
  const parts = m => {
    const s = state(m), all = m.log || [], run = s === 'live' && !m.t && m.step && !m.say?.at(-1)?.live && !m.plan?.some(x => x.state === 'now') ? atWork(all) : [], log = all.slice(0, all.length - run.length), L = [`<details class="thq"><summary>${t('The task it got')}${ic('chev', 'chev')}</summary><div>${esc(tMsg(m.q) || t('Its program did not say.'))}</div></details>`];
    if (m.tries?.length) L.push(`<p class="soft thx">${m.tries.filter(x => s !== 'bad' || x !== m.tries.at(-1)).map(x => esc(t('{ai} tried first: {error}', { ai: AI[x.ai] || t('An AI'), error: tMsg(x.error) }))).join('<br>')}</p>`);
    if (m.plan?.length) L.push(plan(m.plan));
    if (log.length) { const n = log.filter(x => x.name).length; if (s === 'live' && !m.t) L.push('<div class="thl">', ...stepsOf(log), '</div>'); else L.push(`<details class="thl"><summary>${n ? t('What it did, {steps}', { steps: steps(m.n || n) }) : t('What it said on the way')}${ic('chev', 'chev')}</summary>${stepsOf(log).join('')}</details>`); }
    if (m.pics?.length) L.push(shots.strip(m.pics.map(p => ({ ...p, n: m.part || t('Picture') })), m.ai));
    if (m.t) { const rootLive = m.live && !m.say?.length; L.push(`<div class="msg md ${rootLive ? 'wait' : ''}" data-thmsg="root">${rootLive ? md(m.t, { live: true, shown: m.shown }) : renderDone(m)}</div>${rootLive ? '' : msgBar('root', m.sent, knows(m, 'root'))}`); }
    if (m.wrote?.length) L.push(`<p class="soft thw">${ic('file')}${t('Changed')} ${m.wrote.map(p => `<button class="b" data-view="file" data-v="${esc(p)}">${esc(p.split(/[\\/]/).pop())}</button>`).join('')}</p>`);
    (m.say || []).forEach((x, i) => L.push(x.r === 'you' ? `${x.by ? `<p class="soft thx mid">${esc(t('{ai} gave it the next task', { ai: AI[x.by] }))}</p>` : ''}<div class="msg you">${esc(x.t)}</div>${!x.heard && m.live && m.later?.some(y => y.at === x.at) ? `<p class="soft thx mid">${t('Answered when this part is done')}</p>` : ''}` : `<div class="msg md ${x.live ? 'wait' : ''}" data-thmsg="${i}">${x.live ? md(x.t, { live: true, shown: x.shown }) : renderDone(x)}</div>${x.error ? `<p class="soft thx">${esc(tMsg(x.error))}</p>` : ''}${!x.live && x.t ? msgBar(String(i), x.sent, knows(m, i), byYou(m, i), i === m.say.length - 1) : ''}`));
    if (m.error && s === 'bad') L.push(`<p class="thx bad">${ic('warn')}${esc(tMsg(m.error))}</p>`); if (s === 'off') L.push(`<p class="soft thx">${t('You stopped this thread.')}</p>`);
    if (s === 'live' && !(m.say?.at(-1)?.live)) { L.push(`<p class="thnow ${m.ai}"><span class="wait"></span>${esc(run.length ? nowText(run) : now(m))}</p>`); } if (s === 'wait') L.push(`<p class="soft thx">${t('It starts when one of the others is done.')}</p>`);
    if (usageLine(m)) L.push(`<p class="tok">${usageLine(m)}</p>`); return L;
  };
  // <div> pieces above stay whole for sync(), so the log is joined first.
  const whole = L => { const i = L.indexOf('<div class="thl">'); if (i < 0) return L; const j = L.indexOf('</div>', i); return [...L.slice(0, i), L.slice(i, j + 1).join(''), ...L.slice(j + 1)]; };
  const typed = new Map();
  function page(th, box) {
    const m0 = find(th.th); if (!m0) { box.innerHTML = `<div class="vo"><p class="soft">${t('This thread is no longer in this chat.')}</p></div>`; return { find: null, bar: () => ['', ''] }; }
    box.classList.add('thv'); box.innerHTML = `<div class="thp ${m0.ai}"></div><form class="ask1 thf ${m0.ai}" data-thread="${esc(th.th)}"><textarea class="bare" rows="1" aria-label="${t('Write to this thread')}"></textarea><button class="b go" aria-label="${t('Send to this thread')}" title="${t('Send')}" data-key="Enter">${ic('send')}</button></form>`;
    const [body, form] = box.children, ta = form.firstChild, go = form.lastChild; ta.value = typed.get(th.th) || ''; const can = () => { typed.set(th.th, ta.value); go.disabled = !ta.value.trim(); }; can(); ta.oninput = can;
    const send = async () => { const x = ta.value.trim(); if (!x) return; ta.value = ''; can(); try { await plait.tell(R.id, th.th, x); } catch (e) { if (ta.isConnected ? !ta.value : !typed.get(th.th)) { if (ta.isConnected) { ta.value = x; can(); } else typed.set(th.th, x); } oops(e); } };
    form.addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); send(); }); ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && (S.settings.enter !== 'ctrl' || e.ctrlKey)) { e.preventDefault(); send(); } };
    let was = '', soon, away = false, had = 0, tq = false;
    const host = box.parentElement, tb = document.createElement('button');
    tb.className = 'tail thtail'; tb.type = 'button'; tb.inert = true;
    tb.innerHTML = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1.500C15 5 5 9 10 14V21"/>' + lights('M10 1.500C15 5 5 9 10 14V21') + '<path class="tip" d="M4.500 15.800 10 21.300 15.500 15.800"/></svg><span></span>';
    host.append(tb);
    const sizeOf = m => (m.t?.length || 0) + (m.say || []).reduce((n, x) => n + (x.t?.length || 0) + 1, 0);
    const placeTail = () => {
      tq = false; const m = find(th.th); if (!m || !box.isConnected) { tb.classList.remove('on'); tb.inert = true; return; }
      const left = box.scrollHeight - box.scrollTop - box.clientHeight, on = left > (away ? 120 : Math.max(220, box.clientHeight * .45));
      if (on && !away) had = sizeOf(m); away = on;
      tb.classList.toggle('on', on); tb.inert = !on; if (!on) return;
      const live = state(m) === 'live', txt = live ? t('{ai} is at work', { ai: AI[m.ai] }) : sizeOf(m) > had ? t('New answer') : '';
      const cls = `tail thtail on ${m.ai}${live ? ' live' : ''}${txt ? ' tells' : ''}`; if (tb.className !== cls) tb.className = cls;
      if (txt && tb.lastChild.textContent !== txt) tb.lastChild.textContent = txt;
      tb.setAttribute('aria-label', txt ? t('Go to the newest message. {what}', { what: txt }) : t('Go to the newest message')); tb.title = t('Newest message (Alt+End)');
      const o = host.getBoundingClientRect(), r = box.getBoundingClientRect(), f = form.getBoundingClientRect();
      tb.style.left = `${(f.width ? f.left + f.width / 2 : r.left + r.width / 2) - o.left}px`;
      tb.style.top = `${(f.width ? Math.min(f.top, r.bottom) : r.bottom) - o.top - 52}px`;
    };
    const soonTail = () => { if (!tq) { tq = true; requestAnimationFrame(placeTail); } };
    const goEnd = () => {
      const end = () => { box.scrollTop = 1e7; }; end(); requestAnimationFrame(() => { end(); requestAnimationFrame(end); });
      if (!reduced.matches && !S.settings.still) body.animate([{ transform: 'translateY(22px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      ta.focus({ preventScroll: true }); soonTail();
    };
    tb.addEventListener('click', goEnd);
    box.addEventListener('scroll', soonTail, { passive: true });
    const ro = new ResizeObserver(soonTail); ro.observe(box);
    const onKey = e => { if (e.key === 'End' && e.altKey && !e.ctrlKey && (host.contains(document.activeElement) || host.contains(e.target)) && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopPropagation(); if (away) goEnd(); } };
    document.addEventListener('keydown', onKey, true);
    const sending = new Set();
    const msgOf = v => { const m = find(th.th); return !m ? '' : v === 'root' ? m.t || '' : m.say?.[+v]?.t || ''; };
    const tick = () => {
      const m = find(th.th); if (!m) return; const low = box.scrollHeight - box.scrollTop - box.clientHeight < 80; if (body._ai !== m.ai) { body._ai = m.ai; body.className = 'thp ' + m.ai; form.className = `ask1 thf ${m.ai}`; }
      sync(body, whole(parts(m))); ta.placeholder = m.live || m.wait ? t('Write to it while it works') : isAway(m) ? t('Write to it to bring it back') : t('Ask {ai} more about this', { ai: AI[m.ai] }); if (low) box.scrollTop = 1e7; const key = state(m) + isAway(m); if (was && was !== key) view.refresh(); was = key; soonTail();
    }; tick();
    return { text: () => { const m = find(th.th); return [m.t, ...(m.say || []).map(x => `${x.r === 'you' ? t('You') : AI[m.ai]}: ${x.t}`)].filter(Boolean).join('\n\n'); }, tick: () => { soon ||= setTimeout(() => { soon = 0; if (body.isConnected) tick(); }, 60); }, shut() { clearTimeout(soon); tb.remove(); box.removeEventListener('scroll', soonTail); ro.disconnect(); document.removeEventListener('keydown', onKey, true); },
      bar: () => { const m = find(th.th) || m0, s = state(m), sib = all().filter(x => x.group && x.group === m.group), i = sib.indexOf(m); const stateText = m.own ? (s === 'wait' ? t('Waits for its turn, started by {ai} itself', { ai: esc(AI[m.by]) }) : s === 'live' ? t('At work, started by {ai} itself', { ai: esc(AI[m.by]) }) : s === 'off' ? t('Stopped, started by {ai} itself', { ai: esc(AI[m.by]) }) : s === 'bad' ? t('Not finished, started by {ai} itself', { ai: esc(AI[m.by]) }) : t('Done in {time}, started by {ai} itself', { time: took(m), ai: esc(AI[m.by]) })) : s === 'wait' ? t('Waits for its turn') : s === 'live' ? t('At work') : s === 'off' ? t('Stopped') : s === 'bad' ? t('Not finished') : t('Done in {time}', { time: took(m) }); return [`<span class="ai ${m.ai}">${ic(m.ai)}${esc(AI[m.ai])}</span><span>${stateText}</span>`,
        `${sib.length > 1 ? `<button class="b ico" data-view="thprev" aria-label="${t('Previous thread')}" title="${t('Previous thread')}" ${i ? '' : 'disabled'}>${ic('back')}</button><button class="b ico turn" data-view="thnext" aria-label="${t('Next thread')}" title="${t('Next thread')}" ${i < sib.length - 1 ? '' : 'disabled'}>${ic('back')}</button>` : ''}${(s === 'live' || s === 'wait') && (!m.own || m.can) ? `<button class="b up" data-view="thstop">${ic('hold')}${t('Stop')}</button>` : `<button class="b up" data-view="thput" title="${isAway(m) ? t('Put it back in the overview') : t('Take it out of the overview. It stays in the chat, and comes back when its work goes on.')}">${ic('spool')}${isAway(m) ? t('Bring back') : t('Put away')}</button>`}`]; },
      act: {
        thstop() { plait.endThread(R.id, th.th).catch(oops); },
        thput() { const m = find(th.th); if (m) side.put([m.ref], !isAway(m)); },
        thprev() { go2(-1); },
        thnext() { go2(1); },
        thcopy(v) { const txt = msgOf(v), el = body.querySelector(`[data-thmsg="${CSS.escape(v)}"]`); if (el && txt) rich(el, txt); },
        async thmain(v) { const txt = msgOf(v), k = `${th.th}:${v}`; if (!txt || sending.has(k)) return; sending.add(k); try { await plait.toMain(R.id, th.th, txt, v); toast(t('Sent to the main chat.')); } catch (e) { oops(e); } finally { sending.delete(k); } },
      } };
    function go2(d) { const m = find(th.th), sib = all().filter(x => x.group === m.group), n = sib[sib.indexOf(m) + d]; if (n) view.thread(R.id, n.ref, th); }
  }
  return {
    find, page, paint, soon, back, state, away: isAway, all, now, took, strand, lay, row, tie, label, plan, title: ref => find(ref)?.part || t('Thread'), ai: ref => find(ref)?.ai,
    out: () => all().filter(m => m.live || m.wait),
    // The card in the chat. Its text depends only on which threads it holds, so sync() leaves it alone while they work.
    card: (L, ids) => `<section class="thc" aria-label="${t('Threads')}"><p class="tmh"><b></b> <span class="soft"></span></p>${L.map((m, i) => `<button class="th ${m.ai}" id="${ids[i]}" data-a="thread" data-v="${esc(m.ref)}">${row(m)}</button>`).join('')}<span class="thj" aria-hidden="true" hidden></span></section>`,
  };
})();
