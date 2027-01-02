/* global $, S, R:writable, works, act, esc, AI, names, cord, space, draw, nav, toast, oops, addSpace, openEditor, reduced, plait, SP, HUE, t */
// Pick a chat up from any list and drop it in a space.
let lift = null; const held = new Set(); // what is in your hand, and the rows that stay behind faded until the move is done
const still = () => reduced.matches || S.settings.still, SPRING = 'cubic-bezier(.3,1.5,.5,1)', EASE = 'cubic-bezier(.2,.8,.2,1)';

async function moveTo(id, sp) {
  const was = space(works.get(id)?.sp) ? works.get(id).sp : ''; held.add(id);
  try {
    const n = await plait.edit(id, { sp }); if (n !== id && R.id === id) act.work(n);
    const at = works.get(n)?.at;
    // A synced chat goes back to its list, unless you already wrote in it.
    const dest = space(sp)?.name || t('Unfiled');
    toast(S.busy.includes(n) ? t('Moved to {space}. The answer being written now is finished in the old folder.', { space: dest }) : t('Moved to {space}. Its files stay where they are.', { space: dest }), async () => { try { if (n === id || works.get(n)?.at !== at) await plait.edit(n, { sp: was }); else { await plait.remove(n); if (R.id === n) R = { v: 'chats' }; } draw(); } catch (e) { oops(e); } });
  } catch (e) { oops(e); } finally { held.delete(id); draw(); }
}

document.addEventListener('pointerdown', e => {
  const row = e.target.closest('#main .row[data-a=work]'); if (!row || e.button || e.pointerType === 'touch' || lift) return;
  const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
  const mv = v => { if (Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 7) return; off(); if (row.isConnected) takeUp(row, e, v); };
  addEventListener('pointermove', mv); addEventListener('pointerup', off); addEventListener('pointercancel', off);
});

function takeUp(row, from, now) {
  const id = row.dataset.v, w = works.get(id) || act.known(id); if (!w) return;
  const r = row.getBoundingClientRect(), W = Math.min(r.width, 320), card = document.createElement('div');
  card.id = 'carry'; card.style.width = W + 'px'; card.innerHTML = `<div><span><strong>${esc(w.t)}</strong><small></small></span>${cord(w)}</div>`; document.body.append(card);
  const say = card.querySelector('small'), H = card.offsetHeight, gx = (from.clientX - r.left) / r.width * W, gy = H / 2; // held where you took it
  let x = now.clientX, y = now.clientY, px = x, tilt = 0, size = 1, aim = null, frame = 0, tick = performance.now();
  lift = { web: w.web }; held.add(id); row.classList.add('held'); window.dragged = true; document.body.classList.add('carrying'); card.style.transformOrigin = `${gx}px ${gy}px`; nav();
  const here = space(w.sp) ? w.sp : w.chat ? null : '';
  const point = el => { if (el === aim) return; aim?.classList.remove('aim'); aim = el; aim?.classList.add('aim'); const d = el?.dataset.drop; card.classList.toggle('over', !!el); say.textContent = !el ? names(w) : d === '+' ? t('Put in a new space') : t('Move to {space}', { space: space(d)?.name || t(w.web ? 'Synced chats' : 'Unfiled') }); };
  const step = ts => {
    const f = Math.min(3, (ts - tick) / 16.7); tick = ts;
    let el = document.elementFromPoint(x, y)?.closest('[data-drop]'); if (el && el.dataset.drop === here) el = null; point(el || null);
    const calm = still(), lean = calm ? 0 : Math.max(-7, Math.min(7, (x - px) * .35 / Math.max(f, .5))); px = x;
    tilt += (lean - tilt) * (1 - .84 ** f); size += ((aim ? .8 : 1.03) - size) * (calm ? 1 : 1 - .78 ** f);
    card.style.transform = `translate(${x - gx}px,${y - gy}px) rotate(${tilt.toFixed(2)}deg) scale(${size.toFixed(3)})`;
    const ul = $('spaces'), b = ul.getBoundingClientRect(); if (x < b.right && y > b.top - 20 && y < b.bottom + 20) ul.scrollTop += (y < b.top + 26 ? -7 : y > b.bottom - 26 ? 7 : 0) * f;
    frame = requestAnimationFrame(step);
  };
  const mv = v => { x = v.clientX; y = v.clientY; }, key = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); done(); };
  const up = () => { const el = document.elementFromPoint(x, y)?.closest('[data-drop]'); done(el && el.dataset.drop !== here ? el : null); };
  function done(to) {
    cancelAnimationFrame(frame); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('blur', cancel); removeEventListener('keydown', key, true);
    aim?.classList.remove('aim'); lift = null; document.body.classList.remove('carrying'); setTimeout(() => { window.dragged = false; }, 0);
    let sp = to?.dataset.drop; const isNew = sp === '+'; if (isNew) sp = addSpace(t('New space'), SP[S.settings.spaces.length % SP.length], HUE[S.settings.spaces.length % HUE.length]);
    const back = to ? null : [...document.querySelectorAll('#main .row')].find(x => x.dataset.v === id);
    if (!to) held.delete(id); nav();
    const seat = to ? [...document.querySelectorAll('#nav [data-drop]')].find(x => x.dataset.drop === sp)?.querySelector('.i') : null, g = (seat || back)?.getBoundingClientRect();
    const end = !g ? {} : to ? { transform: `translate(${g.left + g.width / 2 - gx}px,${g.top + g.height / 2 - gy}px) scale(.08)` } : { transform: `translate(${g.left}px,${g.top + g.height / 2 - gy}px)` };
    const go = card.animate([{ transform: card.style.transform, opacity: 1 }, { ...end, opacity: to || !g ? 0 : .5 }], { duration: still() ? 1 : to ? 240 : 300, easing: EASE, fill: 'forwards' });
    go.onfinish = () => { card.remove(); back?.classList.remove('held'); if (seat && !still()) (seat.isConnected ? seat : [...document.querySelectorAll('#nav [data-drop]')].find(x => x.dataset.drop === sp)?.querySelector('.i'))?.animate([{ transform: 'scale(1.55)' }, { transform: 'none' }], { duration: 480, easing: SPRING }); if (isNew) openEditor(sp); };
    if (to) moveTo(id, sp);
  }
  const cancel = () => done();
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('blur', cancel); addEventListener('keydown', key, true);
  say.textContent = names(w); requestAnimationFrame(ts => { tick = ts; card.classList.add('up'); step(ts); });
}

// Rows glide to their new place when a list changes, and new ones fade in.
const seatsNow = () => R.v === 'work' ? new Map : new Map([...document.querySelectorAll('#main .row')].slice(0, 80).map(r => [r.dataset.v, r.getBoundingClientRect().top]));
function settle(was) {
  if (!was.size || still()) return;
  const L = [...document.querySelectorAll('#main .row')].slice(0, 80).map(r => [r, r.getBoundingClientRect().top]); // read everything first, then move
  for (const [r, top] of L) {
    if (top > innerHeight || top < -80) continue; const old = was.get(r.dataset.v);
    if (old === undefined) r.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); else if (Math.abs(old - top) > 1) r.animate([{ transform: `translateY(${old - top}px)` }, { transform: 'none' }], { duration: 340, easing: EASE });
  }
}
