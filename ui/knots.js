/* global lights, sizeBunches, dockOf, toEnd, S, R, $, I, AI, esc, clip, work, works, draw, reduced, bring, t, tMsg, locale */
// Two places where a cord shows the way: your own messages along a chat, and the chats of a space.

/* ---------- the chats of a space: one cord that comes undone, a strand for each chat ---------- */
// L: [ai or '', current, busy] from top to bottom. The strands are plaited while they run together, and each leaves at its own row.
const KROW = 31;
function strands(L) {
  const n = L.length, X = 11, END = 27, H = KROW, f = v => +v.toFixed(1), leave = i => i * H + H / 2 - 13;
  const wide = y => { const left = L.filter((_, i) => leave(i) > y - 6).length; return left < 2 ? 0 : Math.min(4.6, 1.5 + left * .8); }, soft = y => (wide(y - 8) + wide(y - 4) + wide(y) + wide(y + 4) + wide(y + 8)) / 5 * Math.min(1, Math.max(0, (y + 3) / 13));
  const at = (i, y) => X + soft(y) * Math.sin(y / 14 + i / n * Math.PI * 2);
  const path = i => { const to = leave(i), y1 = i * H + H / 2; let d = `M${X} -3`; for (let y = 0; y < to; y += 3) d += `L${f(at(i, y))} ${y}`; const x = at(i, to); return `${d}L${f(x)} ${f(to)}C${f(x)} ${f(y1 - 3)} ${f(x + 4)} ${y1} ${END} ${y1}`; };
  const order = L.map((_, i) => i).sort((a, b) => L[a][1] - L[b][1] || b - a);
  return `<svg class="ks" width="34" height="${n * H}" viewBox="0 0 34 ${n * H}" aria-hidden="true">${order.map(i => { const [ai, now, on] = L[i], d = path(i); return `<g class="k${i} ${ai || 'rest'}${now ? ' now' : ''}${on ? ' on' : ''}"><path pathLength="100" d="${d}"/>${on ? lights(d) : ''}<circle cx="${END + 2}" cy="${i * H + H / 2}" r="${ai ? 3 : 2}"/></g>`; }).join('')}</svg>`;
}

/* ---------- your messages: one still string, with a bead for each message you sent ---------- */
// At most nine beads show, however long the chat is. They slide along the string as you scroll, and the string has colour where you read.
// Only these few are moved, as layers, so scrolling lays nothing out. The list is made when you open it.
const knots = (() => {
  const ROW = 34, GAP = 20, SHOW = 9, END = 14, LIT = 26, stage = $('stage'), main = $('main'), calm = () => reduced.matches || S.settings.still; let nav, rail, list, here, beads = [], L = [], key = '', of = '', queued = false, held = -1, open = false, cur = -1, part = 0, first = 0, tall = 0, shutting;
  const el = k => $(`m-${k.s}-${k.m}`), said = k => (k.x.t || '').trim() || (k.x.files?.length ? k.x.files.join(', ') : t('Message')), bow = y => 2.4 * Math.sin(y / GAP * Math.PI / 2);
  function build(w) {
    if (of !== w.id) { held = -1; fold(true); of = w.id; } const was = key, N = []; w.segs.forEach((s, si) => s.m.forEach((x, i) => { if (x.r === 'you') N.push({ s: si, m: i, ai: s.ai, x }); })); L = N; key = `${locale()}|${w.id}|${N.map(k => `${k.s}.${k.m}${k.ai}`).join()}`; if (key === was) return; cur = -1; tall = 0;
    if (!nav) {
      nav = document.createElement('nav'); nav.id = 'knots'; nav.innerHTML = `<button type="button" class="kn-rail" data-a="knots" aria-expanded="false"><svg class="kn-line" aria-hidden="true"><path/></svg><svg class="kn-here" aria-hidden="true"><path/></svg>${'<i></i>'.repeat(SHOW + 1)}</button><div class="kn-list"></div>`;
      [rail, list] = nav.children; here = rail.children[1]; beads = [...rail.children].slice(2); stage.append(nav); wire();
    }
    nav.setAttribute('aria-label', t('Your messages in this chat')); rail.setAttribute('aria-label', t('Your messages in this chat')); if (open) fill();
  }
  function fill() {
    const had = list.contains(document.activeElement); list.innerHTML = L.map((k, i) => { const x = said(k); return `<button type="button" class="${k.ai}" data-a="knot" data-v="${i}" tabindex="-1" aria-label="${t('{message}, answered by {ai}', { message: esc(clip(x, 120)), ai: esc(AI[k.ai] || t('an AI')) })}"><i></i><span>${esc(clip(x.replace(/\s+/g, ' '), 140))}</span></button>`; }).join(''); mark(); if (had) list.children[Math.max(0, cur)]?.focus({ preventScroll: true });
  }
  const mark = () => { [...list.children].forEach((b, i) => { b.tabIndex = i === cur ? 0 : -1; i === cur ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); }); };
  const box = () => { const s = stage.getBoundingClientRect(), r = main.getBoundingClientRect(), d = dockOf(main)?.getBoundingClientRect(); return { x: r.left - s.left + 3, top: r.top - s.top + 78, wide: r.width, room: Math.max(120, (d?.height ? Math.min(d.top, r.bottom) : r.bottom) - r.top - 104) }; };
  // The string itself: drawn again only when its length changes.
  function lay() {
    const b = box(), n = Math.min(SHOW, L.length, Math.max(2, Math.floor((b.room - 2 * END) / GAP) + 1)), H = (n - 1) * GAP + 2 * END, y = Math.round(b.top + (b.room - H) / 2), is = `${n}|${b.x}|${y}`; if (tall === is) return n; tall = is;
    let d = `M${13 + bow(-END)} 0`; for (let v = 2; v <= H; v += 2) d += `L${(13 + bow(v - END)).toFixed(2)} ${v}`; for (const s of [rail.firstElementChild, here]) { s.firstElementChild.setAttribute('d', d); s.firstElementChild.setAttribute('pathLength', H); } here.style.strokeDasharray = `${LIT} ${H + LIT}`;
    nav.style.left = `${b.x}px`; nav.style.top = `${y}px`; nav.style.height = `${H}px`; return n;
  }
  function slide() {
    const n = lay(), at = cur + part, max = L.length - n; first = Math.max(0, Math.min(max, at - (n - 1) / 2)); const from = Math.floor(first);
    beads.forEach((b, j) => {
      const i = from + j, y = (i - first) * GAP, edge = Math.min(1, Math.max(0, 1 + Math.min(i - first, n - 1 - i + first) * 1.6)), k = L[i]; if (!k || edge <= 0) { b.style.opacity = 0; return; }
      const near = Math.max(0, 1 - Math.abs(i - at)); if (b.className !== k.ai) b.className = k.ai; b.style.opacity = (edge * (.55 + .45 * near)).toFixed(3); b.style.transform = `translate(${bow(y).toFixed(2)}px,${y.toFixed(2)}px) scale(${(.62 + .63 * near).toFixed(3)})`;
    });
    const y = (at - first) * GAP; here.style.strokeDashoffset = (LIT / 2 - END - y).toFixed(2); const c = `kn-here ${L[cur].ai}`; if (here.getAttribute('class') !== c) here.setAttribute('class', c);
    rail.classList.toggle('up', first > .05); rail.classList.toggle('down', first < max - .05);
  }
  // It opens around the bead you point at, so that one stays under the pointer.
  function unfold(y) {
    clearTimeout(shutting); if (open || !L.length) return; open = true; fill(); const b = box(), H = Math.min(b.room, L.length * ROW + 12), top = parseFloat(nav.style.top) || 0, at = y ?? END + (cur + part - first) * GAP, i = y === undefined ? cur : Math.max(0, Math.min(L.length - 1, Math.round(first + (y - END) / GAP))), up = Math.max(b.top - top, Math.min(b.top + b.room - H - top, at - 6 - ROW * (i + .5)));
    list.style.top = `${up}px`; list.style.height = `${H}px`; list.style.width = `${Math.min(340, b.wide - 40)}px`; list.style.transformOrigin = `12px ${at - up}px`; nav.classList.add('open'); rail.setAttribute('aria-expanded', 'true'); list.scrollTop = 6 + ROW * (i + .5) - (at - up);
  }
  function fold(now) { clearTimeout(shutting); if (!open) return; const go = () => { open = false; nav.classList.remove('open'); rail.setAttribute('aria-expanded', 'false'); }; now ? go() : shutting = setTimeout(go, 220); }
  function place() {
    queued = false; if (typeof R === 'undefined') return; const w = R.v === 'work' && work(), ok = !!w?.full && main.clientWidth > 480; if (ok) build(w); if (!nav) return; const on = ok && L.length > 1; nav.classList.toggle('on', on); nav.inert = !on; if (!on) return;
    // The line you read at moves down the window as you near the end, so the first and the last message can both be reached.
    const r = main.getBoundingClientRect(), most = main.scrollHeight - main.clientHeight, p = most > 0 ? main.scrollTop / most : 1, y = r.top + 90 + (r.height - 200) * p, top = i => { const e = el(L[i]); return e ? e.getBoundingClientRect().top : -1e9 + i; };
    const above = i => { const b = el(L[i])?.closest('.bunch')?.getBoundingClientRect(); return b && b.top > y ? false : b && b.bottom <= y ? true : top(i) <= y; }; // a bunch out of sight is not measured inside
    let a = 0, z = L.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (above(m)) a = m; else z = m - 1; } if (held >= 0) a = Math.min(held, L.length - 1);
    const t0 = top(a), t1 = a < L.length - 1 ? top(a + 1) : t0; part = held >= 0 || t0 < -1e8 || t1 <= t0 ? 0 : Math.max(0, Math.min(.999, (y - t0) / (t1 - t0)));
    if (cur !== a) { cur = a; if (open) mark(); } slide();
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  function go(i) {
    const k = L[i]; toEnd.now = null; if (!k) return; if (!el(k)) draw(); const e = el(k); if (!e) return; held = i; const busy = S.busy.includes(R.id), glide = !calm() && !busy && Math.abs(e.getBoundingClientRect().top) < 4 * innerHeight; // a long way is a jump
    if (glide) { e.scrollIntoView({ block: 'start', behavior: 'smooth' }); main.addEventListener('scrollend', () => { if (held === i) bring(e, 'start', 2); }, { once: true }); } else bring(e, 'start');
    for (const x of main.querySelectorAll('.tied')) x.classList.remove('tied'); e.style.setProperty('--ai', `var(--${k.ai})`); void e.offsetWidth; e.classList.add('tied'); setTimeout(() => e.classList.remove('tied'), 1900); soon();
  }
  const step = by => { if (!nav?.classList.contains('on')) return false; const i = held >= 0 ? held + by : by < 0 && part > .04 ? cur : cur + by; go(Math.max(0, Math.min(L.length - 1, i))); return true; };
  function wire() {
    rail.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') unfold(e.clientY - rail.getBoundingClientRect().top); }); nav.addEventListener('pointerover', () => clearTimeout(shutting));
    nav.addEventListener('pointerleave', () => { if (!nav.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) fold(); }); nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget) && !nav.matches(':hover')) fold(); });
    nav.addEventListener('keydown', e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (e.altKey) return; if (by) { e.preventDefault(); if (!open) enter(); else list.children[+document.activeElement.dataset.v + by]?.focus(); } if (e.key === 'Escape' && open) { e.stopPropagation(); document.activeElement.blur(); fold(true); } });
  }
  const enter = () => { unfold(); list.children[Math.max(0, cur)]?.focus({ preventScroll: true }); };
  main.addEventListener('scroll', soon, { passive: true }); for (const n of ['wheel', 'pointerdown', 'touchmove']) main.addEventListener(n, () => { held = -1; }, { passive: true }); new ResizeObserver(() => { fold(true); soon(); sizeBunches(main); }).observe(main); new MutationObserver(soon).observe(main, { childList: true, subtree: true });
  document.addEventListener('keydown', e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!by || !e.altKey || e.ctrlKey || e.shiftKey || R.v !== 'work' || document.querySelector('dialog[open]') || (e.target?.closest?.('.thv,.thtail') || document.activeElement?.closest?.('.thv,.thtail'))) return; if (step(by)) e.preventDefault(); });
  return { soon, let() { held = -1; soon(); }, act: { knot(v) { go(+v); }, knots: enter } };
})();

/* ---------- the loose end: back to the newest message ---------- */
const tail = (() => {
  const main = $('main'), stage = $('stage'); let b, queued = false, away = false, had = 0, of = '';
  const size = w => w.segs.reduce((n, s) => n + s.m.length, 0);
  function place() {
    queued = false; if (typeof R === 'undefined') return; const w = R.v === 'work' && work(); if (!w?.full) { b?.classList.remove('on'); if (b) b.inert = true; away = false; return; }
    if (of !== w.id) { of = w.id; away = false; } const left = main.scrollHeight - main.scrollTop - main.clientHeight, on = left > (away ? 140 : Math.max(320, main.clientHeight * .6));
    if (on && !away) had = size(w); away = on; if (!b) { if (!on) return; b = document.createElement('button'); b.id = 'tail'; b.type = 'button'; b.dataset.a = 'tail'; b.innerHTML = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1.500C15 5 5 9 10 14V21"/>' + lights('M10 1.500C15 5 5 9 10 14V21') + '<path class="tip" d="M4.500 15.800 10 21.300 15.500 15.800"/></svg><span></span>'; stage.append(b); void b.offsetWidth; }
    b.classList.toggle('on', on); b.inert = !on; if (!on) return;
    const ai = w.segs.at(-1).ai, asks = S.asks.some(a => a.work === w.id), busy = S.busy.includes(w.id), txt = asks ? t('Needs your answer') : busy ? t('{ai} is at work', { ai: AI[ai] }) : size(w) > had ? t('New answer') : ''; const cls = `on ${ai}${busy && !asks ? ' live' : ''}${txt ? ' tells' : ''}`; if (b.className !== cls) b.className = cls;
    const s = b.lastChild; if (txt && s.textContent !== txt) s.textContent = txt; b.setAttribute('aria-label', txt ? t('Go to the newest message. {what}', { what: txt }) : t('Go to the newest message')); b.title = t('Newest message (Alt+End)');
    const o = stage.getBoundingClientRect(), r = main.getBoundingClientRect(), d = dockOf(main), c = (d?.firstElementChild || main).getBoundingClientRect(), y = d ? c.top : r.bottom; b.style.left = `${(d ? c.left + c.width / 2 : r.left + r.width / 2) - o.left}px`; b.style.top = `${y - o.top - 54}px`;
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  function go() { if (R.v !== 'work') return; toEnd(main); const t = main.querySelector('.talk'); if (t && !reduced.matches && !S.settings.still) t.animate([{ transform: 'translateY(22px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); $('ask')?.focus({ preventScroll: true }); knots.let(); soon(); }
  main.addEventListener('scroll', soon, { passive: true }); new ResizeObserver(soon).observe(main); new MutationObserver(soon).observe(main, { childList: true, subtree: true });
  document.addEventListener('keydown', e => { if (e.key === 'End' && e.altKey && !e.ctrlKey && away && R.v === 'work' && !document.querySelector('dialog[open]') && !(e.target?.closest?.('.thv,.thtail') || document.activeElement?.closest?.('.thv,.thtail'))) { e.preventDefault(); go(); } });
  return { act: { tail: go } };
})();
