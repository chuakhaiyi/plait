/* global blend, S, R, $, I, ic, AI, esc, clip, k, sec, pop, op, shut, sure, toast, oops, plait, act, all, works, work, space, last, dialog, saveSettings, draw, askCard, clock, pick, paint, keep1, nowPage, order, usable, t, tMsg, locale */
// The board of a space: jobs in chats of their own, routes, and an optional goal, held by a chat that sees the whole space. What is on the board comes from src/board.js.
Object.assign(I, { coord: 'M12 5.500v4M12 9.500C12 13 6.500 11.500 6.500 15M12 9.500c0 3.500 5.500 2 5.500 5.500M12 9.500V15M14 4.500a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8.300 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0M13.800 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0M19.300 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0', play: 'M8.500 6.500v11l9-5.500z', route: 'M6 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4M8 5.500h6.500c4 0 4 6.500 0 6.500h-5c-4 0-4 6.500 0 6.500H16', cap: 'M3.500 9.500L12 5.500l8.500 4L12 13.500zM7 11.500V16c2.800 2.200 7.200 2.200 10 0v-4.500M20.500 9.500V14' });
const coord = (() => {
  const DEF = { on: true, most: 2, self: true, spare: 10, look: 'ask' };
  const conf = s => ({ ...DEF, ...(s?.coord || {}) }), of = id => S.boards?.find(b => b.sp === id), has = s => !!s && conf(s).on !== false;
  const chat = id => { const c = of(id)?.chat; return c && works.has(c) ? c : ''; }, jobs = id => of(id)?.jobs || [], open = j => !['done', 'dropped'].includes(j.st);
  // A chat outside every space has a small board of its own. It lives as long as that chat.
  const lone = sp => String(sp).startsWith('chat_') ? sp.slice(5) : '', home = sp => { const id = lone(sp), w = id && works.get(id); return id ? w && { id: sp, name: w.t } : space(sp); }, key = w => jobs('chat_' + w.id).length ? 'chat_' + w.id : w.sp || 'chat_' + w.id;
  // Chats the board shows already. The list below it holds the others.
  const mine = w => { if (w.job && lone(w.job.sp)) return !w.sp && !!home(w.job.sp) && jobs(w.job.sp).some(j => j.work === w.id); const s = space(w.sp); return has(s) && (w.id === chat(s.id) || jobs(s.id).some(j => j.work === w.id)); };
  const asksOf = id => S.asks.filter(a => works.get(a.work)?.sp === id);
  const GROUPS = [['at', 'At work', j => j.st === 'working'], ['you', 'Needs a look', j => j.st === 'stuck' || (j.st === 'check' && j.doubts?.length)], ['check', 'Ready', j => j.st === 'check' && !j.doubts?.length], ['next', 'Next', j => j.st === 'next']];
  let at = ''; // the space whose rows are being drawn
  const bt = (what, j, icon, name, on) => `<button class="b ico" data-a="coDo" data-v="${what} ${esc(j.id)} ${esc(at)}"${on === undefined ? '' : ` aria-pressed="${!!on}"`} aria-label="${esc(name)}: ${esc(j.t)}" title="${esc(name)}">${ic(icon)}</button>`;
  const saw = j => { const n = j.proof?.files.length || 0; return [n ? (n === 1 ? t('1 file changed') : t('{n} files changed', { n })) : t('No files changed'), ({ passed: t('check passed'), failed: t('check failed'), none: t('check not run') })[j.proof?.check]].filter(Boolean).join(', '); };
  function now(j) {
    if (j.st === 'working') return S.asks.some(a => a.work === j.work) ? t('Waits for your answer') : j.phase ? t('{ai} reviews it since {time}', { ai: AI[j.second] || t('Another AI'), time: clock(j.start) }) : t('At work since {time}', { time: clock(j.start) });
    if (j.st === 'next') return j.hold ? tMsg(j.hold.replace(/\bJ\d+\b/g, id => { const y = jobs(at).find(y => y.id === id); return y ? `“${clip(y.t, 40)}”` : id; })) : t('Starts soon'); if (j.st === 'stuck') return [tMsg(j.why), ...(j.doubts || []).map(d => tMsg(d) + '.')].filter(Boolean).join(' ');
    if (j.st === 'check') return j.doubts?.length ? j.doubts.map(d => tMsg(d)).join('. ') + '.' : `${j.steps?.at(-1)?.res === 'clear' ? `${t('{ai} found nothing open.', { ai: AI[j.second] || t('The reviewer') })} ` : ''}${saw(j)}`; return j.st === 'dropped' ? (j.note ? t('Dropped: {note}', { note: tMsg(j.note) }) : t('Dropped')) : tMsg(j.note) || saw(j);
  }
  // The way a job went, as one length of cord: who wrote it, who reviewed it, where it went back, and what comes next.
  const NAMES = { write: 'Write', fix: 'Fix', review: 'Review' }, strand = '<svg class="jl" viewBox="0 0 30 12" aria-hidden="true"><path d="M1 6C8 0 12 0 15 6s8 6 14 0"/></svg>', loop = '<svg class="jl" viewBox="0 0 30 12" aria-hidden="true"><path d="M1 4c9 0 9 6 14 6 4 0 4-7 0-7s-3 6 14 6"/></svg>';
  const stop = (cls, icon, text, back) => `<li class="${cls}${back ? ' isback' : ''}">${back === null ? '' : back ? loop : strand}<i>${ic(icon)}</i><b>${text}</b></li>`;
  function line(j) {
    const L = j.steps || [], busy = j.st === 'working', out = L.map((s, i) => {
      let text;
      if (s.do === 'review') {
        if (s.res === 'issues') text = s.n === 1 ? t('Review, 1 finding') : t('Review, {n} findings', { n: s.n });
        else if (s.res === 'clear') text = t('Review, clear');
        else if (s.res === 'unsure') text = t('Review, unclear');
        else if (s.res === 'none') text = t('Review, nobody free');
        else if (s.res === 'cut') text = t('Review, cut off');
        else text = t('Review');
      } else if (s.res === 'limit') text = s.do === 'fix' ? t('Fix, limit reached') : t('Write, limit reached');
      else if (s.res === 'cut') text = s.do === 'fix' ? t('Fix, cut off') : t('Write, cut off');
      else text = s.do === 'fix' ? t('Fix') : t('Write');
      const ai = s.ai || (i === L.length - 1 ? j.who : ''); return stop(`${AI[ai] ? ai : ''} ${s.res || ''}${busy && i === L.length - 1 ? ' live' : ''}`, I[ai] ? ai : 'who', text, i ? L[i - 1].res === 'issues' : null);
    });
    if (!L.length) out.push(stop('jp', 'pen', t('Write'), null)); if (j.review && ['next', 'working'].includes(j.st) && !L.some(s => s.do === 'review' && s.at >= (j.cycle || 0))) out.push(stop('jp', 'eye', t('Review')));
    out.push(j.st === 'done' ? stop('call', 'ok', t('Accepted')) : j.st === 'dropped' ? '' : ENDED(j) ? stop('call', 'hand', t('Your call')) : stop('jp', 'hand', t('Your call'))); return `<ol class="jline" aria-label="${t('Steps of this job')}">${out.join('')}</ol>`;
  }
  // The chat a job reports to: the one that asked for it, or the one that holds the goal.
  const chief = (j, sp) => j.from && works.has(j.from) && key(works.get(j.from)) === sp ? j.from : chat(sp), asked = w => !!w && !w.job && jobs(key(w)).some(j => j.from === w.id);
  const ENDED = j => ['check', 'stuck'].includes(j.st), long = j => j.review || (j.steps || []).length > 1;
  function row(j, sp) {
    at = sp || at; const look = bt('review', j, 'eye', j.review ? t('Do not have it reviewed') : t('Have another AI review it'), !!j.review), again = j.work ? bt('review', j, 'eye', t('Have another AI review it now')) : '';
    const who = I[j.who || j.ai] ? j.who || j.ai : '', b = { working: (j.phase ? '' : look) + bt('stop', j, 'hold', t('Stop')), next: look + bt('now', j, 'play', t('Start now')) + bt('drop', j, 'shut', t('Drop')), check: again + bt('accept', j, 'ok', t('Accept')) + bt('redo', j, 'pen', t('Send back')), stuck: (j.work ? bt('redo', j, 'pen', t('Write to it')) : bt('now', j, 'play', t('Start now'))) + bt('accept', j, 'ok', t('Accept as it is')) + bt('drop', j, 'shut', t('Drop')) }[j.st] || bt('open', j, 'sync', t('Open again'));
    const name = `<b>${esc(j.t)}</b><small>${sp ? `${esc(home(sp)?.name || '')} · ` : ''}${esc(now(j))}</small>`, warn = j.st === 'stuck' || (j.st === 'check' && j.doubts?.length);
    return `<li data-id="${esc(at + j.id)}" class="cjob ${who} is-${j.st}${warn ? ' warn' : ''}"><span class="cmk">${who ? ic(who) : ic('clock')}</span>${j.work && works.has(j.work) ? `<button class="cnm" data-a="work" data-v="${esc(j.work)}" title="${t('Open its chat')}">${name}</button>` : `<span class="cnm" title="${esc(clip(j.brief || '', 600))}">${name}</span>`}<em title="${t('Tokens it used, without cached text')}">${j.tokens ? k(j.tokens) : ''}</em><span class="cbt">${b}</span>${long(j) ? line(j) : ''}</li>`;
  }
  function list(id, small, from) {
    at = id; const J = jobs(id).filter(j => !from || j.from === from), done = J.filter(j => !open(j)).reverse(), ok = done.filter(j => j.st === 'done').length;
    return GROUPS.map(([key, name, is]) => { const L = J.filter(is); return L.length ? `<h3 class="cgr">${esc(t(name))} <span>${L.length}</span></h3><ul class="cjobs">${L.map(j => row(j)).join('')}</ul>` : ''; }).join('')
      + (done.length ? `<details class="cdone" ${shown.has(id) ? 'open' : ''} data-id="${id}"><summary>${t('Done')} <span>${ok}${done.length - ok ? `, ${t('{n} dropped', { n: done.length - ok })}` : ''}</span>${ic('chev', 'chev')}</summary><ul class="cjobs">${done.slice(0, 40).map(j => row(j)).join('')}</ul>${small ? '' : `<button class="b" data-a="coDo" data-v="clear">${t('Clear this list')}</button>`}</details>` : '');
  }
  const shown = new Set();
  document.addEventListener('toggle', e => { const d = e.target; if (!d.classList?.contains('cdone')) return; d.open ? shown.add(d.dataset.id) : shown.delete(d.dataset.id); }, true);
  function says(s) {
    const J = jobs(s.id), n = f => J.filter(f).length, w = n(j => j.st === 'working'), y = asksOf(s.id).length, l = n(j => j.st === 'stuck' || j.st === 'check'), x = n(j => j.st === 'next'), busy = chat(s.id) && S.busy.includes(chat(s.id));
    return [y && (y === 1 ? t('1 question for you') : t('{n} questions for you', { n: y })), busy && t('thinking'), w && t('{n} at work', { n: w }), l && t('{n} to look at', { n: l }), x && t('{n} next', { n: x })].filter(Boolean).join(', ') || (J.length ? t('All done') : '');
  }
  function paused(s, from) { const p = from ? of(s.id)?.leads?.[from]?.paused : of(s.id)?.paused; if (!p) return ''; const n = jobs(s.id).filter(j => ['check', 'stuck'].includes(j.st) && !j.told && (chief(j, s.id) || '') === (from || chat(s.id) || '')).length; return `<p class="cps">${p === 'rounds' ? t('It went on four times by itself, so it now waits for you.') : p === 'off' ? (n === 1 ? t('A report waits for you.') : t('Reports wait for you.')) : t('It could not go on: {reason}', { reason: esc(tMsg(p)) })}<button class="b up" data-a="coDo" data-v="on ${esc(from || '')} ${esc(s.id)}">${t('Let it go on')}</button></p>`; }
  function panel(s) {
    if (!has(s)) return ''; const b = of(s.id), c = chat(s.id), st = says(s), J = jobs(s.id), asks = asksOf(s.id);
    const head = `<header>${ic('coord')}<h2>${t('Board')}</h2><span class="soft">${esc(st)}</span><div><button class="b ico" data-a="coRoute" aria-label="${t('Start from a route')}" title="${t('Start from a route: known steps, in order')}">${ic('route')}</button>${c ? `<button class="b up" data-a="work" data-v="${esc(c)}" title="${t('Open the chat that works on the goal')}">${ic('coord')}${t('Open the goal')}</button>` : `<button class="b up" data-a="coStart" data-v="${esc(s.id)}" title="${t('For something that takes days')}">${ic('coord')}${t('Set a goal')}</button>`}<button class="b ico" data-a="coSet" aria-label="${t('Board settings')}" title="${t('Board settings')}">${ic('tune')}</button></div></header>`;
    if (!J.length && !asks.length) return `<section class="coord" id="coord" aria-label="${t('Board')}">${head}${b?.goal ? `<p class="cgoal">${esc(b.goal)}</p>` : ''}<p class="soft clead">${c ? t('No jobs now. Say what comes next in the chat of the goal, or start a big task in any chat.') : t('Big tasks started in any chat appear here as jobs. For something that takes days, set a goal.')}</p>${chips()}</section>`;
    return `<section class="coord" id="coord" aria-label="${t('Board')}">${head}${b?.goal ? `<p class="cgoal">${esc(b.goal)}</p>` : ''}${paused(s)}${asks.length ? `<h3 class="cgr">${t('Waits for your answer')} <span>${asks.length}</span></h3>${asks.map(a => `<div class="cask"><button class="b" data-a="work" data-v="${esc(a.work)}">${esc(works.get(a.work)?.t || '')}</button>${askCard(a)}</div>`).join('')}` : ''}${list(s.id)}</section>`;
  }
  function startCoord(s) {
    if (!s) return;
    const c = chat(s.id); if (c) return act.work(c);
    dialog(`<h2>${t('Set a goal for {space}', { space: esc(s.name) })}</h2><p class="soft hintx">${t('It opens a chat that sees every chat in this space, splits the work into jobs, and checks what really changed. Come back to it whenever you like.')}</p><label class="lbl" for="cog">${t('What do you want to reach?')}</label><textarea class="fld" id="cog" rows="4" maxlength="8000" autofocus placeholder="${t('Describe the goal and what done looks like')}">${esc(of(s.id)?.goal || '')}</textarea><p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">${t('Start')}</button><button type="button" class="b" data-close>${t('Cancel')}</button></div>`,
      async () => { const text = $('cog').value.trim(); if (!text) throw new Error(t('Say what you want to reach.')); const ai = s.ai && usable(s.ai) ? s.ai : order().find(usable) || order()[0] || S.settings.order[0]; const id = await plait.send({ sp: s.id, ai, text, lead: true }); act.work(id); });
  }
  // The jobs a chat asked for, at the place where it asked. Only the frame belongs to the message, so a job that moves on redraws nothing else.
  const frame = m => `<div class="jobsin" data-sp="${esc(m.sp)}" data-ids="${esc(m.ids.join(' '))}"></div>`;
  function fill() {
    const L = [...document.querySelectorAll('#main .jobsin')], w = L.length && R.v === 'work' ? work() : null; L.forEach((el, i) => {
      const sp = el.dataset.sp, ids = el.dataset.ids.split(' '), J = ids.map(x => jobs(sp).find(j => j.id === x)).filter(Boolean), s = home(sp), early = J.length && J.every(j => ['next', 'working'].includes(j.st)) && J.some(j => j.from === w?.id), end = J.filter(j => j.st === 'done').length; at = sp;
      const h = !J.length || !s ? `<p class="soft jgone">${t('These jobs are no longer on the board.')}</p>` : `<header>${ic('coord')}<b>${J.length === 1 ? t('1 job') : t('{n} jobs', { n: J.length })}</b><span class="soft">${end === J.length ? t('all done') : end ? t('{n} done', { n: end }) : ''}</span>${early ? `<button class="b" data-a="coHere" data-v="${esc(sp)} ${esc(ids.join(' '))}" title="${t('Stop these jobs and have this chat do the work')}">${t('Do it here instead')}</button>` : ''}${lone(sp) ? '' : `<button class="b" data-a="space" data-v="${esc(sp)}" title="${t('See the whole board of this space')}">${esc(s.name)}</button>`}</header><ul class="cjobs">${J.map(j => row(j)).join('')}</ul>${i === L.length - 1 && w ? paused(s, w.id) : ''}`;
      if (el._h !== h) { el._h ? blend(el, h) : el.innerHTML = h; el._h = h; } // several parts, not one
    });
  }
  function news(b) {
    S.boards = [...(S.boards || []).filter(x => x.sp !== b.sp), b]; if (R.v === 'work') fill(); if (R.v === 'space' && R.id === b.sp) { const el = $('coord'), s = space(b.sp); if (el && s && !el.contains(document.activeElement)) { const h = panel(s); if (el._h !== h) { blend(el, h, true); el._h = h; } } else if (!el) draw(); }
  }
  /* routes: jobs in a known order */
  let built = null; const own = () => S.settings.paths || [], routes = () => [...(built || []), ...own()], icon = r => I[r.icon] ? r.icon : 'route';
  const load = async () => { if (!built) { built = []; try { built = await plait.routes(); } catch { built = null; } if (R.v === 'space') { const s = space(R.id); if (s) news(of(s.id) || { sp: s.id, jobs: [], chat: '' }); } } };
  function chips() { load(); const L = [...own().slice().reverse(), ...(built || [])], few = L.length > 4 ? L.slice(0, 3) : L; return L.length ? `<div class="croutes n${Math.min(4, L.length)}"><span class="soft">${t('Or start from a route')}</span><div>${few.map(r => `<button class="b up" data-a="coRoute" data-v="${esc(r.id)}">${ic(icon(r))}<span>${esc(tMsg(r.name))}</span></button>`).join('')}${L.length > 4 ? `<button class="b up" data-a="coRoute">${ic('more')}<span>${t('More routes')}</span></button>` : ''}</div></div>` : ''; } // never more than one full row: your own come first, the rest are behind the last one
  const way = r => r.steps.map(s => s.review ? t('{step}, reviewed', { step: esc(tMsg(s.t)) }) : esc(tMsg(s.t))).join(' → ');
  async function route(s, id) {
    await load(); let on = routes().find(r => r.id === id) || routes()[0]; if (!on) return; const many = jobs(s.id).filter(j => j.st !== 'dropped').length > 1;
    const list = () => routes().map(r => `<div class="rtx"><button type="button" class="rt" data-r="${esc(r.id)}" aria-pressed="${r === on}">${ic(icon(r))}<b>${esc(tMsg(r.name))}</b><small>${way(r)}</small></button>${r.own ? `<button type="button" class="b ico" data-x="${esc(r.id)}" aria-label="${t('Delete the route {name}', { name: esc(tMsg(r.name)) })}" title="${t('Delete this route')}">${ic('bin')}</button>` : ''}</div>`).join('');
    dialog(`<h2>${t('Start from a route')}</h2><p class="soft hintx">${t('Known steps in a fixed order. Each one becomes a job in a chat of its own, and gets the results of the ones before it.')}</p><div class="rts" id="rts">${list()}</div><label class="lbl" for="rta">${t('What is it about?')}</label><textarea class="fld" id="rta" rows="4" maxlength="8000" autofocus placeholder="${esc(tMsg(on.ask) || t('What it is about this time'))}"></textarea><p class="soft hintx">${t('The jobs use your plans. You can turn a review on or off for each one on the board.')}</p><p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">${t('Start')}</button>${many ? `<button type="button" class="b up" data-keep>${t('Keep the jobs on this board as a route')}</button>` : ''}<button type="button" class="b" data-close>${t('Cancel')}</button></div>`,
      async () => { const about = $('rta').value.trim(); if (!about) throw new Error(t('Say what it is about.')); await plait.board(s.id, 'route', '', { id: on.id, about }); toast(on.steps.length === 1 ? t('1 job is on the board.') : t('{n} jobs are on the board.', { n: on.steps.length })); },
      async (b, d) => {
        if (b.dataset.r) { on = routes().find(r => r.id === b.dataset.r); $('rts').innerHTML = list(); $('rta').placeholder = tMsg(on.ask) || t('What it is about this time'); $('rta').focus(); }
        else if (b.dataset.x) { const was = own(); S.settings.paths = was.filter(r => r.id !== b.dataset.x); saveSettings(); if (on.id === b.dataset.x) on = routes()[0]; $('rts').innerHTML = list(); $('rts').querySelector('[aria-pressed=true]')?.focus(); }
        else if (b.hasAttribute('data-keep')) { d.close(); dialog(`<h2>${t('Keep as a route')}</h2><p class="soft hintx">${t('The jobs on this board, with their instructions and order. Next time you only say what it is about.')}</p><label class="lbl" for="rtn">${t('Name')}</label><input class="fld" id="rtn" maxlength="60" autofocus placeholder="${t('Lab report')}"><p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">${t('Keep')}</button><button type="button" class="b" data-close>${t('Cancel')}</button></div>`, async () => { const n = $('rtn').value.trim(); if (!n) throw new Error(t('Give it a name.')); await plait.board(s.id, 'keep', '', n); toast(t('“{name}” is now one of your routes.', { name: n })); }); }
      });
  }
  // Jobs in any space that are your turn. One that is ready waits for the chat that leads it first, unless it was reviewed for you or there is none.
  const waiting = () => (S.boards || []).flatMap(b => { const s = home(b.sp); return has(s) ? b.jobs.filter(j => j.st === 'stuck' || (j.st === 'check' && (j.doubts?.length || j.review || !chief(j, b.sp)))).filter(j => j.st === 'stuck' || !(chief(j, b.sp) && S.busy.includes(chief(j, b.sp)) && !j.review)).map(j => ({ j, sp: b.sp })) : []; });
  function redo(id, j) { dialog(`<h2>${t('Write to “{title}”', { title: esc(j.t) })}</h2><p class="soft hintx">${esc(now(j))}</p><label class="lbl" for="cor">${t('What should it do now?')}</label><textarea class="fld" id="cor" rows="4" autofocus placeholder="${t('For example: The date is still wrong on phones. Fix that too.')}"></textarea><p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">${t('Send')}</button><button type="button" class="b" data-close>${t('Cancel')}</button></div>`, async () => { const text = $('cor').value.trim(); if (!text) throw new Error(t('Write what should be different.')); await plait.board(id, 'redo', j.id, text); }); }
  function set(s) {
    const c = conf(s), three = (key, L) => `<div class="seg3" role="group">${L.map(([v, t]) => `<button type="button" class="b" data-k="${key}" data-n="${v}" aria-pressed="${String(c[key]) === String(v)}">${t}</button>`).join('')}</div>`;
    dialog(`<h2>${t('Board of {space}', { space: esc(s.name) })}</h2><div class="lbl">${t('Jobs at the same time')}</div>${three('most', [1, 2, 3, 4, 6].map(n => [n, n]))}<p class="soft hintx">${t('More is faster, and uses your plans faster.')}</p><div class="lbl">${t('Keep of each plan for yourself')}</div>${three('spare', [[0, t('Nothing')], [10, t('10%')], [25, t('25%')], [50, t('50%')]])}<p class="soft hintx">${t('Below that, Plait starts no new job with that AI.')}</p><div class="lbl">${t('Second look by another AI')}</div>${three('look', [['ask', t('When I ask')], ['ai', t('When it matters')], ['all', t('Every job')]])}<p class="soft hintx">${t('Another AI than the writer reads the work and sends findings back once. It finds mistakes, but takes longer and uses more of your plans.')}</p><div class="lbl">${t('When jobs have ended')}</div>${three('self', [[true, t('It goes on by itself')], [false, t('It waits for you')]])}<p class="soft hintx">${t('By itself it checks the reports and starts what comes next, at most four times until you write again.')}</p><div class="acts"><button class="b go acc">${t('Done')}</button>${chat(s.id) ? `<button type="button" class="b up" data-new>${t('Start a new chat for the goal')}</button>` : ''}<button type="button" class="b" data-off>${t('Turn it off here')}</button></div><p id="pe" hidden></p>`, async () => {}, (b, d) => {
      const put = x => { const t = space(s.id); t.coord = { ...conf(t), ...x }; saveSettings(); };
      if (b.dataset.k) { const v = b.dataset.n; put({ [b.dataset.k]: v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v }); for (const y of b.parentElement.children) y.setAttribute('aria-pressed', y === b); }
      else if (b.hasAttribute('data-new')) { d.close(); plait.board(s.id, 'fresh').then(() => { toast(t('Press “Set a goal” to start the new chat. The board stays.')); draw(); }).catch(oops); }
      else if (b.hasAttribute('data-off')) { d.close(); put({ on: false }); draw(); toast(t('The board is turned off here.'), () => { put({ on: true }); draw(); }); }
    });
  }
  return {
    has, asked, key, chief, frame, fill, paused, chat, mine, panel, news, list, row, line: j => long(j) ? line(j) : '', jobs, says, waiting,
    lead: w => !!w && chat(w.sp) === w.id && has(space(w.sp)), fromChat(w) { const j = w?.job && jobs(w.job.sp).find(j => j.id === w.job.id); return !!j?.from && chief(j, w.job.sp) === j.from; }, jobOf: w => w?.job && jobs(w.job.sp).find(j => j.id === w.job.id),
    act: {
      coStart(v) { startCoord(space(v || R.id)); },
      coRoute(v) { route(space(R.v === 'work' ? work().sp : R.id), v); },
      coSet() { set(space(R.v === 'work' ? work().sp : R.id)); }, coOn() { const s = space(R.id); s.coord = { ...conf(s), on: true }; saveSettings(); draw(); },
      async coHere(v) { const [sp, ...ids] = v.split(' '); try { await plait.board(sp, 'here', R.id, ids); } catch (e) { oops(e); } },
      async coDo(v) {
        const [what, jid, sp] = v.split(' '), id = sp || (R.v === 'work' ? key(work()) : R.id), j = jid && jobs(id).find(j => j.id === jid);
        try {
          if (what === 'redo') return redo(id, j);
          if (what === 'drop' && j.st === 'stuck' && !await sure(t('Drop this job?'), t('Its chat and its files stay. Jobs that need its result will not start.'), t('Drop it'))) return;
          document.activeElement?.blur(); await plait.board(id, what, jid); if (what === 'review' && ['next', 'working'].includes(j.st)) toast(j.review ? t('It is not reviewed.') : t('Another AI reviews it before you get it.')); if (['accept', 'drop'].includes(what)) toast(what === 'accept' ? t('Accepted.') : t('Dropped.'), () => plait.board(id, 'open', jid).catch(oops));
        } catch (e) { oops(e); }
      },
    },
  };
})();
