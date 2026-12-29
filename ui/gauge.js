/* global S, R, $, AI, act, esc, k, nm, clock, work, strand, saveSettings, pop, shut, toast, oops, plait, reduced */
/* exported gauge */
// How much an AI holds in mind. In the message box it is a cord laid in folds that fills up; opened, the same cord lies straight, with a knot where Plait compacts.
const gauge = (() => {
  const HANK = 'M4 19C8 19.600 12 18.200 16.200 18.200a3.100 3.100 0 0 0 0-6.200H7.800a3.100 3.100 0 0 1 0-6.200C12 5.800 16 6.600 20 5.200';
  const html = `<button type="button" class="b ico" id="ctxB" data-a="ctx" aria-haspopup="dialog"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${HANK}"/><path class="on" pathLength="100" d="${HANK}"/><path class="tie" pathLength="100" d="${HANK}"/></svg><span></span></button>`;
  const TURNS = 'M6 26C4.500 20 5.500 13 8.500 8M11 28.500C9 21 10 12.500 13.500 5.500M16 26C14.500 20 15.500 13 18.500 8';
  const names = () => ({ messages: t('Your conversation'), tools: t('Tools it can use'), instructions: t('Instructions'), memory: t('Memory'), skills: t('Skills'), agents: t('Helper AIs'), other: t('Everything else') });
  // seen: what the engine said, for each chat and AI. usual: where Auto lies, learned while Auto is on.
  // tying: chats being compacted now; true once the panel shows it and waits.
  const seen = new Map, usual = new Map, tying = new Map; let now = '', held = false, due = 0;
  const who = () => AI[now] || t('This AI'), tk = n => k(Math.round(n)).replace('.0M', 'M'), cid = () => R.v === 'work' ? R.id : '', key = () => `${cid()}|${now}`, isOpen = () => pop.anchor?.id === 'ctxB' && $('pop').classList.contains('open');
  const share = (n, of) => of > 0 ? Math.max(0, Math.min(100, n / of * 100)) : 0, per = (n, of) => { const p = share(n, of); return p > 0 && p < 1 ? t('under 1%') : `${Math.round(p)}%`; }, perShort = (n, of) => { const p = share(n, of); return p > 0 && p < 1 ? t('<1%') : `${Math.round(p)}%`; };
  const wide = d => d.size > 0 ? share(d.used, d.size) : 60; // with no known window the cord has an open end
  const at = (id, ai) => { const n = `${id}|${ai}`; if (!seen.has(n)) { if (seen.size > 200) seen.clear(); seen.set(n, { key: null, run: 0, d: null }); } return seen.get(n); };

  /* ---------- asking the engine, once for each state ---------- */
  const eff = a => S.settings.compact === 'off' ? 'off' : S.settings.compactOf?.[a] ?? S.settings.compact;
  function load(w, ai) {
    const e = at(w.id, ai), state = `${w.segs.length}.${w.segs.reduce((n, s) => n + s.m.length, 0)}.${eff(ai)}`; if ((!w.full && !w.none) || e.key === state) return e;
    e.key = state; const run = ++e.run;
    plait.context(w.id, ai).then(d => {
      if (run !== e.run) return; e.d = d?.used > 0 || d?.guess ? d : null; if (e.d && d.mode === 'auto' && d.fold > 0) usual.set(`${ai}|${d.size}`, d.fold);
      if (cid() === w.id && now === ai) paint(ai);
    }, () => { /* what was known stays, and the next message asks again */ });
    return e;
  }
  const NONE = { id: '', segs: [], none: true }, tip = (b, say) => { b.setAttribute('aria-label', say); if (b.dataset.tip === undefined) b.title = say; else b.dataset.tip = say; }; // settings.js turns a title into our own hint
  function news(id) { for (const [n, e] of seen) if (n.startsWith(`${id}|`) || n[0] === '|') e.key = ''; if (R.v === 'work' && R.id === id && now) paint(now); }

  /* ---------- the mark in the message box ---------- */
  // What comes first: Plait's knot, the program's own point, or the end of the window.
  function near(d) { if (d.guess) return ''; const [what, n] = [['fold', d.fold], ['own', d.own], ['size', d.size]].filter(x => x[1] > 0).sort((a, b) => a[1] - b[1])[0] || []; return n && d.used >= n * .85 ? what : ''; }
  function paint(ai) {
    now = ai; const b = $('ctxB'); if (!b) return; const w = R.v === 'work' ? work() : NONE, d = w && ai ? load(w, ai).d : null;
    if (isOpen() && (!d || $('pop').firstElementChild?.dataset.of !== key())) shut();
    if (!d) { if (b._s !== '') { b._s = ''; b.style.setProperty('--u', 0); b.className = 'b ico empty'; b.lastChild.textContent = ''; tip(b, t('How much an AI holds')); } return; } // the first answer of the engine is on its way
    const soon = near(d), who0 = who();
    let say;
    if (d.guess === 'new') say = t('{who} holds nothing of this chat yet', { who: who0 });
    else if (d.guess) say = t('{who} holds this chat. How much shows after its next answer', { who: who0 });
    else if (d.size > 0) {
      const vars = { who: who0, used: tk(d.used), size: tk(d.size), per: per(d.used, d.size) };
      say = soon === 'fold' ? t('{who} holds {used} of {size} tokens, {per}. Plait compacts it soon', vars)
        : soon === 'own' ? t('{who} holds {used} of {size} tokens, {per}. Its own program compacts it soon', vars)
        : soon === 'size' ? t('{who} holds {used} of {size} tokens, {per}. It is almost full', vars)
        : t('{who} holds {used} of {size} tokens, {per}', vars);
    } else {
      const vars = { who: who0, used: tk(d.used) };
      say = soon === 'fold' ? t('{who} holds about {used} tokens. Plait compacts it soon', vars)
        : soon === 'own' ? t('{who} holds about {used} tokens. Its own program compacts it soon', vars)
        : soon === 'size' ? t('{who} holds about {used} tokens. It is almost full', vars)
        : t('{who} holds about {used} tokens', vars);
    }
    const u = d.guess === 'new' ? 0 : Math.max(4, share(d.used, d.size)).toFixed(1), f = Math.min(99, share(d[soon || 'fold'], d.size)).toFixed(1), sign = `${say}|${u}|${f}`;
    if (b._s !== sign) {
      b._s = sign; b.style.setProperty('--u', u); b.style.setProperty('--f', f); b.classList.toggle('near', !!soon); b.classList.toggle('blind', !(d.size > 0) || !!d.guess); b.classList.toggle('empty', !+u); b.lastChild.textContent = d.guess ? '' : d.size > 0 ? perShort(d.used, d.size) : tk(d.used); b.classList.toggle('told', !d.guess);
      tip(b, say);
    }
    fill();
  }

  /* ---------- where Plait compacts ---------- */
  const mode = d => d.mode ?? (d.fold > 0 ? 'auto' : 'off'), chosen = d => typeof mode(d) === 'number' ? d.fold || mode(d) : mode(d);
  const usually = (d, ai = now) => d.auto || usual.get(`${ai}|${d.size}`) || (mode(d) === 'auto' ? d.fold : 0) || 0;
  const spot = (d, v) => typeof v === 'number' ? v : usually(d) || d.size * .8;
  const label = (d, v) => v === 'off' ? t('Off') : v === 'auto' ? (usually(d) ? t('Auto, {n}', { n: tk(usually(d)) }) : t('Auto')) : tk(v);
  function tell(d, v) {
    const n = v === 'auto' ? usually(d) : v, own = d.own > 0 ? tk(d.own) : '';
    if (v === 'off') return own ? t('Off, but its own program compacts at about {n}.', { n: own }) : t('Off. You compact by hand.');
    if (!n) return t('Auto. Plait chooses the moment.');
    const tkN = tk(n), who0 = who(), auto = v === 'auto';
    if (d.used >= n) return auto ? t('Auto, at about {n} tokens. {who} is past that, so it happens soon.', { n: tkN, who: who0 }) : t('At about {n} tokens. {who} is past that, so it happens soon.', { n: tkN, who: who0 });
    if (own && d.own < n) return auto ? t('Auto, at about {n} tokens. But its own program compacts at about {m}.', { n: tkN, m: own }) : t('At about {n} tokens. But its own program compacts at about {m}.', { n: tkN, m: own });
    if (auto && d.size > 0) return t('Auto, at about {n} tokens. Drag the knot to change it.', { n: tkN });
    return auto ? t('Auto, at about {n} tokens.', { n: tkN }) : t('At about {n} tokens.', { n: tkN });
  }
  // Steps are round numbers, about a hundred for any window. Below the notes themselves a knot would never come loose.
  function range(d) {
    const raw = d.size / 100, ten = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, ([1, 2, 5].find(x => x * ten >= raw) || 10) * ten);
    const lim = d.top > 0 ? Math.min(d.size, d.top) : Math.min(d.size * .85, d.own > 0 ? d.own * .95 : Infinity), max = Math.max(1, Math.round(lim));
    return { step, max, min: Math.max(1, Math.min(max, Math.ceil(Math.max(d.size * .1, (d.next || 0) * 1.25) / step) * step)) };
  }
  async function set(v, id = cid(), ai = now) {
    clearTimeout(due); due = 0; held = false; if (!ai) return; const e = at(id, ai); if (e.d && v === mode(e.d)) return fill();
    S.settings.compactOf ||= {};
    if (S.settings.compact === 'off' && v !== 'off') {
      S.settings.compact = 'auto';
      for (const a of S.settings.order) if (a !== ai) S.settings.compactOf[a] = 'off';
    }
    S.settings.compactOf[ai] = v;
    if (e.d) { const lim = e.d.top > 0 ? e.d.top : Infinity; e.d = { ...e.d, mode: v, fold: v === 'off' ? 0 : v === 'auto' ? usually(e.d, ai) : Math.min(lim, v) }; }
    fill();
    try { await saveSettings(); } catch (x) { oops(x); } if (now) paint(now);
  }
  function wire(p, d) {
    const K = p.querySelector('.ctxk'); if (!K) return; const T = K.parentElement, L = T.querySelector('.ctxv'), A = T.querySelector('.ctxa'), O = T.querySelector('.ctxo'), { step, min, max } = range(d), auto = usually(d), id = cid(), ai = now; let v = chosen(d), from = null;
    const fit = n => Math.max(min, Math.min(max, Math.round(n / step) * step));
    const show = x => {
      v = x; const n = spot(d, x), x1 = share(n, d.size); K.style.left = L.style.left = `${x1}%`; L.style.setProperty('--p', x1); L.textContent = label(d, x); K.classList.toggle('off', x === 'off'); K.classList.toggle('snap', x === 'auto');
      if (A) A.hidden = x === 'auto'; if (O) O.hidden = x !== 'off' && d.own > n; p.querySelector('.ctxy').textContent = tell(d, x);
      K.setAttribute('aria-valuenow', Math.round(n)); K.setAttribute('aria-valuetext', x === 'off' ? t('Off') : x === 'auto' && !auto ? t('Auto') : t('{label} tokens, {per} of what {who} can hold', { label: label(d, x), per: per(n, d.size), who: who() }));
    };
    K.onpointerdown = e => { if (e.button) return; clearTimeout(due); due = 0; K.setPointerCapture(e.pointerId); const r = T.getBoundingClientRect(); from = { x: e.clientX, off: e.clientX - r.left - share(spot(d, v), d.size) / 100 * r.width, far: false }; held = true; T.classList.add('drags'); };
    K.onpointermove = e => {
      if (!from || (!from.far && Math.abs(e.clientX - from.x) < 3)) return; from.far = true; const r = T.getBoundingClientRect(), n = (e.clientX - from.off - r.left) / r.width * d.size;
      const x = auto && Math.abs(n - auto) / d.size * r.width < 8 ? 'auto' : fit(n); if (x !== v) show(x);
    };
    K.onpointerup = K.onpointercancel = e => { if (!from) return; const { far } = from, was = chosen(d); from = null; held = false; T.classList.remove('drags'); if (e.type === 'pointerup' && (far || v !== was)) return set(v, id, ai); show(was); fill(); }; // a click alone changes nothing
    K.onkeydown = e => {
      const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5, Home: -1e9, End: 1e9 }[e.key]; if (!by || e.altKey || e.ctrlKey) return; e.preventDefault();
      const was = spot(d, v), n = fit(was + by * step), over = v !== 'auto' && auto && Math.abs(by) < 9 && (Math.abs(n - auto) < step / 2 || (was - auto) * (n - auto) < 0);
      held = true; show(over ? 'auto' : n); clearTimeout(due); due = setTimeout(() => set(v, id, ai), 450); // a held key saves once, for the AI moved
    };
    show(v);
  }

  /* ---------- the panel ---------- */
  // One line for each kind. What the program left out of its list is everything else.
  function kinds(d) {
    const NAMES = names(), M = new Map; for (const p of d.parts || []) { if (!(p.tokens > 0)) continue; const id = NAMES[p.id] ? p.id : 'other', name = NAMES[p.id] || (p.name ? tMsg(p.name) : '') || NAMES.other, o = M.get(name); o ? o.n += p.tokens : M.set(name, { id, name, n: p.tokens }); }
    if (!M.size) return []; const rest = d.used - [...M.values()].reduce((n, p) => n + p.n, 0); if (rest > d.used * .01) { const o = M.get(NAMES.other); o ? o.n += rest : M.set(NAMES.other, { id: 'other', name: NAMES.other, n: rest }); }
    return [...M.values()].sort((a, b) => b.n - a.n);
  }
  function inside(d) {
    const size = d.size > 0 ? d.size : 0, P = kinds(d), v = chosen(d), me = esc(who()), of = size || d.used, busy = S.busy.includes(R.id), little = d.next > 0 && d.next >= d.used * .85, last = d.folds?.at(-1), others = (d.others || []).filter(o => AI[o.ai] && o.ai !== now);
    const tied = tying.has(key()), no = tied ? t('Compacting now.') : busy ? t('{who} is working. You can compact when this answer is done.', { who: me }) : little ? t('{who} already holds little, so there is nothing to gain.', { who: me }) : '', why = no ? ` title="${no}"` : '', auto = usually(d), { min, max } = size ? range(d) : {};
    const knot = size ? `${auto ? `<span class="ctxa" style="left:${share(auto, size)}%" aria-hidden="true"></span>` : ''}${d.own > 0 && d.own < size ? `<span class="ctxo" style="left:${share(d.own, size)}%" title="${esc(t('{who}’s own program compacts here', { who: who() }))}"></span>` : ''}<span class="ctxv" aria-hidden="true"></span><div class="ctxk" role="slider" tabindex="0" aria-label="${esc(t('Where Plait compacts'))}" aria-valuemin="${min}" aria-valuemax="${max}" data-v="${v}"><svg viewBox="0 0 24 34" aria-hidden="true"><path d="${TURNS}"/><path d="${TURNS}"/></svg></div>` : '';
    const itself = `<section><div class="ctxr"><span><b>${esc(t('Compact by itself'))}</b> <span class="soft">${esc(t('for {who}, in every chat', { who: who() }))}</span></span><button class="switch" role="switch" aria-checked="${v !== 'off'}" aria-label="${esc(t('Compact by itself, for {who}, in every chat', { who: who() }))}" data-a="ctxBy"><i></i></button></div><p class="soft ctxy">${esc(tell(d, v))}</p>${typeof v === 'number' ? `<button class="lk" data-a="ctxAuto">${esc(t('Back to Auto'))}</button>` : ''}</section>`;
    if (d.guess) return `<h2>${esc(t('What {who} holds now', { who: who() }))}</h2><p class="ctxn"><b>${d.guess === 'new' ? (size ? t('Nothing yet, of {n} tokens', { n: tk(size) }) : t('Nothing yet')) : (size ? t('Not measured yet, of {n} tokens', { n: tk(size) }) : t('Not measured yet'))}</b></p>
      <div class="ctxt${size ? '' : ' blind'}">${strand([], 0)}${knot}</div><p class="soft">${d.guess === 'new' ? esc(t('The cord fills up as this chat grows. {who} goes on from short notes before it gets too full.', { who: who() })) : esc(t('This chat is older than the cord. After {who}’s next answer you see what fills it.', { who: who() }))}</p>${size ? itself : ''}`;
    const otherTitle = o => {
      const ai = AI[o.ai], used = tk(o.used), hasSize = o.size > 0, sz = tk(o.size), n = o.unseen;
      if (n) return hasSize
        ? (n === 1 ? t('{ai} holds {used} of {size} tokens and has not seen 1 message', { ai, used, size: sz }) : t('{ai} holds {used} of {size} tokens and has not seen {n} messages', { ai, used, size: sz, n }))
        : (n === 1 ? t('{ai} holds {used} tokens and has not seen 1 message', { ai, used }) : t('{ai} holds {used} tokens and has not seen {n} messages', { ai, used, n }));
      return hasSize ? t('{ai} holds {used} of {size} tokens', { ai, used, size: sz }) : t('{ai} holds {used} tokens', { ai, used });
    };
    return `<h2>${esc(t('What {who} holds now', { who: who() }))}</h2><p class="ctxn" title="${esc(t('A token is a piece of a word. 1,000 tokens are about 750 English words.'))}"><b>${tk(d.used)}</b> ${size ? `${esc(t('of {n} tokens', { n: tk(size) }))}<em>${per(d.used, size)}</em>` : esc(t('tokens'))}</p>
      <div class="ctxt${size ? '' : ' blind'}">${strand([], 0)}<div class="ctxw" style="width:${wide(d)}%" aria-hidden="true">${(P.length ? P : [{ id: 'messages', n: 1 }]).map(p => `<i class="c-${p.id}" style="flex-grow:${Math.max(1, p.n)}"></i>`).join('')}</div>${knot}</div>
      ${P.length ? `<ul class="ctxl">${P.map(p => `<li class="c-${p.id}"><i></i><span>${esc(p.name)}</span><b>${tk(p.n)}</b><em>${per(p.n, of)}</em></li>`).join('')}${size > d.used ? `<li class="ctxf"><i></i><span>${esc(t('Free room'))}</span><b>${tk(size - d.used)}</b><em>${per(size - d.used, size)}</em></li>` : ''}</ul>` : `<p class="soft">${esc(t('{who}’s program does not say what fills it.', { who: who() }))}</p>`}${size ? '' : `<p class="soft">${esc(t('It does not say how much {who} can hold either.', { who: who() }))}</p>`}
      <section><div class="ctxr"><b>${little ? esc(t('Little to compact yet')) : d.next > 0 ? esc(t('From about {from} to about {to} tokens', { from: tk(d.used), to: tk(d.next) })) : esc(t('{who} goes on from short notes', { who: who() }))}</b><span${why}><button class="b up" data-a="ctxNow"${why}${no ? ' disabled' : ''}>${tied ? esc(t('Compacting')) : esc(t('Compact now'))}</button></span></div>
      <p class="soft">${esc(t('Compacting keeps answers quick and saves plan: {who} goes on from short notes, and your chat stays complete.', { who: who() }))}</p>${last ? `<p class="soft">${esc(t('Last time: {time}, {by}, from {from} to {to}.', { time: clock(last.at), by: { hand: t('by you'), own: t('by its own program') }[last.why] || t('by Plait'), from: tk(last.from), to: tk(last.to) }))}</p>` : ''}</section>
      ${itself}
      ${others.length ? `<section><h3>${esc(t('Also in this chat'))}</h3><ul class="ctxe">${others.map(o => `<li title="${esc(otherTitle(o))}">${nm(o.ai)}${strand(o.size > 0 && o.used > 0 ? [[o.ai, 0, Math.max(4, share(o.used, o.size))]] : [], 0)}<span>${tk(o.used)}${o.unseen ? esc(t(', {n} unseen', { n: o.unseen })) : ''}</span></li>`).join('')}</ul></section>` : ''}`;
  }
  // The panel grows upwards from the message box, so a new height moves its top.
  function place() { const P = $('pop'), r = pop.anchor.getBoundingClientRect(), h = P.offsetHeight; if (r.width && P.offsetTop < r.top) P.style.top = `${r.top - h - 6 >= 44 ? r.top - h - 6 : Math.max(8, innerHeight - h - 12)}px`; }
  function tighten(p, was) {
    const c = p.querySelector('.ctxw'), end = c.style.width; if (reduced.matches || S.settings.still) return;
    c.animate([{ width: `${was}%`, transform: 'none' }, { width: `${was * .94}%`, transform: 'scaleY(1.2)', offset: .16 }, { width: end, transform: 'scaleY(.8)', offset: .8 }, { width: end, transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.2,.8,.2,1)' }); // --out
  }
  function fill() {
    if (held || !isOpen() || tying.get(key())) return; const p = $('pop').firstElementChild, e = at(cid(), now); if (!e.d || p?.dataset.of !== key()) return; const h = inside(e.d); if (p._h === h) return;
    const a = document.activeElement, had = p.contains(a), to = had && (a.classList.contains('ctxk') ? '.ctxk' : a.dataset.a && `[data-a=${a.dataset.a}]:not(:disabled)`);
    p._h = h; p.innerHTML = h; wire(p, e.d); place(); if (had) (to && p.querySelector(to) || p).focus({ preventScroll: true, focusVisible: pop.keys });
    if (e.was?.used > e.d.used) { tighten(p, e.was.wide); delete e.was; }
  }
  async function compact() {
    const id = R.id, ai = now, n = key(), e = at(id, ai); if (tying.has(n)) return; if (S.busy.includes(id)) return toast(t('{who} is working. You can compact when this answer is done.', { who: who() })); if (!e.d || (e.d.next > 0 && e.d.next >= e.d.used * .85)) return toast(t('{who} holds little of this chat, so there is nothing to compact yet.', { who: who() })); const was = { used: e.d.used, wide: wide(e.d) };
    tying.set(n, false); fill(); tying.set(n, true); // the cord waits, so that it can be seen tightening
    try { const r = await plait.compact(id, ai); e.key = ''; if (isOpen() && R.id === id && now === ai) e.was = was; toast(t('{ai} now holds about {to} tokens. It was {from}.', { ai: AI[ai] || t('This AI'), to: tk(r.to), from: tk(r.from) })); }
    catch (x) { oops(x); } finally { tying.delete(n); if (now) paint(now); }
  }

  // act is made in app.js, which loads after this file.
  document.addEventListener('DOMContentLoaded', () => Object.assign(act, {
    ctx(v, el) {
      const e = at(cid(), now); if (!e.d) return; if (!due) held = false; delete e.was; const h = inside(e.d);
      pop(el, `<div class="ctxp ${now}" data-of="${esc(key())}" tabindex="-1" role="group" aria-label="${esc(el.getAttribute('aria-label') || '')}">${h}</div>`, () => {}); if (!isOpen()) return;
      const p = $('pop').firstElementChild; p._h = h; wire(p, e.d); p.focus({ preventScroll: true }); // the panel itself, so that an arrow key does not move the knot by accident
    },
    ctxNow: compact, ctxBy() { set(mode(at(cid(), now).d || {}) === 'off' ? 'auto' : 'off'); }, ctxAuto() { set('auto'); },
  }));
  return { html, paint, news };
})();
