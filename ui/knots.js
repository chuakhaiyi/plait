/* global S, R, $, I, AI, esc, clip, work, works, draw, reduced, bring, t, tMsg, locale */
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
  return `<svg class="ks" width="34" height="${n * H}" viewBox="0 0 34 ${n * H}" aria-hidden="true">${order.map(i => { const [ai, now, on] = L[i], d = path(i); return `<g class="k${i} ${ai || 'rest'}${now ? ' now' : ''}${on ? ' on' : ''}"><path pathLength="100" d="${d}"/>${on ? `<path class="run" d="${d}"/>` : ''}<circle cx="${END + 2}" cy="${i * H + H / 2}" r="${ai ? 3 : 2}"/></g>`; }).join('')}</svg>`;
}

/* ---------- your messages: a small copy of the chat's cord, with a knot where you spoke ---------- */
const knots = (() => {
  const ROW = 34, stage = $('stage'), main = $('main'), calm = () => reduced.matches || S.settings.still; let nav, L = [], key = '', of = '', count = 0, read = 0, queued = false, held = -1, open = false, cur = -1, shutting;
  const el = k => $(`m-${k.s}-${k.m}`);
  // The string between two knots is longer where the answer was longer.
  function list(w) {
    const out = []; w.segs.forEach((s, si) => s.m.forEach((m, i) => { if (m.r === 'you') out.push({ s: si, m: i, ai: s.ai, t: (m.t || '').trim() || (m.files?.length ? m.files.join(', ') : t('Message')), n: 0 }); else if (out.length) out.at(-1).n += m.r === 'ai' ? (m.t || '').length : 60; }));
    for (const k of out) k.g = Math.round(Math.min(30, 9 + Math.max(0, Math.log2(k.n / 300 + 1)) * 5)); return out;
  }
  function build(w) {
    const all = w.segs.reduce((n, s) => n + s.m.length, 0); if (of === w.id && count === all && Date.now() - read < 500) return; if (of !== w.id) { held = -1; fold(true); } of = w.id; count = all; read = Date.now(); const N = list(w), was = key; key = `${locale()}|${w.id}|${N.map(k => `${k.s}.${k.m}${k.ai}${k.g}${k.t.length}`).join()}`; if (key === was) return; L = N; cur = -1;
    if (!nav) { nav = document.createElement('nav'); nav.id = 'knots'; stage.append(nav); wire(); }
    nav.setAttribute('aria-label', t('Your messages in this chat'));
    const had = nav.contains(document.activeElement); nav.innerHTML = L.map((k, i) => `<button type="button" class="${k.ai}" data-a="knot" data-v="${i}" tabindex="-1" aria-label="${t('{message}, answered by {ai}', { message: esc(clip(k.t, 120)), ai: esc(AI[k.ai] || t('an AI')) })}"><i></i><span>${esc(clip(k.t.replace(/\s+/g, ' '), 140))}</span></button>`).join(''); if (had) nav.children[Math.min(L.length - 1, held < 0 ? L.length - 1 : held)]?.focus({ preventScroll: true });
  }
  const box = () => { const s = stage.getBoundingClientRect(), r = main.getBoundingClientRect(), d = main.querySelector('.dock')?.getBoundingClientRect(); return { r, x: r.left - s.left, top: r.top - s.top + 78, room: Math.max(120, (d?.height ? Math.min(d.top, r.bottom) : r.bottom) - r.top - 78 - 26) }; };
  function lay(near) {
    const b = box(), n = L.length, sum = L.slice(0, -1).reduce((a, k) => a + k.g, 0), tight = Math.min(1, (b.room - 30) / Math.max(1, sum)), G = L.map((k, i) => i === n - 1 ? 24 : Math.max(2, k.g * tight)), H = open ? Math.min(b.room, n * ROW + 12) : Math.min(b.room, G.reduce((a, g) => a + g, 0) + 12), mid = b.top + (b.room - Math.min(b.room, G.reduce((a, g) => a + g, 0) + 12)) / 2; let top = mid;
    if (!open) [...nav.children].forEach((e, i) => e.style.setProperty('--g', G[i].toFixed(1) + 'px'));
    nav.classList.toggle('fine', tight < .5); nav.classList.toggle('many', n * ROW + 12 > b.room);
    // It opens around the knot you point at, so that one stays under the pointer.
    if (open) { const i = near ?? Math.max(0, cur), y = near === undefined && lay.y !== undefined ? lay.y : mid + G.slice(0, i).reduce((a, g) => a + g, 0); lay.y = y; top = Math.max(b.top, Math.min(b.top + b.room - H, y - i * ROW)); if (near !== undefined) nav.scrollTop = i * ROW - (y - top); }
    nav.style.left = `${b.x + 3}px`; nav.style.top = `${top}px`; nav.style.height = `${H}px`; nav.style.setProperty('--w', `${Math.min(340, b.r.width - 40)}px`);
  }
  function unfold(near) { clearTimeout(shutting); if (open || !L.length) return; open = true; nav.classList.add('open'); lay(near); }
  function fold(now) { clearTimeout(shutting); if (!open) return; const go = () => { open = false; lay.y = undefined; nav.classList.remove('open'); nav.scrollTop = 0; lay(); }; now ? go() : shutting = setTimeout(go, 220); }
  function place() {
    queued = false; if (typeof R === 'undefined') return; const w = R.v === 'work' && work(), ok = !!w?.full && main.clientWidth > 480; if (ok) build(w); if (!nav) return; const on = ok && L.length > 1; nav.classList.toggle('on', on); nav.inert = !on; if (!on) return; if (!open) lay();
    // The line you read at moves down the window as you near the end, so the first and the last message can both be reached.
    const r = main.getBoundingClientRect(), most = main.scrollHeight - main.clientHeight, p = most > 0 ? main.scrollTop / most : 1, y = r.top + 90 + (r.height - 200) * p, top = i => { const e = el(L[i]); return e ? e.getBoundingClientRect().top : -1e9 + i; };
    let a = 0, z = L.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (top(m) <= y) a = m; else z = m - 1; } if (held >= 0) a = held;
    const t0 = top(a), t1 = a < L.length - 1 ? top(a + 1) : (main.querySelector('.talk')?.getBoundingClientRect().bottom || t0 + 1), f = held >= 0 || t0 < -1e8 ? 0 : Math.max(0, Math.min(1, (y - t0) / Math.max(1, t1 - t0)));
    if (cur !== a) { const o = nav.children[cur], b = nav.children[a]; o?.removeAttribute('aria-current'); if (o) o.tabIndex = -1; b.setAttribute('aria-current', 'true'); b.tabIndex = 0; cur = a; } nav.children[a].style.setProperty('--f', f.toFixed(3));
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  function go(i) {
    const k = L[i]; if (!k) return; if (!el(k)) draw(); const e = el(k); if (!e) return; held = i; const busy = S.busy.includes(R.id), glide = !calm() && !busy;
    if (glide) { e.scrollIntoView({ block: 'start', behavior: 'smooth' }); main.addEventListener('scrollend', () => { if (held === i) bring(e, 'start', 2); }, { once: true }); } else bring(e, 'start');
    for (const x of main.querySelectorAll('.tied')) x.classList.remove('tied'); e.style.setProperty('--ai', `var(--${k.ai})`); void e.offsetWidth; e.classList.add('tied'); setTimeout(() => e.classList.remove('tied'), 1900); soon();
  }
  const step = by => { if (!nav?.classList.contains('on')) return false; const i = held >= 0 ? held + by : by < 0 && +(nav.children[cur].style.getPropertyValue('--f') || 0) > .04 ? cur : cur + by; go(Math.max(0, Math.min(L.length - 1, i))); return true; };
  function wire() {
    nav.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; const y = e.clientY; let i = 0; [...nav.children].forEach((b, j) => { if (b.getBoundingClientRect().top + 6 <= y + 4) i = j; }); unfold(i); });
    nav.addEventListener('pointerleave', () => { if (!nav.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) fold(); }); nav.addEventListener('pointerover', () => clearTimeout(shutting));
    nav.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) unfold(+e.target.dataset.v); }); nav.addEventListener('focusout', e => { if (!nav.contains(e.relatedTarget) && !nav.matches(':hover')) fold(); });
    nav.addEventListener('keydown', e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (e.altKey) return; if (by) { e.preventDefault(); nav.children[+document.activeElement.dataset.v + by]?.focus(); } if (e.key === 'Escape' && open) { e.stopPropagation(); document.activeElement.blur(); fold(true); } });
  }
  main.addEventListener('scroll', soon, { passive: true }); for (const n of ['wheel', 'pointerdown', 'touchmove']) main.addEventListener(n, () => { held = -1; }, { passive: true }); new ResizeObserver(() => { if (open) fold(true); soon(); }).observe(main); new MutationObserver(soon).observe(main, { childList: true, subtree: true });
  document.addEventListener('keydown', e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!by || !e.altKey || e.ctrlKey || e.shiftKey || R.v !== 'work' || document.querySelector('dialog[open]') || (e.target?.closest?.('.thv,.thtail') || document.activeElement?.closest?.('.thv,.thtail'))) return; if (step(by)) e.preventDefault(); });
  return { soon, let() { held = -1; soon(); }, act: { knot(v) { go(+v); } } };
})();

/* ---------- the loose end: back to the newest message ---------- */
const tail = (() => {
  const main = $('main'), stage = $('stage'); let b, queued = false, away = false, had = 0, of = '';
  const size = w => w.segs.reduce((n, s) => n + s.m.length, 0);
  function place() {
    queued = false; if (typeof R === 'undefined') return; const w = R.v === 'work' && work(); if (!w?.full) { b?.classList.remove('on'); if (b) b.inert = true; away = false; return; }
    if (of !== w.id) { of = w.id; away = false; } const left = main.scrollHeight - main.scrollTop - main.clientHeight, on = left > (away ? 140 : Math.max(320, main.clientHeight * .6));
    if (on && !away) had = size(w); away = on; if (!b) { if (!on) return; b = document.createElement('button'); b.id = 'tail'; b.type = 'button'; b.dataset.a = 'tail'; b.innerHTML = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 1.500C15 5 5 9 10 14V21"/><path class="tip" d="M4.500 15.800 10 21.300 15.500 15.800"/></svg><span></span>'; stage.append(b); void b.offsetWidth; }
    b.classList.toggle('on', on); b.inert = !on; if (!on) return;
    const ai = w.segs.at(-1).ai, asks = S.asks.some(a => a.work === w.id), busy = S.busy.includes(w.id), txt = asks ? t('Needs your answer') : busy ? t('{ai} is at work', { ai: AI[ai] }) : size(w) > had ? t('New answer') : ''; const cls = `on ${ai}${busy && !asks ? ' live' : ''}${txt ? ' tells' : ''}`; if (b.className !== cls) b.className = cls;
    const s = b.lastChild; if (txt && s.textContent !== txt) s.textContent = txt; b.setAttribute('aria-label', txt ? t('Go to the newest message. {what}', { what: txt }) : t('Go to the newest message')); b.title = t('Newest message (Alt+End)');
    const o = stage.getBoundingClientRect(), r = main.getBoundingClientRect(), d = main.querySelector('.dock'), c = (d?.firstElementChild || main).getBoundingClientRect(), y = d ? c.top : r.bottom; b.style.left = `${(d ? c.left + c.width / 2 : r.left + r.width / 2) - o.left}px`; b.style.top = `${y - o.top - 54}px`;
  }
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  function go() { if (R.v !== 'work') return; const end = () => { main.scrollTop = 1e7; }; end(); requestAnimationFrame(() => { end(); requestAnimationFrame(end); }); const t = main.querySelector('.talk'); if (t && !reduced.matches && !S.settings.still) t.animate([{ transform: 'translateY(22px)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); $('ask')?.focus({ preventScroll: true }); knots.let(); soon(); }
  main.addEventListener('scroll', soon, { passive: true }); new ResizeObserver(soon).observe(main); new MutationObserver(soon).observe(main, { childList: true, subtree: true });
  document.addEventListener('keydown', e => { if (e.key === 'End' && e.altKey && !e.ctrlKey && away && R.v === 'work' && !document.querySelector('dialog[open]') && !(e.target?.closest?.('.thv,.thtail') || document.activeElement?.closest?.('.thv,.thtail'))) { e.preventDefault(); go(); } });
  return { act: { tail: go } };
})();
