/* global S, R, $, act, draw, esc, ic, space, works, plait, oops, toast, AI, drafts, view, vaultMap, vaultPeek, reduced, saveSettings, about */
// The memory of a space in the app: its entry on the space's page, the full map, and what is told while AIs use it. The map itself is in vaultmap.js.
const memory = (() => {
  const maps = {}, lit = {}; let map = null, on = '';
  const has = s => s && s.memory !== false;
  // look: also check the folder and the chats for changes. What is found is told by the app afterwards.
  async function load(id, look) {
    const m = await plait.memory(id, look).catch(() => null); if (!m) return; maps[id] = m;
    if (R.id !== id) return; if (R.v === 'vault') { if (map && on === id) map.update(m); else draw(); } else if (R.v === 'space') { const old = document.querySelector('#main .vmo'); if (old) old.outerHTML = vaultPeek(m); else draw(); }
  }
  // Files can change many times a second. The picture follows at most once in a while, and only where someone looks at it.
  const due = {}, shown = id => R.id === id && ['vault', 'space'].includes(R.v) && !document.hidden;
  function soon(id) { if (due[id]) return; due[id] = setTimeout(async () => { if (shown(id)) await load(id); else old.add(id); delete due[id]; }, due.last && Date.now() - due.last < 1500 ? 1500 : 60); due.last = Date.now(); }
  const old = new Set(), look = () => { if (old.has(R.id) && shown(R.id)) { old.delete(R.id); load(R.id); } }; document.addEventListener('visibilitychange', look);
  const say = (id, text) => { const d = drafts['s:' + id] ||= { t: '', f: [] }; d.t = `${text} ${d.t}`.trimEnd() + ' '; act.space(id); const a = $('ask'); a.focus(); a.setSelectionRange(a.value.length, a.value.length); };
  const does = id => ({
    open(n) { const r = n.ref || {}; if (r.url) view.web(r.url); else if (r.work && works.has(r.work)) act.work(r.work); else if (r.path) view.file('space:' + id, r.path); else toast(t('There is nothing more to open here.')); },
    ask(n) { const r = n.ref || {}; say(id, r.path ? (n.kind === 'symbol' || n.kind === 'part' ? t('About {path} ({label}):', { path: r.path, label: n.label }) : t('About {path}:', { path: r.path })) : t('About "{label}":', { label: n.label })); },
    async forget(n) { try { const x = await plait.dropNote(id, n.ref.note); if (x) toast(t('Forgotten.'), () => plait.addNote(id, x).catch(oops)); } catch (e) { oops(e); } },
  });
  return {
    has, load, look, peek: s => has(s) && maps[s.id] ? vaultPeek(maps[s.id]) : '',
    row: s => `<div class="autock"><span>${esc(t('Memory for this space'))}<small class="soft">${esc(t('Every AI here can find things in its files and other chats, and is given short pieces that fit your message. Turned off, nothing is read or shared. Notes are kept.'))}</small></span><button class="switch" role="switch" data-a="mind" aria-checked="${has(s)}" aria-label="${esc(t('Memory for this space'))}"><i></i></button></div>`,
    // Before each draw: leaving the page ends the map.
    leave() { if (map && (R.v !== 'vault' || R.id !== on)) { map.stop(); map = null; on = ''; } },
    page(m) {
      const s = space(R.id); if (map && on === s.id && $('vmap')) return; on = s.id;
      m.innerHTML = `<div class="col vmpage"><div class="top"><button class="b ico back" data-a="space" data-v="${esc(s.id)}" aria-label="${esc(t('Back to {name}', { name: s.name }))}">${ic('back')}</button><h1>${esc(t('What {name} remembers', { name: s.name }))}</h1></div><div id="vmap"></div></div>`;
      map = vaultMap($('vmap'), maps[s.id] || { nodes: [], links: [], stats: {} }, { key: s.id, reduced, ...does(s.id) }); if (lit[s.id]) map.light(lit[s.id].ids, lit[s.id].ai);
    },
    on(type, d) {
      if (type === 'memory') soon(d.sp);
      else if (type === 'recalled') { lit[d.sp] = d; if (map && on === d.sp) map.light(d.ids, d.ai); }
      else toast(t('{ai} will remember: {text}', { ai: AI[d.ai] || t('An AI'), text: d.t.length > 120 ? d.t.slice(0, 119) + '…' : d.t }), () => plait.dropNote(d.sp, d.id).catch(oops));
    },
    act: {
      vault() { const id = R.id; R = { v: 'vault', id }; draw(1); load(id, true); },
      mind() { const s = space(R.id); s.memory = !has(s); about.open = s.id; saveSettings(); draw(); if (has(s)) load(s.id, true); },
    },
  };
})();
