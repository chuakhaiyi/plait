/* global blend, S, R, $, I, ic, AI, esc, clip, k, sec, pop, op, shut, sure, toast, oops, plait, act, all, works, work, space, last, dialog, saveSettings, draw, askCard, clock, pick, paint, keep1 */
// The coordinator of a space: the switch above the message box, and the board with its jobs. What is on the board comes from src/board.js.
Object.assign(I, { coord: 'M12 5.500v4M12 9.500C12 13 6.500 11.500 6.500 15M12 9.500c0 3.500 5.500 2 5.500 5.500M12 9.500V15M14 4.500a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8.300 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0M13.800 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0M19.300 17a1.800 1.800 0 1 1-3.600 0 1.800 1.800 0 0 1 3.600 0', play: 'M8.500 6.500v11l9-5.500z' });
const coord = (() => {
  const to = (() => { try { return JSON.parse(localStorage.coordTo || '{}'); } catch { return {}; } })(), DEF = { on: true, most: 2, self: true, spare: 10 };
  const conf = s => ({ ...DEF, ...(s?.coord || {}) }), of = id => S.boards?.find(b => b.sp === id), has = s => !!s && conf(s).on !== false;
  const chat = id => { const c = of(id)?.chat; return c && works.has(c) ? c : ''; }, on = s => has(s) && !!to[s.id], jobs = id => of(id)?.jobs || [], open = j => !['done', 'dropped'].includes(j.st);
  // Chats the board shows already. The list below it holds the others.
  const mine = w => { const s = space(w.sp); return has(s) && (w.id === chat(s.id) || jobs(s.id).some(j => j.work === w.id)); };
  const asksOf = id => S.asks.filter(a => works.get(a.work)?.sp === id);
  const GROUPS = [['at', 'At work', j => j.st === 'working'], ['you', 'Needs a look', j => j.st === 'stuck' || (j.st === 'check' && j.doubts?.length)], ['check', 'Ready', j => j.st === 'check' && !j.doubts?.length], ['next', 'Next', j => j.st === 'next']];
  const bt = (what, j, icon, name) => `<button class="b ico" data-a="coDo" data-v="${what} ${esc(j.id)}" aria-label="${name}: ${esc(j.t)}" title="${name}">${ic(icon)}</button>`;
  const saw = j => { const n = j.proof?.files.length || 0; return [n ? `${n} file${n > 1 ? 's' : ''} changed` : 'No files changed', ({ passed: 'check passed', failed: 'check failed', none: 'check not run' })[j.proof?.check]].filter(Boolean).join(', '); };
  function now(j) {
    if (j.st === 'working') return S.asks.some(a => a.work === j.work) ? 'Waits for your answer' : `At work since ${clock(j.start)}`;
    if (j.st === 'next') return j.hold || 'Starts soon'; if (j.st === 'stuck') return [j.why, ...(j.doubts || []).map(d => d + '.')].filter(Boolean).join(' ');
    if (j.st === 'check') return j.doubts?.length ? j.doubts.join('. ') + '.' : saw(j); return j.st === 'dropped' ? `Dropped${j.note ? `: ${j.note}` : ''}` : j.note || saw(j);
  }
  function row(j) {
    const who = I[j.who || j.ai] ? j.who || j.ai : '', b = { working: bt('stop', j, 'hold', 'Stop'), next: bt('now', j, 'play', 'Start now') + bt('drop', j, 'shut', 'Drop'), check: bt('accept', j, 'ok', 'Accept') + bt('redo', j, 'pen', 'Send back'), stuck: (j.work ? bt('redo', j, 'pen', 'Write to it') : bt('now', j, 'play', 'Start now')) + bt('accept', j, 'ok', 'Accept as it is') + bt('drop', j, 'shut', 'Drop') }[j.st] || bt('open', j, 'sync', 'Open again');
    const name = `<b>${esc(j.t)}</b><small>${esc(now(j))}</small>`, warn = j.st === 'stuck' || (j.st === 'check' && j.doubts?.length);
    return `<li class="cjob ${who} is-${j.st}${warn ? ' warn' : ''}"><span class="cmk">${who ? ic(who) : ic('clock')}</span>${j.work && works.has(j.work) ? `<button class="cnm" data-a="work" data-v="${esc(j.work)}" title="Open its chat">${name}</button>` : `<span class="cnm" title="${esc(clip(j.brief, 600))}">${name}</span>`}<em title="Tokens it used, without cached text">${j.tokens ? k(j.tokens) : ''}</em><span class="cbt">${b}</span></li>`;
  }
  function list(id, small) {
    const J = jobs(id), done = J.filter(j => !open(j)).reverse(), ok = done.filter(j => j.st === 'done').length;
    return GROUPS.map(([key, name, is]) => { const L = J.filter(is); return L.length ? `<h3 class="cgr">${name} <span>${L.length}</span></h3><ul class="cjobs">${L.map(row).join('')}</ul>` : ''; }).join('')
      + (done.length ? `<details class="cdone" ${shown.has(id) ? 'open' : ''} data-id="${id}"><summary>Done <span>${ok}${done.length - ok ? `, ${done.length - ok} dropped` : ''}</span>${ic('chev', 'chev')}</summary><ul class="cjobs">${done.slice(0, 40).map(row).join('')}</ul>${small ? '' : `<button class="b" data-a="coDo" data-v="clear">Clear this list</button>`}</details>` : '');
  }
  const shown = new Set();
  document.addEventListener('toggle', e => { const d = e.target; if (!d.classList?.contains('cdone')) return; d.open ? shown.add(d.dataset.id) : shown.delete(d.dataset.id); }, true);
  function says(s) {
    const J = jobs(s.id), n = f => J.filter(f).length, w = n(j => j.st === 'working'), y = asksOf(s.id).length, l = n(j => j.st === 'stuck' || j.st === 'check'), x = n(j => j.st === 'next'), busy = chat(s.id) && S.busy.includes(chat(s.id));
    return [y && `${y} question${y > 1 ? 's' : ''} for you`, busy && 'thinking', w && `${w} at work`, l && `${l} to look at`, x && `${x} next`].filter(Boolean).join(', ') || (J.length ? 'All done' : '');
  }
  function paused(s) { const p = of(s.id)?.paused; if (!p) return ''; const n = jobs(s.id).filter(j => ['check', 'stuck'].includes(j.st) && !j.told).length; return `<p class="cps">${p === 'rounds' ? 'It went on four times by itself, so it now waits for you.' : p === 'off' ? `${n === 1 ? 'A report waits' : 'Reports wait'} for you.` : `It could not go on: ${esc(p)}`}<button class="b up" data-a="coDo" data-v="on">Let it go on</button></p>`; }
  function panel(s) {
    if (!has(s)) return ''; const b = of(s.id), c = chat(s.id), st = says(s), J = jobs(s.id), asks = asksOf(s.id);
    const head = `<header>${ic('coord')}<h2>Coordinator</h2><span class="soft">${esc(st)}</span><div>${c ? `<button class="b up" data-a="work" data-v="${esc(c)}">Open its chat</button>` : ''}<button class="b ico" data-a="coSet" aria-label="Coordinator settings" title="Coordinator settings">${ic('tune')}</button></div></header>`;
    if (!J.length && !asks.length) return `<section class="coord" id="coord" aria-label="Coordinator">${head}<p class="soft clead">${c ? 'No jobs now. Tell it what is next.' : 'Give it a goal. It splits the work into jobs, Plait picks an AI for each and checks what really changed, and you hear when something needs you.'}</p></section>`;
    return `<section class="coord" id="coord" aria-label="Coordinator">${head}${b?.goal ? `<p class="cgoal">${esc(b.goal)}</p>` : ''}${paused(s)}${asks.length ? `<h3 class="cgr">Waits for your answer <span>${asks.length}</span></h3>${asks.map(a => `<div class="cask"><button class="b" data-a="work" data-v="${esc(a.work)}">${esc(works.get(a.work)?.t || '')}</button>${askCard(a)}</div>`).join('')}` : ''}${list(s.id)}</section>`;
  }
  const choice = s => has(s) ? `<div class="seg3 cto" role="group" aria-label="Who gets your message"><button type="button" class="b" data-a="coTo" data-v="" aria-pressed="${!on(s)}">New chat</button><button type="button" class="b" data-a="coTo" data-v="1" aria-pressed="${on(s)}">${ic('coord')}Coordinator</button></div>` : '';
  function news(b) {
    S.boards = [...(S.boards || []).filter(x => x.sp !== b.sp), b]; if (R.v === 'space' && R.id === b.sp) { const el = $('coord'), s = space(b.sp); if (el && s && !el.contains(document.activeElement)) { const h = panel(s); if (el._h !== h) { blend(el, h, true); el._h = h; } } else if (!el) draw(); }
  }
  function redo(id, j) { dialog(`<h2>Write to “${esc(j.t)}”</h2><p class="soft hintx">${esc(now(j))}</p><label class="lbl" for="cor">What should it do now?</label><textarea class="fld" id="cor" rows="4" autofocus placeholder="For example: The date is still wrong on phones. Fix that too."></textarea><p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">Send</button><button type="button" class="b" data-close>Cancel</button></div>`, async () => { const t = $('cor').value.trim(); if (!t) throw new Error('Write what should be different.'); await plait.board(id, 'redo', j.id, t); }); }
  function set(s) {
    const c = conf(s), three = (key, L) => `<div class="seg3" role="group">${L.map(([v, t]) => `<button type="button" class="b" data-k="${key}" data-n="${v}" aria-pressed="${String(c[key]) === String(v)}">${t}</button>`).join('')}</div>`;
    dialog(`<h2>Coordinator of ${esc(s.name)}</h2><div class="lbl">Jobs at the same time</div>${three('most', [1, 2, 3, 4, 6].map(n => [n, n]))}<p class="soft hintx">More is faster, and uses your plans faster.</p><div class="lbl">Keep of each plan for yourself</div>${three('spare', [[0, 'Nothing'], [10, '10%'], [25, '25%'], [50, '50%']])}<p class="soft hintx">Below that, Plait starts no new job with that AI.</p><div class="lbl">When jobs have ended</div>${three('self', [[true, 'It goes on by itself'], [false, 'It waits for you']])}<p class="soft hintx">By itself it checks the reports and starts what comes next, at most four times until you write again.</p><div class="acts"><button class="b go acc">Done</button>${chat(s.id) ? '<button type="button" class="b up" data-new>Start a new chat for it</button>' : ''}<button type="button" class="b" data-off>Turn it off here</button></div><p id="pe" hidden></p>`, async () => {}, (b, d) => {
      const put = x => { const t = space(s.id); t.coord = { ...conf(t), ...x }; saveSettings(); };
      if (b.dataset.k) { const v = b.dataset.n; put({ [b.dataset.k]: v === 'true' ? true : v === 'false' ? false : +v }); for (const y of b.parentElement.children) y.setAttribute('aria-pressed', y === b); }
      else if (b.hasAttribute('data-new')) { d.close(); plait.board(s.id, 'fresh').then(() => { toast('Your next message starts a new chat. The board stays.'); draw(); }).catch(oops); }
      else if (b.hasAttribute('data-off')) { d.close(); put({ on: false }); draw(); toast('Coordinator turned off here.', () => { put({ on: true }); draw(); }); }
    });
  }
  return {
    has, on, chat, mine, panel, choice, news, list, jobs, says,
    lead: w => !!w && chat(w.sp) === w.id && has(space(w.sp)), jobOf: w => w?.job && jobs(w.job.sp).find(j => j.id === w.job.id),
    act: {
      coTo(v) { const s = space(R.id); to[s.id] = !!v; try { localStorage.coordTo = JSON.stringify(to); } catch { /* only a preference */ } draw(); $('ask')?.focus(); },
      coSet() { set(space(R.v === 'work' ? work().sp : R.id)); }, coOn() { const s = space(R.id); s.coord = { ...conf(s), on: true }; saveSettings(); draw(); },
      async coDo(v) {
        const [what, jid] = v.split(' '), id = R.v === 'work' ? work().sp : R.id, j = jid && jobs(id).find(j => j.id === jid);
        try {
          if (what === 'redo') return redo(id, j);
          if (what === 'drop' && j.st === 'stuck' && !await sure('Drop this job?', 'Its chat and its files stay. Jobs that need its result will not start.', 'Drop it')) return;
          document.activeElement?.blur(); await plait.board(id, what, jid); if (['accept', 'drop'].includes(what)) toast(what === 'accept' ? 'Accepted.' : 'Dropped.', () => plait.board(id, 'open', jid).catch(oops));
        } catch (e) { oops(e); }
      },
    },
  };
})();
