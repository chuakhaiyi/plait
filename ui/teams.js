/* global S, ic, AI, esc, md, t, tMsg, work, clip, usageLine, locale */
// AIs that answer the same thing beside each other: a debate, a comparison, a review. Each is a strand. They run side by side while the AIs cannot see each other,
// cross when they answer each other, and are tied together at the AI that judges. Any two can be read side by side.
// The frame is made once and then only what changed is filled in, so that the strands grow and nothing jumps.
const teams = (() => {
  const H = 46, W = 156, picked = new Map(); // which seats you opened, for each card
  const is = m => m.r === 'aside' && !m.th && !m.look && (!!m.debate || (m.by === 'you' && !m.btw && (!m.part || m.part === 'Review')));
  // The messages from i on that belong to one card, or none. One AI alone stays as it was.
  function run(M, i) { if (!is(M[i])) return []; const k = m => m.debate ? 'debate' : m.part || 'compare', L = []; for (let j = i; j < M.length && is(M[j]) && k(M[j]) === k(M[i]); j++) L.push(j); return L.length > 1 || M[i].debate ? L : []; }
  const frame = (si, i, n) => `<section class="tm" data-si="${si}" data-i="${i}" data-n="${n}"></section>`;
  // What a card shows, from the messages alone.
  function read(M, i, n, lead, busy) {
    const L = M.slice(i, i + n).map((m, j) => ({ m, i: i + j })), kind = L[0].m.debate ? 'debate' : L[0].m.part ? 'review' : 'compare', rest = M.slice(i + n), after = rest.filter(m => m.r === 'ai'), judge = after.some(m => m.t && !m.live) && (!busy || rest.some(m => m.r === 'you' && !m.btw)) ? 'done' : after.length || (L.every(x => !x.m.live) && (kind !== 'debate' || L.some(x => x.m.debate.step === 2))) ? 'live' : 'wait';
    let S;
    if (kind === 'debate') { const by = new Map(); for (const x of L) if (x.m.debate.step) { const k = x.m.debate.seat ?? x.m.debate.side; by.set(k, [...(by.get(k) || []), x]); } S = [...by].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, X]) => ({ k: String(k), a: X.findLast(x => x.m.debate.step === 1), b: X.findLast(x => x.m.debate.step === 2) })); }
    else S = L.map(x => ({ k: String(x.i), a: x }));
    const count = {}, all = {}; for (const s of S) { s.ai = (s.b || s.a).m.ai; all[s.ai] = (all[s.ai] || 0) + 1; }
    for (const s of S) { count[s.ai] = (count[s.ai] || 0) + 1; const m = (s.b || s.a).m; s.name = (AI[s.ai] || t('Another AI')) + (all[s.ai] > 1 ? ` ${count[s.ai]}` : ''); s.says = m.debate?.says || ''; s.live = !!m.live; s.bad = !m.live && !!m.error && !m.t; s.step = kind === 'debate' && s.b ? 2 : 1; }
    return { kind, S, judge, lead, q: L.find(x => x.m.debate?.q)?.m.debate.q || '' };
  }
  // While the AI still works, what it says in between is no verdict yet.
  const see = e => { const w = work(), si = +e.dataset.si, seg = w.segs[si]; return read(seg.m, +e.dataset.i, +e.dataset.n, seg.ai, si === w.segs.length - 1 && S.busy.includes(w.id)); };
  // How far a strand has come on its two halves. Up to the first tie it is half way: the crossing belongs to the reply.
  const far = (x, s) => x.judge === 'done' && !s.bad ? [1, 1] : x.kind !== 'debate' ? s.live ? [.55, 0] : [1, .45] : s.step === 1 ? s.live ? [.3, 0] : [.45, 0] : s.live ? [1, .25] : [1, .62];
  const first = s => String(s || '').split('\n').map(l => l.replace(/^[#>*\-\s]*(?:\d+[.)]\s+)?|[*_`]+/g, '').trim()).find(l => l && !/^\W*(?:ISSUES \d+|CLEAR)\W*$/.test(l)) || '';
  const line = (x, s) => s.bad ? tMsg((s.b || s.a).m.error) : s.says || (s.live ? t('Answering') : clip(first(s.a.m.t), 120));
  // Two halves for each strand. The second crossing is laid the other way round, so that they go over and under like a plait.
  function weave(x) {
    const n = x.S.length, h = n * H, y = i => i * H + H / 2, mid = h / 2, cross = x.kind === 'debate', to = i => { const odd = n % 2 && i >= n - 3; return !cross ? y(i) : odd ? y(n - 3 + (i - n + 4) % 3) : y(i ^ 1); }; // neighbours cross in twos, and the last three as a plait of three
    const one = (i, d, half) => `<g class="${x.S[i].ai}" data-k="${esc(x.S[i].k)}" data-h="${half}"><path class="gap" d="${d}"/><path class="rest" d="${d}"/><path class="on" pathLength="1" d="${d}"/><path class="run" d="${d}"/></g>`;
    const a = i => cross ? `M2 ${y(i)}H20C42 ${y(i)} 40 ${to(i)} 62 ${to(i)}` : `M2 ${y(i)}H44`, b = i => cross ? `M62 ${to(i)}C84 ${to(i)} 82 ${y(i)} 104 ${y(i)}C128 ${y(i)} 126 ${mid} ${W} ${mid}` : `M44 ${y(i)}C104 ${y(i)} 96 ${mid} ${W} ${mid}`, I0 = x.S.map((_, i) => i);
    return `<svg class="tmw" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" aria-hidden="true">${I0.map(i => one(i, a(i), 0)).join('')}${I0.toReversed().map(i => one(i, b(i), 1)).join('')}</svg>`;
  }
  const HEAD = { debate: () => t('Debate'), compare: () => t('Comparison'), review: () => t('Review') };
  const sub = x => x.kind === 'debate' ? x.q : x.kind === 'review' ? t('{n} AIs look for mistakes on their own', { n: x.S.length }) : t('{n} AIs answer without seeing each other', { n: x.S.length });
  const key = e => `${work()?.id}|${e.dataset.si}|${e.dataset.i}`;
  // Two are open while they work. When the verdict is there the card folds, unless you chose for yourself.
  const open = (e, x) => (picked.get(key(e)) || (x.judge === 'done' ? [] : x.S.slice(0, 2).map(s => s.k))).filter(k => x.S.some(s => s.k === k));
  function panel(x, s, si) {
    const say = p => !p ? '' : `${p.m.t || p.m.live ? `<div class="msg md ${p.m.live ? 'wait' : ''}" id="m-${si}-${p.i}">${p.m.t ? md(p.m.t, { live: p.m.live, shown: p.m.shown }) : `<p class="soft">${esc(t('Answering'))}</p>`}</div>` : ''}${p.m.error ? `<p class="soft">${esc(tMsg(p.m.error))}</p>` : ''}${p.m.live || !p.m.t ? '' : `<p class="tok">${usageLine(p.m)}<button class="b ico" data-a="copyMsg" data-v="m-${si}-${p.i}" aria-label="${esc(t('Copy'))}" title="${esc(t('Copy'))}">${ic('copy')}</button></p>`}`;
    return `<header><span class="ai ${s.ai}">${ic(s.ai)}${esc(s.name)}</span>${s.says ? `<p>${esc(t('Argues for: {side}', { side: s.says }))}</p>` : ''}</header><div>${say(s.a)}</div><div>${s.b ? `<h4>${esc(x.S.length > 2 ? t('Answers the others') : t('Answers the other side'))}</h4>${say(s.b)}` : ''}</div>`;
  }
  function fill(e) {
    const w = work(), si = +e.dataset.si, seg = w?.segs[si]; if (!seg) return; const x = see(e), put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    if (!e.firstChild) e.innerHTML = `<p class="tmh"><b></b> <span class="soft"></span></p><div class="tml"></div><div class="tmp"></div>`;
    const [h, lanes, body] = e.children; e.hidden = !x.S.length; put(h.children[0], HEAD[x.kind]()); put(h.children[1], sub(x));
    const shape = `${locale()}|${x.lead}|${x.S.map(s => s.k + s.name).join()}`;
    if (lanes._k !== shape) { lanes._k = shape; lanes.innerHTML = `${x.S.map(s => `<button class="tmb ${s.ai}" data-a="seat" data-v="${esc(s.k)}"><span class="thn">${ic(s.ai)}</span><span class="tht"><b>${esc(s.name)}</b><small></small></span></button>`).join('')}${weave(x)}<span class="tmj ${x.lead}"><span class="thn">${ic(x.lead)}</span></span>`; lanes.offsetWidth; }
    const on = open(e, x), last = lanes.lastElementChild; last.className = `tmj ${x.lead} is-${x.judge}`; last.title = x.judge === 'done' ? t('{ai} judged this', { ai: AI[x.lead] }) : t('{ai} judges when they are done', { ai: AI[x.lead] });
    for (const s of x.S) {
      const b = [...lanes.children].find(c => c.dataset.v === s.k), st = s.live ? 'live' : s.bad ? 'bad' : 'done', says = line(x, s); b.className = `tmb ${s.ai} is-${st}${on.includes(s.k) ? ' here' : ''}`; b.setAttribute('aria-pressed', on.includes(s.k)); put(b.querySelector('small'), says); b.title = says;
      far(x, s).forEach((f, half) => { const g = lanes.querySelector(`g[data-k="${s.k}"][data-h="${half}"]`); g.setAttribute('class', `${s.ai} is-${st}${s.live && (x.kind !== 'debate' ? !half : half === s.step - 1) ? ' flow' : ''}`); g.style.setProperty('--p', f); });
    }
    const pair = on.map(k => x.S.find(s => s.k === k)).sort((a, b) => x.S.indexOf(a) - x.S.indexOf(b)); body.className = `tmp n${pair.length}`;
    const want = pair.map(s => [s, `${locale()}|${s.k}|${[s.a, s.b].map(p => p ? `${p.i}${p.m.live ? 'l' : `d${p.m.t.length}${p.m.error || ''}`}` : '').join()}|${x.S.length > 2}`]);
    want.forEach(([s, k], i) => { let c = [...body.children].find(c => c._s === s.k); if (!c) { c = document.createElement('section'); c._s = s.k; } if (c._k !== k) { c._k = k; c.className = s.ai; c.innerHTML = panel(x, s, si); } if (body.children[i] !== c) body.insertBefore(c, body.children[i] || null); });
    while (body.children.length > want.length) body.lastChild.remove();
  }
  const paint = () => { for (const e of document.querySelectorAll('.tm')) fill(e); };
  // A third takes the place of the one you opened first.
  const acts = { seat(k, b) { const e = b.closest('.tm'), on = open(e, see(e)); picked.set(key(e), on.includes(k) ? on.filter(y => y !== k) : [...on, k].slice(-2)); fill(e); } };
  // Opens the text that a search found inside a card.
  function reveal(si, i) { for (const e of document.querySelectorAll(`.tm[data-si="${si}"]`)) { const from = +e.dataset.i; if (i < from || i >= from + +e.dataset.n) continue; const x = see(e), s = x.S.find(s => s.a?.i === i || s.b?.i === i), on = open(e, x); if (s && !on.includes(s.k)) { picked.set(key(e), [...on, s.k].slice(-2)); fill(e); } } }
  return { run, frame, read, weave, paint, reveal, act: acts };
})();
if (typeof module !== 'undefined') module.exports = teams;
