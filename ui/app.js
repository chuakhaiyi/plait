/* global teams, longs, shots, autosPage, autoCard, autoAct, tidy, again, md, filesCard, diffView, patch, about, finder, unfind, unlook, land, jump:writable, rowMenu, rich, moreAct, exportMenu, sources, $, esc, plait, marked, DOMPurify, I, SP, HUE, ICONS, iconName, ic, LOGO, AI, lanes, ribbon, bend, cord, pop, shut, op, toast, t, tMsg, locale */
const reduced = matchMedia('(prefers-reduced-motion:reduce)'), dark = matchMedia('(prefers-color-scheme:dark)');
let S, works, R = { v: 'home' }, pick = {}, fresh = false, from = '', many = 60, cost = { key: '', n: 0, count: 0 };

/* ---------- facts ---------- */
let sorted, bags; const stale = () => { sorted = bags = null; };
const narrow = matchMedia('(max-width:560px)'); narrow.onchange = () => document.body.classList.toggle('slim', S.settings.slim || narrow.matches);
const all = () => (sorted ||= [...works.values()].filter(w => !w.chat).sort((a, b) => (b.at || b.created) - (a.at || a.created))).slice();
const work = () => works.get(R.id), space = id => S.settings.spaces.find(s => s.id === id), last = w => w.segs.at(-1).ai;
const names = w => [...new Set(w.segs.map(s => AI[s.ai]))].join(', ');
const nm = a => `<span class="ai ${a}">${ic(a)}${AI[a]}</span>`;
const k = n => n < 1000 ? String(n || 0) : n < 99950 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : n < 999500 ? Math.round(n / 1000) + 'k' : (n / 1e6).toFixed(1) + 'M';
const clock = t => new Date(t).toLocaleString(locale(), new Date(t).toDateString() === new Date().toDateString() ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const when = ts => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 864e5); return d < 1 ? t('Today') : d < 2 ? t('Yesterday') : new Date(ts).toLocaleDateString(locale(), d < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }); };
const due = d => new Date(d + 'T00:00').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
const NONE = { state: 'gone', windows: [], models: [], commands: [] }, info = a => S.info[a] || NONE, tight = a => info(a).windows.filter(w => !w.resets || w.resets > Date.now()).sort((x, y) => x.left - y.left)[0];
const outUntil = a => { const l = info(a).limit; if (l && (l.resets || (l.at || 0) + 15 * 60000) > Date.now()) return l; const w = tight(a); return w && w.left <= 0 ? w : null; };
const usable = a => ['ready', 'checking'].includes(info(a).state) && !outUntil(a) && !S.settings.off[a], order = () => S.settings.order.filter(a => !S.settings.off[a]);
// Chats from the AI programs on this computer. They look like work in the lists, and become work when you reply here.
const chats = () => BUILT.flatMap(a => S.chats[a]).sort((x, y) => y.at - x.at).map(c => ({ ...c, chat: true, sp: '', label: '', segs: [{ ai: c.ai, m: [] }] }));
const loose = w => !space(w.sp) && !w.web && !coord.mine(w);
const until = l => l?.resets ? t('until {time}', { time: clock(l.resets) }) : t('for now');
// Cached input is re-read text that costs far less, so it is shown apart from the total.
const used = t => t ? Math.max(0, t.in - t.cached + t.out) : 0, todayTokens = a => used(S.spent[a]);
const liveAI = a => BUILT.includes(a) || S.settings.custom.some(p => p.id === a && !p.gone);
const sum = ms => ms.reduce((n, m) => n + used(m.tokens), 0), spent = w => sum(w.segs.flatMap(s => s.m));
const spIcon = s => s ? `<span class="sp" style="--h:${s.h};display:flex">${ic(s.icon)}</span>` : `<span class="soft" style="display:flex">${ic('tray')}</span>`;
const saveSettings = () => { stale(); return plait.settings(S.settings); };
// What you have typed but not sent, for every page of its own, also after closing Plait.
const drafts = (() => { try { return JSON.parse(localStorage.drafts || '{}'); } catch { return {}; } })(), page = () => R.v === 'work' ? 'w:' + R.id : R.v === 'space' ? 's:' + R.id : 'home';
const draft = () => drafts[page()] ||= { t: '', f: [] };
function keepDraft() { const d = draft(), t = $('ask').value; if (d.t !== t) { d.t = t; d.at = Date.now(); } clearTimeout(keepDraft.t); keepDraft.t = setTimeout(storeDrafts, 400); }
function storeDrafts() { const L = Object.entries(drafts).filter(([, d]) => d.t || d.f.length || d.q?.length || d.redo).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 40); try { localStorage.drafts = JSON.stringify(Object.fromEntries(L)); } catch { /* full: kept until Plait closes */ } }
addEventListener('beforeunload', () => { if ($('ask')) keepDraft(); storeDrafts(); });
// The AI chosen for a chat, kept apart from drafts so sending or clearing a draft never forgets it.
const chatAis = (() => { try { const x = JSON.parse(localStorage.chatAi || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } })();
function storeAis() { const L = Object.entries(chatAis).filter(([, x]) => x?.ai).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 200), keep = new Set(L.map(([id]) => id)); for (const id of Object.keys(chatAis)) if (!keep.has(id)) delete chatAis[id]; try { localStorage.chatAi = JSON.stringify(Object.fromEntries(L)); } catch { /* full: kept until Plait closes */ } }
const keptAi = id => chatAis[id]?.ai || '';
function keepAi(id, ai) { if (!id || !ai) return; chatAis[id] = { ai, at: Date.now() }; storeAis(); }
function dropAi(id) { if (!(id in chatAis)) return; delete chatAis[id]; storeAis(); }
function clearAis() { const ids = Object.keys(chatAis); if (!ids.length) return; for (const id of ids) delete chatAis[id]; try { delete localStorage.chatAi; } catch { /* only a preference */ } }
// Forget choices for chats that are no longer here or in the list of synced chats.
const pruneAis = () => { const ids = new Set([...works.keys(), ...chats().map(c => c.id)]), out = Object.keys(chatAis).filter(id => !ids.has(id)); if (!out.length) return; for (const id of out) delete chatAis[id]; storeAis(); };
const clip = (s, n) => (s = String(s).replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n - 1) + '…' : s;
const oops = e => toast(tMsg(errorText(e)));

function applyLook() { const d = document.documentElement; d.classList.toggle('still', !!S.settings.still); const v = (k, x) => d.style.setProperty(k, x), s = S.settings; v('--th', s.tint); v('--tc', s.tintc); v('--ah', s.accent); v('--sd', s.depth); setAIs(s.custom, s.hues, s.marks); if (typeof setLang === 'function' && setLang(s.lang || 'en')) { seen = new WeakMap(); stale(); } }

/* ---------- choosing a space and an AI ---------- */
// Words of any language. Scripts without spaces between words are taken in pairs of characters.
const EAST = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/, bits = x => { const l = x.toLowerCase(); return EAST.test(l) ? [...l].slice(1).map((c, i) => [...l][i] + c) : l.length > 2 ? [l] : []; };
function guess(t) {
  if (!S.settings.suggest) return null;
  const words = (t.match(/[\p{L}\p{M}\p{N}]{2,}/gu) || []).flatMap(bits); let best = null, n = 0;
  bags ||= S.settings.spaces.map(s => [s, new Set(((s.name + ' ' + all().filter(w => w.sp === s.id).map(w => w.t + ' ' + w.label).join(' ')).match(/[\p{L}\p{M}\p{N}]{2,}/gu) || []).flatMap(bits).filter(x => x.length > 3 || /^\d{3}$/.test(x) || EAST.test(x)))]);
  for (const [s, bag] of bags) {
    const c = words.filter(x => bag.has(x)).length; if (c > n) { n = c; best = s; }
  }
  return best;
}
function plan() {
  const t = $('ask')?.value || '', sp = pick.sp !== undefined ? space(pick.sp) : R.v === 'space' ? space(R.id) : guess(t);
  const first = R.v === 'work' && S.info[last(work())] ? last(work()) : sp?.ai && !S.settings.off[sp.ai] ? sp.ai : order()[0] || S.settings.order[0];
  const kept = R.v === 'work' && keptAi(R.id);
  return { t, sp, first, ai: pick.ai || (kept && liveAI(kept) && usable(kept) ? kept : (R.v === 'work' && S.info[last(work())]) || usable(first) ? first : S.settings.order.find(usable) || first) };
}
function why(p) {
  const w = R.v === 'work' && work(), st = info(p.ai).state, l = outUntil(p.ai);
  if (w?.chat && !p.t.trim()) return t('Live from {app}. Your reply starts a copy here, and the original stays as it is.', { app: PROG[last(w)] });
  if (st === 'missing' || st === 'signin') return t('{ai} is not connected yet. Click it in the sidebar.', { ai: AI[p.ai] });
  if (st === 'error') return t('{ai} did not answer the last check. Click it in the sidebar to see why.', { ai: AI[p.ai] });
  if (w && !S.info[last(w)]) return t('{old} was removed. {ai} can carry on.', { old: AI[last(w)], ai: AI[p.ai] });
  if (l) return t('{ai} is out {until}. You can choose another AI.', { ai: AI[p.ai], until: until(l) });
  if (w && p.ai !== last(w) && cost.count) return cost.older ? t('{ai} gets the newest messages whole and short notes on {n} older ones. It can look up the rest.', { ai: AI[p.ai], n: cost.older }) : (cost.count === 1 ? t('{ai} gets the message it has not seen.', { ai: AI[p.ai] }) : t('{ai} gets the {n} messages it has not seen.', { ai: AI[p.ai], n: cost.count }));
  if (!w && p.ai !== p.first) return outUntil(p.first) ? t('{ai} is out {until}. {next} is next in your order.', { ai: AI[p.first], until: until(outUntil(p.first)), next: AI[p.ai] }) : t('{ai} is not connected. {next} is next in your order.', { ai: AI[p.first], next: AI[p.ai] });
  if (!w && again(p.t)) return t('You asked much the same before. Automations can do it for you.');
  return !w && p.sp && R.v === 'home' && p.t.trim() ? t('Looks like {name}.', { name: p.sp.name }) : '';
}
async function price(ai) {
  const w = work(), key = `${w.id}${ai}${w.segs.length}${w.segs.at(-1).m.length}`;
  if (cost.key === key) return;
  cost = { key, n: 0, count: 0 }; const c = await plait.preview(w.id, ai); if (cost.key === key && works.has(w.id)) { cost = { key, n: c.count ? c.tokens : 0, count: c.count, older: c.older }; paint(); }
}
const PERMS = [
  ['ask', 'shield', 'Ask me', 'Ask before changing files, running commands, or using tools'],
  ['allow', 'shieldOk', 'Auto-edit', 'Edit files in the space’s folder without asking; commands still ask'],
  ['full', 'shieldOff', 'No guardrails', 'Run commands, edit files, and use tools without asking'],
];
// No guardrails needs a clear yes, wherever it is switched on.
const allowAll = async mode => mode !== 'full' || S.settings.edits === 'full' || sure(t('Turn off the guardrails?'), t('Every AI in every chat can run commands, change files and use tools without asking you, until you switch back.') + (S.asks.some(a => !['question', 'auto', 'connect'].includes(a.kind)) ? ' ' + t('Permission requests that are waiting now are approved too.') : ''), t('Turn off guardrails'), true);
// What happens to a message sent while an AI works: answered beside the work, read during it, or kept until it is done.
const SENDS = { side: ['Ask on the side', 'Answered on the side'], now: ['Send now', 'Read at the next step'], later: ['Send when this answer is done', 'Sends when this answer is done'] };
// A command counts anywhere in the text, as in src/engine.js.
const cmdsIn = t => [...t.replace(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g, ' ').matchAll(/(?:^|[\s([{"'\u201c\u2018])([/@])([\p{L}\p{N}][\p{L}\p{N}._:-]*)/gu)].map(m => m[1] + m[2].replace(/[.:]+$/, '')).filter(n => n[0] === '/' ? askBox.known(n.slice(1)) : askBox.known('ask ' + n.slice(1).toLowerCase()));
const sendsAs = p => { const L = cmdsIn(p.t).filter(n => n !== '@' + slug(AI[p.ai])); return L.find(n => n[0] === '/')?.toLowerCase() === '/btw' ? 'side' : p.ai === last(work()) && !L.length && !/^[/@]/.test(p.t.trim()) && BUILT.includes(p.ai) ? 'now' : 'later'; };
// Your last message, open for editing. Nothing in the chat changes until it is sent; what you had typed before waits in redo.
const lastYou = w => w.segs.flatMap(s => s.m).findLast(m => m.r === 'you' && !m.btw);
const redoing = () => { const d = R.v === 'work' && drafts[page()], w = d?.redo && work(); if (!w) return null; if (w.full && lastYou(w)?.at !== d.redo.at) { delete d.redo; return null; } return d.redo; };
function putDraft(d) { drafts[page()] = { ...d, at: Date.now() }; storeDrafts(); const b = $('ask'); if (b) b.value = d.t; draw(); const t = $('ask'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
function paint() {
  const c = $('ask')?.closest('.comp'); if (!c) return; keepDraft(); const files = draft().f;
  const p = plan(), re = redoing(), busy = !re && R.v === 'work' && S.busy.includes(R.id); c.className = 'comp ' + p.ai;
  $('aiB').innerHTML = nm(p.ai) + ic('chev', 'chev');
  if ($('spB')) $('spB').innerHTML = spIcon(p.sp) + `<span>${p.sp ? esc(p.sp.name) : esc(t('Unfiled'))}</span>` + ic('chev', 'chev');
  if ($('permB')) { const cur = PERMS.find(x => x[0] === S.settings.edits) || PERMS[0]; $('permB').className = `b perm p-${cur[0]}`; $('permB').setAttribute('aria-label', t('Permissions: {perm}', { perm: t(cur[2]) })); $('permB').innerHTML = ic(cur[1]) + `<span>${esc(t(cur[2]))}</span>` + ic('chev', 'chev'); $('permB').title = t('{name}: {desc}', { name: t(cur[2]), desc: t(cur[3]) }); }
  const b = c.querySelector('.send'), full = p.t.trim() || files.length || draft().q?.length, stop = busy && !full; b.disabled = !busy && !full; b.dataset.busy = stop ? 1 : ''; b.setAttribute('aria-label', stop ? t('Stop') : re ? t('Send the edited message') : !busy ? t('Send') : t(SENDS[sendsAs(p)][0]));
  if (b.dataset.icon !== String(stop)) { b.dataset.icon = stop; b.innerHTML = ic(stop ? 'stop' : 'send'); }
  if (R.v === 'work') price(p.ai);
  const whole = mention.join(p.t.trim(), draft().q), n = Math.ceil(whole.length / 4) + (R.v === 'work' && p.ai !== last(work()) ? cost.n : 0);
  $('est').textContent = busy ? (p.t.trim() ? t(SENDS[sendsAs(p)][1]) : elapsed(work())) : whole ? (n === 1 ? t('about {n} token', { n: k(n) }) : t('about {n} tokens', { n: k(n) })) : '';
  $('est').title = busy && S.quiet?.[R.id] ? t('No sign from {ai} for a while. Hard work can be quiet: you can wait or stop it.', { ai: AI[last(work())] }) : busy ? $('est').textContent : t(EST);
  const note = re ? `${ic('pen')}<span><b>${esc(t('Editing your last message.'))}</b> ${esc(left(work()) ? t('Sending it replaces the answer. Files that answer changed stay, unless you undo them above first.') : t('Sending it replaces the answer.'))}</span><button type="button" class="b" data-a="unrecall" title="${esc(t('Cancel'))}" data-key="Esc">${esc(t('Cancel'))}</button>` : '';
  if ($('redo').dataset.on !== note) { $('redo').dataset.on = note; $('redo').innerHTML = note; }
  composer.cards($('clips'), files); const said = mention.tags(draft().q); if ($('ments').dataset.on !== said) { $('ments').dataset.on = said; $('ments').innerHTML = said; } $('ask').refresh();
  $('why').textContent = why(p); gauge.paint(p.ai);
}
const EST = 'Your message and the messages this AI has not seen. Its own instructions and plugins add more.';
// Changes the last answer made that can still be undone.
const left = w => { const L = w.segs.flatMap(s => s.m); return L.slice(L.indexOf(lastYou(w))).some(m => m.r === 'files' && !m.undone); };
const elapsed = w => { const wait = waitsFor(w); if (wait) { const s = Math.max(0, Math.round((Date.now() - wait.at) / 1000)); return t('Waiting, {m}:{s}', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') }); } const at = w.segs.at(-1)?.m.findLast(m => m.r === 'you' && !m.btw)?.at, s = at ? Math.max(0, Math.round((Date.now() - at) / 1000)) : 0; const q = S.quiet?.[w.id]; return q ? t('Quiet for {n} min', { n: Math.floor((Date.now() - q) / 60000) }) : t('Working, {m}:{s}', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') }); };
setInterval(() => { if (S && R.v === 'work' && S.busy.includes(R.id) && !redoing() && $('est') && work()?.full && !$('ask')?.value.trim()) $('est').textContent = elapsed(work()); }, 1000);
const comp = ph => `<form class="comp" data-k="${esc(ph)}"><div id="redo"></div><div id="ments"></div><div id="clips"></div>${composer.html(ph)}<div class="tools"><button type="button" class="b ico" data-a="attach" aria-label="${esc(t('Attach files'))}" title="${esc(t('Attach files'))}">${ic('clip')}</button><button type="button" class="b" id="aiB" data-a="ai" aria-haspopup="true" aria-label="${esc(t('Choose AI'))}"></button>${R.v === 'home' ? `<button type="button" class="b" id="spB" data-a="sp" aria-haspopup="true" aria-label="${esc(t('Choose space'))}"></button>` : ''}<button type="button" class="b perm" id="permB" data-a="perm" aria-haspopup="true" aria-label="${esc(t('Permissions'))}"></button><button type="button" class="b ico" data-a="cmds" aria-label="${esc(t('Commands and skills'))}" title="${esc(t('Commands and skills'))}">${ic('slash')}</button>${gauge.html}<span id="est" class="soft"></span><button class="b go send"></button></div></form><p class="why" id="why" aria-live="polite"></p>`;

/* ---------- sidebar ---------- */
function meterWord(a) {
  const x = info(a), w = tight(a), l = outUntil(a);
  return x.state === 'missing' ? t('Not installed') : x.state === 'signin' ? t('Sign in') : x.state === 'error' ? t('Problem') : l ? (l.resets ? t('Back {time}', { time: clock(l.resets) }) : t('Out')) : w ? t('{n}% left', { n: w.left }) : x.state === 'checking' ? t('Checking') : x.local ? t('On this PC') : t('Connected');
}
const meterSays = a => t('{ai}: {word}, {n} tokens today', { ai: AI[a], word: meterWord(a), n: k(todayTokens(a)) });
function meter(a) {
  const l = outUntil(a), word = meterWord(a), n = l ? 0 : tight(a)?.left;
  return `<button class="meter ${a}" data-a="usage" data-v="${a}" title="${esc(meterSays(a))}"><span class="ai">${ic(a)}<span class="w">${esc(AI[a])}</span></span>${n === undefined || l ? `<span class="w word">${word}</span>` : `${strand([[a, 0, n]], n)}<b class="w">${n}%</b>`}</button>`;
}
// A strand of cord. Each part is [AI, from, to] in percent; what is left over stays a thin thread.
const WAVE = 'M0 6C10 1 15 1 25 6S40 11 50 6 65 1 75 6 90 11 100 6', strand = (parts, bead) => `<span class="str" aria-hidden="true"><svg viewBox="0 0 100 12" preserveAspectRatio="none"><path d="${WAVE}"/>${parts.map(([a, from, to]) => `<path class="on" style="stroke:var(--${a});clip-path:inset(-4px ${100 - to}% -4px ${from}%)" d="${WAVE}"/>`).join('')}</svg>${bead > 0 && bead < 100 ? `<i style="left:${bead}%"></i>` : ''}</span>`;
// Today's tokens as one cord: each AI's share in its own colour.
function today() {
  const L = [...new Set([...order(), ...Object.keys(S.spent)])].filter(a => liveAI(a) && AI[a]).map(a => [a, todayTokens(a)]).filter(x => x[1]), all = L.reduce((n, x) => n + x[1], 0); let at = 0;
  return `<button class="today w" data-a="today" title="${esc(t('Tokens your AIs used through Plait today'))}"><span>${esc(t('Used today'))}</span><b>${esc(t('{n} tokens', { n: k(all) }))}</b>${strand(L.map(([a, n]) => [a, at, at += n / all * 100]))}</button>`;
}
// What is left on the plans. Wound up it is one line: each AI's mark, its percent and a short strand. Unwound it has names and today's tokens.
let plansOpen = localStorage.plans === 'open'; const PEEK = 3;
function peek(a) {
  const x = info(a), l = outUntil(a), n = l ? 0 : tight(a)?.left, bad = l || ['missing', 'signin', 'error'].includes(x.state), word = l ? t('Out') : n !== undefined ? n + '%' : bad ? '!' : '';
  return `<button class="pk ${a}${bad || n <= 15 ? ' low' : ''}${n === undefined || l ? ' none' : ''}" data-a="usage" data-v="${a}" title="${esc(meterSays(a))}" aria-label="${esc(meterSays(a))}"><span class="ai">${ic(a)}${!word ? '' : `<b>${word}</b>`}</span>${strand(n ? [[a, 0, n]] : [])}</button>`;
}
function plans() {
  const all = order(), low = a => outUntil(a) || tight(a)?.left <= 15, rank = a => low(a) ? 0 : tight(a) ? 1 : 2, L = plansOpen ? all : [...all].sort((a, b) => rank(a) - rank(b)), few = L.slice(0, PEEK), more = L.length - few.length, tip = plansOpen ? t('Show less') : t('Show names and today’s tokens');
  return `<div class="left${plansOpen ? ' open' : ''}" id="left"><div class="ph1"><p class="cap w">${esc(t('Left on your plans'))}</p><div class="peek" ${plansOpen ? 'inert' : ''}>${few.map(peek).join('')}</div><button class="b ico" data-a="plans" aria-expanded="${plansOpen}" aria-label="${esc(t('Left on your plans') + (more ? ', ' + t('{n} more', { n: more }) : ''))}" title="${esc(tip)}">${more ? `<span class="n" aria-hidden="true">+${more}</span>` : ''}${ic('chev')}</button></div><div class="pfull"${plansOpen ? '' : ' inert'}><div><div class="plans">${all.map(meter).join('')}</div>${today()}</div></div></div>`;
}
// The chats of a space, unfolded below it. Which ones are open is kept for next time.
let unfolded = new Set(); try { unfolded = new Set(JSON.parse(localStorage.unfolded || '[]')); } catch { /* all closed */ } let justOpened = '';
const FEW = 8;
function inside(s) {
  const L = all().filter(w => w.sp === s.id && tidy(w)); if (!L.length) return ''; const on = unfolded.has(s.id), shown = L.sort((a, b) => !!b.pin - !!a.pin).slice(0, FEW), cur = R.v === 'work' && L.find(w => w.id === R.id); if (cur && !shown.includes(cur)) shown[FEW - 1] = cur;
  return `<button class="b ico fold" data-a="fold" data-v="${s.id}" aria-expanded="${on}" aria-label="${esc(t('Chats in {name}', { name: s.name }))}" title="${esc(t(on ? 'Hide its chats' : 'Show its chats'))}">${ic('chev')}</button>${on ? `<div class="kids ${justOpened === s.id ? 'grow' : ''}"><div>${strands([...shown.map(w => [last(w), R.v === 'work' && R.id === w.id, S.busy.includes(w.id)]), ...(L.length > shown.length ? [['', false, false]] : [])])}${shown.map(w => `<button class="kid" data-a="work" data-v="${esc(w.id)}"${w.t.length > 24 ? ` title="${esc(w.t)}"` : ''}${R.v === 'work' && R.id === w.id ? ' aria-current="page"' : ''}><span>${esc(w.t)}</span>${S.asks.some(a => a.work === w.id) ? `<em title="${esc(t('Needs your answer'))}"></em>` : ''}</button>`).join('')}${L.length > shown.length ? `<button class="kid all" data-a="space" data-v="${s.id}"><span>${esc(t(L.length === 1 ? 'All 1 chat' : 'All {n} chats', { n: L.length }))}</span></button>` : ''}</div></div>` : ''}`;
}
function nav() {
  const st = S.settings, cur = c => c ? ' aria-current="page"' : '', un = all().filter(w => loose(w) && tidy(w)).length, out = chats().length + all().filter(w => w.web && !space(w.sp)).length, del = (S.bin || []).length, needs = new Set(S.asks.map(a => a.work));
  const away = w => S.busy.includes(w.id) && !(R.v === 'work' && R.id === w.id);
  const weave = L => {
    const ais = [...new Set(L.map(last))], a = ais[0], b = ais[1] || a;
    const tip = L.length === 1 ? t('{ai} is working', { ai: AI[a] }) : t('{n} chats running', { n: L.length });
    return `<span class="weave" title="${esc(tip)}" aria-label="${esc(tip)}"><svg viewBox="0 0 28 14" aria-hidden="true"><g class="wb"><path class="s2" style="stroke:var(--${b});opacity:${ais[1] ? .85 : .38}" d="M0 7Q7 12.5 14 7T28 7T42 7T56 7"/><path class="s1" style="stroke:var(--${a})" d="M0 7Q7 1.5 14 7T28 7T42 7T56 7"/></g></svg></span>`;
  };
  const unRun = all().filter(w => loose(w) && away(w));
  const autoRun = S.autos.map(a => works.get(a.last?.work)).filter(w => w && away(w));
  const toolUp = S.toolUpdates?.count || 0, needy = nowPage.needs();
  document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; document.body.classList.toggle('slim', st.slim || narrow.matches);
  const down = $('spaces')?.scrollTop; blend($('nav'), `<div class="brand">${LOGO}<b>Plait</b><button class="b ico" data-a="slim" aria-label="${esc(t('Toggle sidebar'))}" title="${esc(t('Toggle sidebar'))}">${ic('side')}</button></div>
  <button class="nl" data-a="home" title="${esc(t('New'))}"${cur(R.v === 'home')}>${ic('pen')}<span>${esc(t('New'))}</span></button><button class="nl" data-a="find" title="${esc(t('Find'))}">${ic('find')}<span>${esc(t('Find'))}</span><kbd>Ctrl K</kbd></button>
  <button class="nl" data-a="now" title="${esc(needy ? t('Who is doing what — {n} for you', { n: needy }) : t('Who is doing what'))}"${cur(R.v === 'now')}>${ic('pulse')}<span>${esc(t('Who is doing what'))}</span>${needy ? `<em title="${esc(t('Something waits for you'))}"></em>` : R.v !== 'now' && S.busy.length > 1 ? `<kbd>${S.busy.length}</kbd>` : ''}</button>
  <button class="nl" data-a="tools" title="${esc(toolUp ? (toolUp === 1 ? t('Plugins and tools — 1 update available') : t('Plugins and tools — {n} updates available', { n: toolUp })) : t('Plugins and tools'))}"${cur(R.v === 'tools')}>${ic('plug')}<span>${esc(t('Plugins and tools'))}</span>${toolUp ? `<em class="up" title="${esc(t('Updates available'))}"></em>` : ''}</button>
  <button class="nl" data-a="autos" title="${esc(autoRun.length ? t('Automations — {n} running', { n: autoRun.length }) : t('Automations'))}"${cur(R.v === 'autos')}>${ic('auto')}<span>${esc(t('Automations'))}</span>${S.autos.some(a => needs.has(a.last?.work)) ? `<em title="${esc(t('Needs your answer'))}"></em>` : autoRun.length ? weave(autoRun) : ''}</button>
  ${un || (lift && !lift.web) ? `<button class="nl" data-drop="" data-a="space" data-v="" title="${esc(unRun.length ? (unRun.length === 1 ? t('Unfiled — {ai} is working', { ai: AI[last(unRun[0])] }) : t('Unfiled — {n} chats running', { n: unRun.length })) : t('Unfiled'))}"${cur(R.v === 'space' && !R.id)}>${ic('tray')}<span>${esc(t('Unfiled'))}</span>${unRun.length ? weave(unRun) : `<kbd>${un || ''}</kbd>`}</button>` : ''}
  ${`<button class="nl" ${lift?.web ? 'data-drop=""' : ''} data-a="chats" title="${esc(t('Synced chats'))}"${cur(R.v === 'chats' || (R.v === 'work' && work()?.chat))}>${ic('sync')}<span>${esc(t('Synced chats'))}</span>${out ? `<kbd>${out}</kbd>` : ''}</button>`}
  ${del || R.v === 'bin' ? `<button class="nl" data-a="bin" title="${esc(t('Deleted chats'))}"${cur(R.v === 'bin')}>${ic('bin')}<span>${esc(t('Deleted chats'))}</span><kbd>${del || ''}</kbd></button>` : ''}
  <div class="sph"><span>${esc(t('Your spaces'))}</span><button class="b ico plus" data-a="newsp" aria-label="${esc(t('New space'))}" title="${esc(t('New space'))}">${ic('plus')}</button></div>
  <ul id="spaces">${st.spaces.map(s => { const spRun = all().filter(w => w.sp === s.id && away(w)), ask = all().some(w => w.sp === s.id && needs.has(w.id)); const tip = spRun.length ? (spRun.length === 1 ? t('{name} — {ai} is working', { name: s.name, ai: AI[last(spRun[0])] }) : t('{name} — {n} chats running', { name: s.name, n: spRun.length })) : s.name; return `<li data-id="${s.id}" data-drop="${s.id}"><button class="nl${spRun.length ? ' live' : ''}" data-a="space" data-v="${s.id}" title="${esc(tip)}"${cur((['space', 'vault'].includes(R.v) && R.id === s.id) || (R.v === 'work' && work()?.sp === s.id))}>${spIcon(s)}<span>${esc(s.name)}</span>${ask ? `<em title="${esc(t('Needs your answer'))}"></em>` : spRun.length ? weave(spRun) : ''}</button><button class="b ico edit" data-a="editsp" data-v="${s.id}" aria-label="${esc(t('Customize {name}', { name: s.name }))}" title="${esc(t('Customize'))}">${ic('more')}</button>${inside(s)}</li>`; }).join('')}${lift ? `<li data-drop="+"><span class="nl">${ic('plus')}<span>${esc(t('New space'))}</span></span></li>` : ''}</ul>
  <div class="room">${plans()}
  <button class="nl" data-a="settings" data-key="Ctrl ," title="${esc(t('Settings'))}"${cur(R.v === 'settings')}>${ic('tune')}<span>${esc(t('Settings'))}</span></button></div>`); if (down) $('spaces').scrollTop = down;
}

/* ---------- lists ---------- */
function status(w) {
  if (w.chat) return `${PROG[w.ai]}${w.cwd ? ', ' + w.cwd.split(/[\\/]/).filter(Boolean).pop() : ''}`;
  if (S.asks.some(a => a.work === w.id)) return t('Needs your answer');
  if (S.busy.includes(w.id)) return t('{ai} is working', { ai: AI[last(w)] });
  if (w.limit) return t('{ai} reached its limit. Ready to continue.', { ai: AI[w.limit.ai] });
  return (w.due ? t('Due {date}.', { date: due(w.due) }) + ' ' : '') + (w.last || names(w));
}
const row = (w, spot) => { const live = !w.chat && S.busy.includes(w.id), c = cord(w, live); return `<button class="row ${held.has(w.id) ? 'held' : ''} ${live ? `running ${last(w)}` : ''}" data-a="work" data-v="${esc(w.id)}"><span><strong>${w.pin ? ic('up', 'pin') : ''}${esc(w.t)}</strong><small>${spot?.t ? lit(spot.t) : esc(status(w))}</small></span>${c}<time>${when(w.at || w.created)}</time></button>`; };
const words = () => $('q').value.toLowerCase().split(/\s+/).filter(x => /[\p{L}\p{N}]/u.test(x));
const lit = t => { const ws = words().map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return ws.length ? t.split(new RegExp(`(${ws.join('|')})`, 'gi')).map((x, i) => i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)).join('') : esc(t); };
// The heading of a label can be pressed to rename it. Other headings are plain words.
const labelHead = (n, L) => S.settings.group === 'label' && L.every(w => w.label === n && !w.pin) ? `<button class="lhead" data-a="labelName" data-v="${esc(n)}" aria-haspopup="true" title="${esc(t('Rename the label {name}', { name: n }))}">${esc(n)}${ic('pen')}</button>` : esc(n);
function groups(L) {
  const top = L.filter(w => w.pin); if (top.length) { const rest = L.filter(w => !w.pin); return [[t('Pinned'), top], ...(rest.length ? groups(rest) : [])]; }
  const g = S.settings.group, key = w => g === 'label' ? w.label || t('No label') : g === 'ai' ? names(w) : g === 'due' ? (w.due ? t('Due {date}', { date: due(w.due) }) : t('No due date')) : '', m = new Map;
  if (g === 'due') L = [...L].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  L.forEach(w => m.set(key(w), [...(m.get(key(w)) || []), w])); return [...m];
}

/* ---------- one piece of work ---------- */
const usageLine = m => { if (!m.tokens) return ''; const inn = k(m.tokens.in - m.tokens.cached), out = k(m.tokens.out), cached = m.tokens.cached ? k(m.tokens.cached) : '', use = cached ? t('{inn} in, {out} out, {cached} cached', { inn, out, cached }) : t('{inn} in, {out} out', { inn, out }); return `<span title="${esc(t("Tokens. In includes the AI's own instructions and plugins. Cached text was already read earlier and costs less."))}">${esc(use)}${m.model ? ` · ${esc(m.model)}` : ''}</span>`; };
const eyeNames = L => { const N = L.map(m => AI[m.ai] || t('Another AI')); return N.length === 2 ? t('{a} and {b}', { a: N[0], b: N[1] }) : N[0]; };
function eyes(L) {
  if (L.some(m => m.live || m.look === 'now')) return '';
  const said = [['issues', x => t('{ai} reviewed this and found something', x)], ['clear', x => t('{ai} reviewed this and found nothing wrong', x)], ['none', x => t('{ai} could not finish its review', x)]].map(([k, say]) => { const G = L.filter(m => m.look === k); return G.length && say({ ai: eyeNames(G) }); }).filter(Boolean).join('. ');
  return `<details class="did eyed"><summary class="soft">${ic(L.every(m => m.look === 'none') ? 'warn' : 'eye')}${esc(said)}${ic('chev', 'chev')}</summary>${L.map(m => `<div class="eye1 ${m.ai}">${L.length > 1 ? `<p>${nm(m.ai)}</p>` : ''}<div class="msg md">${md(String(m.t || '').replace(/\n+\W*(?:CLEAR|ISSUES \d+)\W*$/, ''))}</div>${m.error ? `<p class="soft">${esc(tMsg(m.error))}</p>` : ''}<p class="tok">${usageLine(m)}</p></div>`).join('')}</details>`;
}
function message(m, ai, id, recallable) {
  if (m.r === 'files') return filesCard(m) + shots.files({ ...m, ai: m.ai || ai }) + view.files(m);
  if (m.r === 'plan') { const n = (m.list || []).filter(p => p.state === 'done').length; return m.list?.length ? `<details class="did planc ${ai}" ${n < m.list.length ? 'open' : ''}><summary class="soft">${ic('ok')}${esc(n === m.list.length ? (n === 1 ? t('Plan done, 1 step') : t('Plan done, {n} steps', { n })) : t('Plan, {n} of {total} done', { n, total: m.list.length }))}${ic('chev', 'chev')}</summary>${threads.plan(m.list)}</details>` : ''; }
  if (m.r === 'fold') return `<p class="did soft step" title="${esc(t('This chat had grown long, so {ai} goes on from short notes. That keeps answers quick and uses less of your plan. Everything here stays, and it can look up older messages.', { ai: AI[m.ai] }))}">${ic('fold')}<span>${esc(t('{ai} now goes on from notes: {from} tokens became {to}.', { ai: AI[m.ai], from: k(m.from), to: k(m.to) }))}</span></p>`;
  // A review that ran by itself is one line: at work it stands in the line below, and then it says what came of it.
  if (m.r === 'you' && m.from?.look) return '';
  if (m.r === 'aside' && m.look) return eyes([m]);
  if (m.r === 'note') return `<p class="did soft step">${ic('back')}<span>${esc(tMsg(m.t).split('.')[0])}.</span></p>`;
  if (m.r === 'check') return `<details class="did chk"><summary class="soft">${ic(m.ok ? 'ok' : 'shut')}${esc(t(m.ok ? 'Check passed' : 'Check failed'))}: ${esc(tMsg(clip(m.t, 60)))}${ic('chev', 'chev')}</summary><pre class="diff out">${esc(m.out || t('It printed nothing.'))}</pre></details>`;
  if (m.r === 'you') { const { text: mine, list } = mention.split(m.t), pics = shots.mine(m), other = (m.files || []).filter(n => !pics || !shots.is(n)), long = mine.length > 1400 || mine.split('\n').length > 16; const re = recallable && !!redoing(); if (re) recallable = false; const from = m.from?.board || m.from?.job ? `<p class="from-th"><span class="soft">${ic('coord')} ${m.from.review ? (m.btw ? esc(t('Plait asks {ai} to review this', { ai: AI[m.from.review] || t('another AI') })) : esc(t('Review by {ai}, sent back by Plait', { ai: AI[m.from.review] || t('another AI') }))) : m.from.job ? esc(t('From {from}, {job}', { from: coord.fromChat(work()) ? t('the chat that asked') : t('the goal of this space'), job: m.from.job })) : esc(t('Reports, sent by Plait'))}</span></p>` : m.from ? `<p class="from-th ${esc(m.from.ai)}"><button class="b" data-a="thread" data-v="${esc(m.from.ref)}" title="${esc(t('Open this thread'))}">${ic(m.from.ai)}<span>${esc(t('From thread: {part}', { part: m.from.part }))}</span></button></p>` : ''; return `${from}<div class="msg you ${long ? 'long' : ''} ${re ? 'redo' : ''}" id="${id}"${long ? ' data-a="unfold"' : ''}>${esc(mine)}${mention.sent(list, !!mine)}${other.length ? `<small>${ic('file')}${other.map(esc).join(', ')}</small>` : ''}</div>${long ? longs.button(mine, id) : ''}${pics}${recallable ? `<div class="you-acts">${recallable ? `<button class="b recall" data-a="recall" title="${esc(t('Edit this message and send it again'))}">${ic('pen')}<span>${esc(t('Recall & edit'))}</span></button>` : ''}</div>` : ''}`; }
  if (m.r === 'again') return threads.back(m, id);
  if (m.r === 'jobs') return coord.frame(m);
  if (m.r === 'aside') return `<details class="aside ${m.ai}" ${m.live || m.by === 'you' ? 'open' : ''}><summary>${nm(m.ai)} <span class="soft">${m.part ? esc(m.part) : m.by === 'you' ? esc(t('answered on the side')) : esc(t('was asked by {ai}', { ai: AI[m.by] }))}</span>${ic('chev', 'chev')}</summary>${m.by === 'you' ? '' : `<p class="soft q">${esc(m.q)}</p>`}<div class="msg md ${m.live ? 'wait' : ''}" id="${id}">${md(m.t, { live: m.live, shown: m.shown })}</div>${m.error ? `<p class="soft">${esc(tMsg(m.error))}</p>` : ''}${m.wrote?.length ? `<small class="soft">${ic('file')}${esc(t('Changed {files}', { files: m.wrote.map(p => p.split(/[\\/]/).pop()).join(', ') }))}</small>` : ''}<p class="tok">${usageLine(m)}${m.live || !m.t ? '' : `<button class="b ico" data-a="copyMsg" data-v="${id}" aria-label="${esc(t('Copy'))}" title="${esc(t('Copy'))}">${ic('copy')}</button>`}</p></details>`;
  return `<div class="msg md ${ai} ${m.live ? 'wait' : ''}" id="${id}">${md(m.t, { live: m.live, shown: m.shown })}</div>${m.live ? '' : `<p class="tok">${usageLine(m)}${notes(m)}${m.cut ? `<span>${esc(t('Stopped early'))}</span>` : ''}<button class="b ico" data-a="copyMsg" data-v="${id}" aria-label="${esc(t('Copy'))}" title="${esc(t('Copy'))}">${ic('copy')}</button></p>`}`;
}
let seen = new WeakMap(); // drawn text of a finished message, kept while the message lives
// Steps in words: "Read 3 files, ran 2 commands".
const stepDetail = (x, d) => d.what || (d.kind === 'recall' && x.t ? clip(String(x.t).replace(/\s+/g, ' ').trim(), 140) : '');
function compactSteps(L) {
  const out = [];
  for (const x of L) {
    const d = doing(x), what = stepDetail(x, d), prev = out.at(-1);
    if (d.kind === 'recall' && prev?.d.kind === 'recall') {
      const merged = [...new Set([...prev.what.split(/,\s*/), ...what.split(/,\s*/)].filter(Boolean))];
      prev.what = clip(merged.join(', '), 140); prev.n++; continue;
    }
    if (prev && prev.d.kind === d.kind && prev.d.did === d.did && prev.what === what) { prev.n++; continue; }
    out.push({ x, d, what, n: 1 });
  }
  return out;
}
const about1 = (kind, what) => what ? `${kind === 'recall' ? ':' : ''} ${what}` : '';
const stepRow = ({ x, d, what, n }, alone) => { const path = ['read', 'write', 'look'].includes(d.kind) && x.t ? ` data-path="${esc(x.t)}" title="${esc(x.t)}"` : ''; return `<p class="step${alone === true ? ' did soft' : ''}"${path}>${ic(d.icon)}<span><b>${esc(d.did)}</b>${esc(about1(d.kind, what))}${n > 1 && !(what && d.kind === 'recall') ? ` ×${n}` : ''}</span></p>`; };
// The step at work stands in the line that says what happens now, and only there. Searches of the memory in a row are one step.
const atWork = L => { let i = L.length - 1; if (!L[i]?.name) return []; if (doing(L[i]).kind === 'recall') while (L[i - 1]?.name && doing(L[i - 1]).kind === 'recall') i--; return L.slice(i); };
const nowText = L => { const r = compactSteps(L).at(-1); return clip(`${r.d.now}${about1(r.d.kind, r.what)}`.trim(), 140); };
function stepsText(L) {
  const D = L.map(doing); if (D.length === 1) return clip(`${D[0].did} ${D[0].what}`.trim(), 90); const by = new Map; for (const d of D) by.set(d.kind, [...(by.get(d.kind) || []), d]);
  const say = (kind, L) => { const own = new Set(L.map(d => d.what)).size; return ({
    read: () => own === 1 ? t('Read 1 file') : t('Read {n} files', { n: own }),
    look: () => own === 1 ? t('Looked at 1 picture') : t('Looked at {n} pictures', { n: own }),
    write: () => own === 1 ? t('Changed 1 file') : t('Changed {n} files', { n: own }),
    watch: () => t('Checked on a command'), halt: () => t('Stopped a command'),
    run: () => L.length === 1 ? t('Ran 1 command') : t('Ran {n} commands', { n: L.length }),
    find: () => t('Searched the files'),
    web: () => t('Searched the web'),
    open: () => own === 1 ? t('Opened 1 web page') : t('Opened {n} web pages', { n: own }),
  }[kind] || (() => kind === 'other' ? (L.length === 1 ? t('Used 1 tool') : t('Used {n} tools', { n: L.length })) : L[0].did))(); };
  const T = [...by].map(([k, L]) => say(k, L)); return clip(T.map((s, i) => i ? s[0].toLowerCase() + s.slice(1) : s).join(', '), 110);
}
function body(s, si, skip = 0, lastYou = -1, atNow = []) {
  const h = [], th = s.m.some(m => m.th || m.r === 'again'), planned = s.m.some(m => m.r === 'plan'), jobs = s.m.some(m => m.r === 'jobs'), hide = m => m.kid || (th && ['run_agents', 'ask_ai', 'pass_on'].includes(toolKind(m.name))) || (planned && toolKind(m.name) === 'plan') || (jobs && toolKind(m.name) === 'board'); // the cards say it better
  for (let i = Math.max(0, skip); i < s.m.length; i++) {
    if (s.m[i].th) { const L = [], ids = [], reads = s.m[i].kind === 'read'; while (s.m[i]?.th && (s.m[i].kind === 'read') === reads) { ids.push(`m-${si}-${i}`); L.push(s.m[i++]); } i--; const kids = m => L.filter(x => x.up === m.ref), order = L.filter(m => !L.some(x => x.ref === m.up)).flatMap(function all(m) { return [m, ...kids(m).flatMap(all)]; }); h.push(threads.card(order, order.map(m => ids[L.indexOf(m)]))); continue; }
    if (s.m[i].look && s.m[i].r === 'aside') { const L = []; while (s.m[i]?.look && s.m[i].r === 'aside') L.push(s.m[i++]); i--; h.push(eyes(L)); continue; } // the reviews of one answer are one line
    const team = teams.run(s.m, i); if (team.length) { h.push(teams.frame(si, i, team.length)); i += team.length - 1; continue; } // a debate, a comparison or a review is one card
    if (s.m[i].r !== 'tool') { const m = s.m[i], id = `m-${si}-${i}`; let x = m.r === 'page' ? view.card(m, id) : m.r === 'you' ? undefined : seen.get(m); if (x === undefined) { x = message(m, s.ai, id, m.r === 'you' && i === lastYou); if (!m.live && m.r !== 'you') seen.set(m, x); } h.push(x); continue; }
    let t = []; while (s.m[i]?.r === 'tool') t.push(s.m[i++]); i--;
    // Steps that are over look the same each time, so they are worked out once. A changed step is a new object.
    const own = t[0], now = t.filter(m => atNow.includes(m)).length, old = seen.get(own), how = `${th}${planned}${jobs}${now}`; if (old?.how === how && old.L.length === t.length && old.L.every((m, k) => m === t[k])) { h.push(...old.out); continue; } const from = h.length, all = t, keep = () => seen.set(own, { L: all, how, out: h.slice(from) });
    const pics = shots.steps(t, s.ai); t = t.filter(m => !hide(m) && !atNow.includes(m)); if (!t.length) { if (pics) h.push(pics); keep(); continue; }
    const rows = compactSteps(t), label = stepsText(t);
    if (rows.length === 1 && rows[0].what.length <= 140) h.push(stepRow(rows[0], true)); // one kind of step is one line, with nothing to open
    else h.push(`<details class="did steps"><summary class="soft">${ic(doing(t.at(-1)).icon)}${esc(label)}${ic('chev', 'chev')}</summary>${rows.map(stepRow).join('')}</details>`);
    if (pics) h.push(pics); keep();
  }
  return h;
}
// What the AI does at this moment, in one line, with its thoughts below when it shows them. Kept out of sync(), because it changes all the time.
const thought = {};
const newest = w => w.segs.at(-1).m.findLast(m => !['plan', 'jobs'].includes(m.r) && !m.btw && !(m.r === 'aside' && !m.th) && m.r !== 'note');
const stepNow = w => { const m = newest(w), M = w.segs.at(-1).m; return m?.r === 'tool' ? atWork(M.slice(0, M.indexOf(m) + 1)) : []; };
// An AI that said what it had to say, and goes on by itself when a command it left running ends.
const waitsFor = (w, rest) => { const L = S.busy.includes(w.id) ? (S.procs || []).filter(p => p.work === w.id && !p.stays) : []; if (!L.length || !(rest ?? (w.full && !thought[w.id] && (m => m?.r === 'ai' && !m.live)(newest(w))))) return null; return { at: Math.min(...L.map(p => p.at)), say: L.length === 1 ? t('Waiting for “{what}”. You can write meanwhile.', { what: clip(L[0].cmd, 90) }) : t('Waiting for {n} commands. You can write meanwhile.', { n: L.length }) }; };
function nowOf(w) {
  const wait = waitsFor(w); if (wait) return { icon: 'clock', say: wait.say, t: '' };
  const eye = w.segs.at(-1).m.filter(m => m.r === 'aside' && m.look && m.live); if (eye.length) return { icon: 'eye', say: eye.length > 1 ? t('{ais} are reviewing this', { ais: eyeNames(eye) }) : t('{ai} is reviewing this', { ai: eyeNames(eye) }), t: '' };
  const m = newest(w), txt = thought[w.id] || '', D = w.segs.at(-1).m.at(-1);
  if (D?.debate && !D.debate.none) { const step = D.debate.step, live = w.segs.at(-1).m.some(x => x.debate && x.live); return { icon: 'who', say: step === 0 ? t('Working out the sides') : !live && step === 2 ? t('Judging the debate') : step === 1 ? (n => n > 2 ? t('{n} AIs are making their case', { n }) : t('Two AIs are making their case'))(new Set(w.segs.at(-1).m.slice(w.segs.at(-1).m.findLastIndex(x => x.debate?.step === 0)).filter(x => x.debate?.step === 1).map(x => x.debate.seat)).size) : t('They are answering each other'), t: live ? '' : txt }; }
  if (m?.r !== 'tool') { const O = threads.out(), n = O.length; if (n && O.every(x => x.kind === 'read')) return { icon: 'book', say: t('Small models are reading for it'), t: '' }; if (n) return { icon: 'who', say: n === 1 ? t('Waiting for one thread') : t('Waiting for {n} threads', { n }), t: '' }; if (m?.th) return { icon: 'pen', say: t('Putting the results together'), t: txt }; }
  if (txt) return { icon: 'spark', say: t('Thinking'), t: txt }; if (m?.r !== 'tool') return { icon: 'spark', say: t('Getting started'), t: '' };
  return { icon: doing(m).icon, say: nowText(stepNow(w)), t: '' };
}
function paintNow() {
  const el = $('now'), w = R.v === 'work' && work(); if (!el || !w) return; const x = nowOf(w), [icon, b, D] = el.children, m = $('main'), low = m.scrollHeight - m.scrollTop - m.clientHeight < 90;
  if (icon.dataset.i !== x.icon) { icon.dataset.i = x.icon; icon.innerHTML = ic(x.icon); } if (b.textContent !== x.say) b.textContent = x.say; D.hidden = !x.t;
  if (x.t) { const all = x.t.replace(/\*\*/g, '').trim(), last = clip(all.split(/\n{2,}/).at(-1), 260); D.querySelector('span').textContent = last; if (D.open) D.lastChild.textContent = all; } if (low) m.scrollTop = 1e7;
}
function thread(w) {
  const L = lanes(w.segs), x = v => 14 + v * 8;
  return w.segs.map((s, i) => {
    let h;
    if (i) {
      const ks = Object.keys(L[i]).sort((a, b) => (L[i][a] === 0) - (L[i][b] === 0));
      h = `<div class="cross ${s.ai} ${fresh && i === w.segs.length - 1 ? 'new' : ''}"><svg viewBox="0 0 44 72" aria-hidden="true">${ks.map(a => { const p = L[i - 1][a], q = L[i][a], wd = v => v ? 2 : 5; return ribbon(p === q ? [[0, x(p), wd(p)], [72, x(p), wd(p)]] : bend(0, 72, x(p), x(q), wd(p), wd(q)), { ai: a, down: true, cls: 'cross-p' }); }).join('')}</svg><p>${nm(s.ai)} <span class="soft">${esc(t('continued from {ai}', { ai: AI[w.segs[i - 1].ai] }))}</span></p></div>`;
    } else h = `<div class="cross"><span></span><p style="padding:8px 0">${nm(s.ai)} <span class="soft">${esc(t('started this'))}</span></p></div>`;
    return h + `<section class="seg" aria-label="${AI[s.ai]}"><div class="lane" aria-hidden="true"><svg>${Object.keys(L[i]).map(a => { const v = L[i][a] ? 2 : 5; return `<rect fill="var(--${a})" x="${x(L[i][a]) - v / 2}" width="${v}" height="100%"/>${i === w.segs.length - 1 ? `<circle fill="var(--${a})" cx="${x(L[i][a])}" cy="100%" r="${v / 2}"/>` : ''}`; }).join('')}</svg></div><div class="says"></div></section>`;
  });
}
// Under the last answer, when it is worth it: other AIs look for mistakes in it, as /review does.
function eyeOn(w) {
  if (w.job || w.chat) return ''; const M = w.segs.at(-1)?.m || [], all = w.segs.flatMap(s => s.m), at = all.findLastIndex(m => m.r === 'you' && !m.btw), you = all[at], L = all.slice(at + 1), a = L.findLast(m => m.r === 'ai' && m.t), lead = last(w);
  if (!a || a.live || !M.length || L.some(m => m.from?.look) || /^\/(review|compare|debate|council)\b/.test(you?.t || '') || !(a.t.length > 900 || L.some(m => m.r === 'page' || (m.r === 'files' && !m.undone)))) return '';
  const who = order().filter(x => x !== (a.ai || lead) && usable(x)).slice(0, 2); if (!who.length) return '';
  const names = who.map(x => AI[x]), list = names.length === 2 ? t('{a} and {b}', { a: names[0], b: names[1] }) : names[0];
  return `<div class="eyeon"><button class="b" data-a="eyeOn" title="${esc(t('{ais} look for mistakes, then {lead} checks what they found. It uses their plans.', { ais: list, lead: AI[lead] }))}">${ic('eye')}<span>${esc(t('Have it reviewed'))}</span>${who.map(x => `<span class="ai ${x}">${ic(x)}</span>`).join('')}</button></div>`;
}
const notes = m => m.note ? `<span>${esc(tMsg(m.note))}</span>` : '';
function askCard(a) {
  if (a.kind === 'auto') return autoCard(a);
  if (a.kind === 'connect') return connectCard(a);
  if (a.kind === 'team') {
    const head = a.jobs
      ? (a.tasks.length === 1
        ? (a.here ? t('{ai} suggests a job for this', { ai: AI[a.ai] }) : t('{ai} wants to start a job', { ai: AI[a.ai] }))
        : (a.here ? t('{ai} suggests {n} jobs for this', { ai: AI[a.ai], n: a.tasks.length }) : t('{ai} wants to start {n} jobs', { ai: AI[a.ai], n: a.tasks.length })))
      : (a.tasks.length === 1
        ? (a.here ? t('{ai} suggests opening a thread', { ai: AI[a.ai] }) : t('{ai} wants to open a thread', { ai: AI[a.ai] }))
        : (a.here ? t('{ai} suggests opening {n} threads', { ai: AI[a.ai], n: a.tasks.length }) : t('{ai} wants to open {n} threads', { ai: AI[a.ai], n: a.tasks.length })));
    const lead = a.here
      ? t('Each job runs in a chat of its own, with the same permissions as here, and uses the plan of its AI. The reports come back to this chat.')
      : t('Each one uses its own plan.');
    const more = a.here ? '' : a.jobs
      ? t('It runs in a chat of its own, with the same tools and permissions as any chat here.')
      : a.tasks.some(task => task.files?.length)
        ? t('They can write only the files shown, and run no commands.')
        : t('None of them can change your files.');
    const webs = x => BUILT.includes(x) || (S.settings.web !== 'off' && S.settings.custom.some(c => c.id === x && !c.kind)), canRead = !a.jobs && a.tasks.some(task => webs(task.ai))
      ? ' ' + t('{ais} can read this work’s folder and search the web.', { ais: [...new Set(a.tasks.map(task => task.ai).filter(webs))].map(x => AI[x]).join(', ') })
      : '';
    const startLabel = a.here ? (a.tasks.length === 1 ? t('Start this job') : t('Start these jobs')) : t('Start');
    return `<section class="hand ${a.ai}" aria-label="${esc(t('Permission'))}"><h2>${esc(head)}</h2><ul class="team">${a.tasks.map(task => `<li><details><summary>${task.any ? `<span class="soft">${ic('coord')} ${esc(t('Plait picks'))}</span>` : nm(task.ai)}<span>${esc(task.title)}<small>${[task.model ? esc(task.model) : task.level === 'light' ? esc(t('Small model')) : task.level === 'heavy' ? esc(t('Strong model')) : '', task.files?.length ? esc(t('writes {files}', { files: task.files.join(', ') })) : esc(t('only reads')), task.after?.length ? esc(t('after {jobs}', { jobs: task.after.join(', ') })) : '', task.review ? esc(t('then reviewed by another AI')) : ''].filter(Boolean).join(' · ')}</small></span>${ic('chev', 'chev')}</summary><p>${esc(task.brief)}</p></details></li>`).join('')}</ul><p class="soft">${esc([lead, more].filter(Boolean).join(' '))}${esc(canRead)}</p><div class="acts"><button class="b go" data-a="yes" data-v="${a.id}">${esc(startLabel)}</button>${a.canAlways ? `<button class="b up" data-a="always" data-v="${a.id}" title="${esc(t('For threads that only read'))}">${esc(t('Always in this chat'))}</button>` : ''}<button class="b" data-a="no" data-v="${a.id}">${esc(a.here ? t('Do it here') : a.jobs ? t('Not now') : t('Do it without them'))}</button></div></section>`;
  }
  if (a.kind === 'question') return `<form class="hand ${a.ai}" data-ask="${a.id}"><h2>${esc(t('{ai} has a question', { ai: AI[a.ai] }))}</h2>${a.questions.map((q, i) => `<fieldset data-q="${esc(q.id)}"><legend>${esc(q.text)}</legend>${q.options.map(o => `<label class="op"><input type="${q.many ? 'checkbox' : 'radio'}" name="q${i}" value="${esc(o.label)}"><span>${esc(o.label)}${o.note ? `<small>${esc(o.note)}</small>` : ''}</span></label>`).join('')}<input class="fld" name="own" placeholder="${esc(t('Or write your own answer'))}" aria-label="${esc(t('Your own answer'))}"></fieldset>`).join('')}<div class="acts"><button class="b go">${esc(t('Answer'))}</button><button type="button" class="b up" data-a="no" data-v="${a.id}">${esc(t('Skip'))}</button></div></form>`;
  const relay = a.kind === 'relay';
  const scopeLabel = relay
    ? t('Always ask {to} here', { to: AI[a.to] })
    : t((a.part && a.scope === 'tool' ? { tool: 'Allow this tool in this thread' } : a.repeats
      ? { files: 'Allow all file changes in this automation', work: 'Allow in this automation', tool: 'Allow this tool in this automation', hands: 'Allow all its steps in this automation', site: 'Allow this site in this automation' }
      : { files: 'Allow all file changes in this work', work: 'Allow in this work', tool: 'Allow this tool in this work', hands: 'Allow all its steps in this work', site: 'Allow this site in this work' })[a.scope] || (a.repeats ? 'Allow this exact action in this automation' : 'Allow this exact action in this work'));
  return `<section class="hand ${a.to || a.ai}" aria-label="${esc(t('Permission'))}"><h2>${relay ? esc(t('{ai} wants to ask {to}', { ai: AI[a.ai], to: AI[a.to] })) : esc(t('{ai} wants to use: {name}', { ai: AI[a.ai], name: tMsg(a.name) }))}</h2>${a.part ? `<p class="soft">${esc(t('Asked by the thread “{title}”', { title: a.part }))}</p>` : ''}${a.detail && a.detail !== a.full ? `<p class="soft">${esc(tMsg(a.detail))}</p>` : ''}${a.diff?.length ? `${a.diff.map(diffView).join('')}<details class="raw"><summary class="soft">${esc(t('Exactly what it sends'))}${ic('chev', 'chev')}</summary><pre>${esc(a.full)}</pre></details>` : `<pre>${esc(a.full)}</pre>`}${relay ? `<p class="soft">${esc(t('This text goes to {to} and uses that plan.', { to: AI[a.to] }))}</p>` : ''}<div class="acts"><button class="b go" data-a="yes" data-v="${a.id}" title="${esc(t('Allow once'))}" data-key="Alt Y">${esc(t('Allow once'))}</button>${a.canAlways ? `<button class="b up" data-a="always" data-v="${a.id}">${esc(scopeLabel)}</button>` : ''}<button class="b" data-a="no" data-v="${a.id}" title="${esc(t("Don't allow"))}" data-key="Alt N">${esc(t("Don't allow"))}</button></div></section>`;
}
// The card stays until you choose something, also once the limit is over. Then the AI that stopped is offered first.
const backAgain = w => !!w.limit && usable(w.limit.ai);
const lastModel = w => { const id = w.limit.model; return id ? info(w.limit.ai).models.find(m => m.id === id)?.name || String(id).replace(/^models\//, '') : ''; };
function limitCard(w) {
  const back = backAgain(w), used = lastModel(w) ? `<p class="soft">${esc(t('Model last used: {model}', { model: lastModel(w) }))}</p>` : '';
  const next = order().filter(a => a !== w.limit.ai && usable(a)), n = next.includes(pick.next) ? pick.next : next[0], rest = next.filter(a => a !== n);
  const selfB = w => w.limit.resets ? `<button class="b ${w.resume ? '' : 'up'}" data-a="later" aria-pressed="${!!w.resume}" title="${esc(t(w.resume ? 'Will continue by itself. Cancel' : 'Continue by itself then'))}">${ic('sync')}<span>${esc(t(w.resume ? 'Will continue by itself. Cancel' : 'Continue by itself then'))}</span></button>` : '';
  const said = w.limit.said ? `<details class="raw said"><summary class="soft">${esc(t('What {ai} answered', { ai: AI[w.limit.ai] }))}${ic('chev', 'chev')}</summary><pre>${esc(w.limit.said)}</pre></details>` : '';
  const open = rest => `<button class="b go" data-a="otherAi" aria-haspopup="true" aria-label="${esc(t('Choose another AI'))}" title="${esc(t('Choose another AI'))}">${rest.slice(0, 3).map(a => ic(a)).join('')}${ic('chev', 'chev')}</button>`;
  if (back && !next.includes(pick.next)) return `<section class="hand ${w.limit.ai}" aria-label="${esc(t('Continue with another AI'))}"><h2>${esc(t('{ai} had reached its limit. You can continue now.', { ai: AI[w.limit.ai] }))}</h2>${used}${said}<div class="acts one"><span class="split"><button class="b go" data-a="cont" data-v="${w.limit.ai}" title="${esc(t('Continue with {ai}', { ai: AI[w.limit.ai] }))}">${ic(w.limit.ai)}<span>${esc(t('Continue with {ai}', { ai: AI[w.limit.ai] }))}</span></button>${next.length ? open(next) : ''}</span><button class="b up" data-a="wait" title="${esc(t('Dismiss'))}"><span>${esc(t('Dismiss'))}</span></button></div></section>`;
  if (!n) return `<section class="hand"><h2>${esc(t('{ai} has reached its limit {until}', { ai: AI[w.limit.ai], until: until(w.limit) }))}</h2><p class="soft">${esc(t('No other AI is ready. Connect one in the sidebar, or wait.'))}</p>${used}${said}<div class="acts one">${selfB(w)}<button class="b up" data-a="wait" title="${esc(t('Wait'))}">${ic('clock')}<span>${esc(t('Wait'))}</span></button></div></section>`;
  return `<section class="hand ${n}" aria-label="${esc(t('Continue with another AI'))}"><h2>${esc(back ? t('Continue with {ai}', { ai: AI[n] }) : t('{ai} is out {until}. Continue with {next}?', { ai: AI[w.limit.ai], until: until(outUntil(w.limit.ai) || w.limit), next: AI[n] }))}</h2><p class="soft">${esc(n !== next[0] ? (tight(n) ? t('{n}% of its plan left', { n: tight(n).left }) : '') : tight(n) ? t('Next in your order, {n}% of its plan left. It can open the same files.', { n: tight(n).left }) : t('Next in your order. It can open the same files.'))}</p><textarea id="brief" aria-label="${esc(t('Brief for the next AI'))}"></textarea><p class="soft" id="briefN"></p>${used}${said}<div class="acts one"><span class="split"><button class="b go" data-a="cont" data-v="${n}" title="${esc(t('Continue with {ai}', { ai: AI[n] }))}">${ic(n)}<span>${esc(t('Continue with {ai}', { ai: AI[n] }))}</span></button>${back || rest.length ? open(back ? [w.limit.ai, ...rest] : rest) : ''}</span>${back ? `<button class="b up" data-a="wait" title="${esc(t('Dismiss'))}"><span>${esc(t('Dismiss'))}</span></button>` : `${selfB(w)}<button class="b up" data-a="wait" title="${esc(t('Wait for {ai}', { ai: AI[w.limit.ai] }))}">${ic('clock')}<span>${esc(t('Wait for {ai}', { ai: AI[w.limit.ai] }))}</span></button>`}</div></section>`;
}
async function fillBrief(w, ai) { const c = await plait.preview(w.id, ai); if (!$('brief')) return; $('brief').value = c.brief; $('briefN').textContent = c.older ? (c.count === 1 ? t('Sent with the last message and notes on {older} older ones, about {tokens} tokens.', { older: c.older, tokens: k(c.tokens) }) : t('Sent with the last {count} messages and notes on {older} older ones, about {tokens} tokens.', { count: c.count, older: c.older, tokens: k(c.tokens) })) : (c.count === 1 ? t('Sent with the last message, about {tokens} tokens.', { tokens: k(c.tokens) }) : t('Sent with the last {count} messages, about {tokens} tokens.', { count: c.count, tokens: k(c.tokens) })); }

/* ---------- pages ---------- */
let shell = '';
function draw(enter) {
  const seats = enter ? null : seatsNow(), typing = $('ask'); nav(); const m = $('main'), st = $('stage'), was = $('ask') && draw.page, at = $('ask')?.selectionStart, had = document.activeElement?.id === 'ask', y = m.scrollTop, low = m.scrollHeight - m.scrollTop - m.clientHeight < 90;
  const show = html => { if (enter) m.innerHTML = html; else blend(m, html); }; // news from a running chat changes only what it is about
  const oldBrief = !enter && $('brief')?.value, oldN = $('briefN')?.textContent;
  if (R.v === 'work' && !work()) R = { v: 'home' };
  if (R.v === 'vault' && !memory.has(space(R.id))) R = space(R.id) ? { v: 'space', id: R.id } : { v: 'home' };
  if (R.v !== 'work') { side.leave(); shell = ''; } memory.leave();
  if (R.v === 'home') {
    const L = all().filter(tidy).sort((x, y) => !!y.pin - !!x.pin).slice(0, 6), C = chats().slice(0, L.length > 3 ? 3 : 6);
    show(`<div class="home" data-k="home"><h1>${esc(t('What are you working on?'))}</h1>${comp(t('Ask anything, or type / for commands'))}${firstAIs(L.length)}${L.length ? `<div class="sec">${esc(t('Pick up where you left off'))}</div>${L.map(w => row(w)).join('')}` : ''}${S.settings.spaces.length || firstAIs(L.length) ? '' : `<div class="sec">${esc(t('Make your first space'))}</div><p class="soft">${esc(t('A space keeps one course or project together, whichever AI you use. You can change everything later.'))}</p><div class="acts">${[['Assignments', 'book', 145], ['Research', 'compass', 300], ['Coding', 'code', 255]].map(([n, i, h]) => `<button class="b up" data-a="first" data-v="${n}|${i}|${h}"><span class="sp" style="--h:${h};display:flex">${ic(i)}</span>${esc(t(n))}</button>`).join('')}</div>`}${C.length ? `<div class="sec">${esc(t('From your AI programs'))}</div>${C.map(w => row(w)).join('')}` : ''}</div>`);
  } else if (R.v === 'space') {
    const s = space(R.id), L = all().filter(w => (s ? w.sp === s.id && !coord.mine(w) : loose(w)) && tidy(w)); if ($('sab') && document.activeElement === $('sab') && !enter) return;
    show(`<div class="page parts" data-k="${esc(R.id)}"><div class="ph">${s ? `<svg class="i sp" style="--h:${s.h}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[s.icon]}"/></svg>` : ic('tray')}<h1>${s ? esc(s.name) : esc(t('Unfiled'))}</h1><div class="r"><button class="b" data-a="group" aria-haspopup="true">${esc(t('Group by {by}', { by: ({ label: t('label'), ai: t('AI'), due: t('due date'), none: t('nothing') })[S.settings.group] }))}${ic('chev', 'chev')}</button>${s ? `<button class="b up" data-a="editsp" data-v="${s.id}">${esc(t('Customize'))}</button><button class="b ico" data-a="spmore" aria-label="${esc(t('More'))}" title="${esc(t('More'))}" aria-haspopup="true">${ic('more')}</button>` : ''}</div></div>${s ? comp(t('Start something in {name}', { name: s.name })) + memory.peek(s) + coord.panel(s) + about(s) : ''}${L.length ? groups(L).map(([n, v]) => `${n ? sec(labelHead(n, v), v.length) : '<div style="height:24px"></div>'}${v.map(w => row(w)).join('')}`).join('') : s && coord.jobs(s.id).length ? '' : `<p class="empty">${esc(t('Nothing here yet. Write your first message above and it will be kept in this space.'))}</p>`}</div>`);
  } else if (R.v === 'chats') {
    const L = [...chats(), ...all().filter(w => w.web && !space(w.sp))].filter(w => !from || w.segs[0].ai === from).sort((x, y) => y.at - x.at), days = new Map; L.slice(0, many).forEach(w => days.set(when(w.at), [...(days.get(when(w.at)) || []), w]));
    m.innerHTML = `<div class="page parts ${from}"><div class="ph">${ic('sync')}<h1>${esc(t('Synced chats'))}</h1><div class="r"><button class="b up" data-a="syncset">${esc(t('Sync settings'))}</button></div></div><p class="soft lead">${esc(t('Chats from the AI programs on this computer, kept up to date while Plait runs. Drag one onto a space to keep it there.'))}</p>${webChats.page()}
    <div class="seg3" role="group" aria-label="${esc(t('AI'))}"><button class="b" data-a="from" data-v="" aria-pressed="${!from}">${esc(t('All'))}</button>${BUILT.filter(a => S.chats[a].length || L.some(w => w.segs[0].ai === a)).map(a => `<button class="b" data-a="from" data-v="${a}" aria-pressed="${from === a}">${nm(a)}</button>`).join('')}</div>
    ${[...days].map(([d, v]) => `${sec(d, v.length)}${v.map(w => row(w)).join('')}`).join('') || ''}${L.length > many ? `<div class="acts"><button class="b up" data-a="moreChats">${esc(t('Show older chats'))}</button></div>` : ''}</div>`;
  } else if (R.v === 'bin') {
    const L = [...(S.bin || [])].sort((a, b) => (b.deleted || 0) - (a.deleted || 0)), days = new Map;
    L.forEach(w => { const d = when(w.deleted || w.at || w.created); days.set(d, [...(days.get(d) || []), w]); });
    const item = w => `<div class="row bin-row" data-v="${esc(w.id)}"><span><strong>${esc(w.t)}</strong><small>${esc(space(w.sp)?.name || (w.web ? t('Synced chats') : t('Unfiled')))}</small></span>${w.segs?.length ? cord(w) : ''}<div class="bin-acts"><button class="b up" data-a="restore" data-v="${esc(w.id)}">${esc(t('Restore'))}</button><button class="b ico" data-a="purge" data-v="${esc(w.id)}" aria-label="${esc(t('Delete permanently'))}" title="${esc(t('Delete permanently'))}">${ic('bin')}</button></div></div>`;
    m.innerHTML = `<div class="page parts"><div class="ph">${ic('bin')}<h1>${esc(t('Deleted chats'))}</h1>${L.length ? `<div class="r"><button class="b" data-a="purgeAll">${esc(t('Delete all'))}</button></div>` : ''}</div><p class="soft lead">${esc(t('Restore a chat, or delete it for good. Files the AIs made stay in their folder.'))}</p>
    ${[...days].map(([d, v]) => `${sec(d, v.length)}${v.map(item).join('')}`).join('') || `<p class="empty">${esc(t('No deleted chats.'))}</p>`}</div>`;
  } else if (R.v === 'vault') memory.page(m);
  else if (R.v === 'tools') toolsPage(m);
  else if (R.v === 'autos') autosPage(m, enter);
  else if (R.v === 'settings') settingsPage(m);
  else if (R.v === 'now') nowPage.page(m);
  else if (R.v === 'usage') usagePage.page(m);
  else {
    const w = work(), s = space(w.sp), asks = S.asks.filter(a => a.work === w.id), busy = S.busy.includes(w.id), live = w.segs.at(-1).m.some(x => x.live && x.r === 'ai'), total = spent(w);
    const top = `<button class="b ico back" data-a="space" data-v="${s ? s.id : ''}" aria-label="${esc(s ? t('Back to {name}', { name: s.name }) : t('Back to Unfiled'))}">${ic('back')}</button><h1>${esc(w.t)}</h1>${total ? `<span class="soft t" title="${esc(t('Tokens used by this work, in and out, without cached text'))}">${esc(t('{n} tokens', { n: k(total) }))}</span>` : ''}<div class="r"><button class="b t" data-a="move" aria-haspopup="true">${spIcon(s)}${s ? esc(s.name) : esc(t('Unfiled'))}</button><button class="b t" data-a="label" aria-haspopup="true">${ic('tag')}${esc(w.label || t('Add label'))}</button>${side.button()}<button class="b ico" data-a="more" aria-label="${esc(t('More'))}" title="${esc(t('More'))}" aria-haspopup="true">${ic('more')}</button></div>`, out = w.limit && !busy && !redoing(), dock = !out || backAgain(w), key = w.id + dock;
    if (enter || shell !== key) { shell = key; m.innerHTML = `<div class="col"><div class="top"></div><div class="talk"></div>${dock ? `<div class="dock">${comp(t('Reply, or switch AI and keep going'))}</div>` : ''}</div>`; }
    const talk = m.querySelector('.talk'); sync(m.querySelector('.top'), [top]);
    sync(talk, [...thread(w), `${busy && !live && !asks.length ? `<div class="now ${last(w)}" id="now" role="status"><i></i><b></b><details hidden><summary data-hide="${esc(t('Hide its thoughts'))}"><span></span></summary><div></div></details></div>` : ''}`, ...asks.map(askCard), `${w.error ? `<section class="hand"><h2>${esc(t(cutOff(w) ? 'The answer is not finished' : 'That did not work'))}</h2><p class="soft">${esc(tMsg(w.error))}</p><div class="acts"><button class="b up" data-a="retry">${esc(t(cutOff(w) ? 'Continue' : 'Try again'))}</button><button class="b" data-a="clearErr">${esc(t('Dismiss'))}</button></div></section>` : ''}`, out ? limitCard(w) : '', !busy && !out && !w.error && !asks.length ? eyeOn(w) : '', queueCard(w, busy)]);
    const says = talk.querySelectorAll('.says'); let skip = enter && !jump ? w.segs.reduce((n, s) => n + s.m.length, 0) - 30 : 0; const early = skip > 0; // the last screens first, the rest once they are on screen
    let lySeg = -1, lyIdx = -1;
    if (!w.chat) for (let i = w.segs.length - 1; i >= 0; i--) { const j = w.segs[i].m.findLastIndex(m => m.r === 'you' && !m.btw); if (j >= 0) { lySeg = i; lyIdx = j; break; } }
    const atNow = $('now') && !thought[w.id] ? stepNow(w) : [];
    w.segs.forEach((s, i) => { bunches(says[i], body(s, i, skip, i === lySeg ? lyIdx : -1, atNow)); skip -= s.m.length; }); coord.fill(); teams.paint(); // after the messages are there, because the frames for jobs are in them
    if (early) requestIdleCallback(() => { if (R.v !== 'work' || R.id !== w.id) return; const up = m.scrollHeight - m.scrollTop, end = up - m.clientHeight < 90; draw(); if (end) toEnd(m); else m.scrollTop = m.scrollHeight - up; }, { timeout: 500 });
    if (!early) sizeBunches(m); longs.keep(); threads.paint(); paintNow(); side.draw(); if (oldBrief && oldN && $('briefN') && !$('briefN').textContent) $('briefN').textContent = oldN; if (out && !oldBrief && $('brief')) fillBrief(w, pick.next || document.querySelector('[data-a=cont]')?.dataset.v || w.limit.ai);
  }
  const box = $('ask'); if (box && (was !== page() || !box.value)) box.value = draft().t; draw.page = page();
  if (enter) { unfind(); $('slash').classList.remove('open'); m.firstElementChild.classList.add('in'); if (R.v !== 'work') { toEnd.now = null; m.scrollTop = 0; } else { toEnd(m); $('ask')?.focus({ preventScroll: true }); } }
  else { m.scrollTop = low && R.v === 'work' ? 1e7 : y; if (box && had && was === page() && (box !== typing || document.activeElement !== box)) { box.focus({ preventScroll: true }); box.setSelectionRange(at, at); } if (oldBrief && $('brief')) $('brief').value = oldBrief; }
  if (seats) settle(seats); fresh = false; paint(); view.draw(); inFront(); if (enter && jump) requestAnimationFrame(() => requestAnimationFrame(land));
}
const kindOf = a => S.settings.custom.find(c => c.id === a)?.kind;
const connectText = a => { const s = info(a).state; if (kindOf(a) && s === 'missing') return t('OpenCode is not on this computer yet. Plait can install it for you, without an account.'); if (!BUILT.includes(a) && s !== 'error') return s === 'signin' ? t('Needs a key. Open Settings, choose this AI and press Edit.') : ''; return s === 'missing' ? t('{cli} is not on this computer yet. Plait uses it to reach {ai}, and can install it for you.', { cli: ({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity CLI' })[a], ai: AI[a] }) : s === 'signin' ? t('Sign in with your {provider} account in your browser. Plait never sees your password.', { provider: ({ claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Google' })[a] }) : s === 'error' ? esc(clip(tMsg(info(a).error) || t('Something went wrong.'), 260)) : ''; };

/* ---------- record ---------- */
function statement(w) {
  return `${t('AI use in "{title}"', { title: w.t })}\n\n` + w.segs.map(s => { const y = s.m.filter(m => m.r === 'you'), mod = s.m.find(m => m.model)?.model; return `${AI[s.ai]}${mod ? ` (${mod})` : ''}, ${new Date(s.m[0].at).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}. ${t('I asked: {questions}', { questions: y.map(m => `"${clip(m.t, 160)}"`).join('; ') })}` + s.m.filter(m => m.r === 'aside').map(m => `\n${t('{ai} was also asked on the side.', { ai: AI[m.ai] })}`).join(''); }).join('\n\n') + `\n\n${t('What I checked and changed: [write this yourself]')}`;
}
/* ---------- what the message box asks for ---------- */
const askBox = {
  known: n => plaitCmds().some(([x]) => x === n.toLowerCase()) || info(plan().ai).commands.some(c => c.name === n),
  openLink: url => view.web(url), note: text => toast(tMsg(text)), enterSends: () => S.settings.enter !== 'ctrl',
  async onLongPaste(x) { const d = draft(); d.f.push(await plait.keepPaste(x)); d.at = Date.now(); storeDrafts(); paint(); },
  look(p, f) { if (!f?.image) return false; const L = [...document.querySelectorAll('#clips .leaf.pic')].map(e => ({ src: e.querySelector('img').src, n: e.querySelector('b').textContent, el: e })); shots.show(L, Math.max(0, L.findIndex(x => x.src === f.image))); return true; },
  peek: p => plait.peekPaste(p), read: p => plait.readPaste(p), drop: p => { const d = draft(); d.f = d.f.filter(f => f !== p); storeDrafts(); paint(); },
};

// What you sent while an AI works. It reads a plain message at its next step. The rest waits until the answer is done.
const queueCard = (w, busy) => {
  const L = (w.queue || []).map((q, i) => [q, i]), now = L.filter(([q]) => busy && q.now), rest = L.filter(([q]) => !busy || !q.now);
  const part = (title, L, item) => L.length ? `<p class="soft">${title}</p>${L.map(item).join('')}` : '';
  return L.length ? `<section class="queue" aria-label="${esc(t('Waiting to be read'))}">${part(esc(now.length && now[0][0].ai === 'gemini' && S.asks.some(a => a.work === w.id) ? t('{ai} reads this after your answer', { ai: AI[now[0]?.[0].ai] }) : t('{ai} reads this at its next step', { ai: AI[now[0]?.[0].ai] })), now, ([q]) => `<div>${longs.line(mention.brief(q.text))}<button class="b ico" data-a="backNow" data-v="${q.id}" aria-label="${esc(t('Take back and edit'))}" title="${esc(t('Take back and edit'))}">${ic('pen')}</button><button class="b ico" data-a="dropNow" data-v="${q.id}" aria-label="${esc(t('Take back'))}" title="${esc(t('Take back'))}">${ic('shut')}</button></div>`)}${part(esc(busy ? t('Next, when this answer is done') : t('Waiting')), rest, ([q, i]) => `<div>${longs.line(mention.brief(q.text))}${busy ? '' : `<button class="b up" data-a="unwait" data-v="${i}">${esc(t('Send now'))}</button>`}<button class="b ico" data-a="editQueue" data-v="${i}" aria-label="${esc(t('Recall and edit'))}" title="${esc(t('Recall and edit'))}">${ic('pen')}</button><button class="b ico" data-a="unqueue" data-v="${i}" aria-label="${esc(t('Remove'))}" title="${esc(t('Remove'))}">${ic('shut')}</button></div>`)}</section>` : '';
};

/* ---------- slash menu ---------- */
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, '-').replace(/^-|-$/g, ''); // the same rule as src/lib.js
const plaitCmds = () => [...allSkills().map(s => [s.name, tMsg(s.about)]), ['btw', t('Ask something quick on the side, even while an AI is working')], ['compact', t('Let the AI go on from short notes, when a chat has grown long')], ...order().filter(a => ['ready', 'checking'].includes(info(a).state)).map(a => ['ask ' + slug(AI[a]), t('Ask {ai} on the side', { ai: AI[a] })])];
let hot = 0;
function slash() {
  const ta = $('ask'), box = $('slash'), k = ta && ta.selectionStart === ta.selectionEnd && composer.token(ta.value, ta.selectionStart), m = k ? [0, k.mark, k.q] : ta && ta.value.match(/^([/@])([^\n]*)$/); slash.at = k || null; const first = !k?.from; if (!m || document.activeElement !== ta) return box.classList.remove('open');
  const q = m[2].toLowerCase(), ai = plan().ai;
  const own = plaitCmds().filter(([n]) => first || m[1] === '@' || !n.startsWith('ask ')).filter(([n]) => m[1] === '@' ? n.startsWith('ask ' + q) : n.startsWith(q)).map(([n, d]) => ({ v: m[1] === '@' ? '@' + n.slice(4) : '/' + n, d, own: 1 }));
  const its = m[1] === '@' || q.includes(' ') ? [] : info(ai).commands.filter(c => c.name !== 'compact' && c.name.toLowerCase().includes(q)).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 40).map(c => ({ v: '/' + c.name, d: c.about }));
  const L = [...own, ...its]; if (!L.length || (!k && L.some(x => ta.value.startsWith(x.v + ' ')))) return box.classList.remove('open');
  hot = Math.min(hot, L.length - 1); const head = i => i === 0 && own.length ? `<p class="lbl">${esc(t('Plait, across your AIs'))}</p>` : i === own.length ? `<p class="lbl">${esc(t('{ai} skills and commands', { ai: AI[ai] }))}</p>` : '';
  box.innerHTML = L.map((x, i) => `${head(i)}<button class="op ${i === hot ? 'hot' : ''}" id="s${i}" role="option" aria-selected="${i === hot}" tabindex="-1" data-s="${esc(x.v)}"><span>${esc(x.v)}<small>${esc(tMsg(clip(x.d, 110)))}</small></span></button>`).join('');
  const r = document.querySelector('.comp').getBoundingClientRect(), up = r.top > innerHeight - r.bottom; box.style.left = r.left + 'px'; box.style.width = r.width + 'px'; box.style.top = up ? 'auto' : r.bottom + 6 + 'px'; box.style.bottom = up ? innerHeight - r.top + 6 + 'px' : 'auto'; box.style.maxHeight = Math.min(340, (up ? r.top : innerHeight - r.bottom) - 50) + 'px';
  box.classList.add('open'); ta.setAttribute('aria-activedescendant', 's' + hot); $('s' + hot)?.scrollIntoView({ block: 'nearest' });
}
function choose(v) { const t = $('ask'), k = slash.at; t.focus(); if (k) { const gap = t.value[k.to] === ' '; t.put(v + (gap ? '' : ' '), 'type', k.from, k.to); if (gap) t.setSelectionRange(k.from + v.length + 1, k.from + v.length + 1); } else t.value = v + ' '; $('slash').classList.remove('open'); paint(); }

/* ---------- actions ---------- */
// An answer that broke off can go on from where it stopped.
const cutOff = w => { const m = w.segs.at(-1)?.m.findLast(m => m.r === 'ai' || (m.r === 'you' && !m.btw)); return m?.r === 'ai' && !!m.cut; };
const sending = new Set();
async function send() {
  const key = page(); if (sending.has(key)) return;
  if (/^\/compact$/i.test(draft().t.trim())) { drafts[key] = { t: '', f: draft().f, q: draft().q }; storeDrafts(); $('ask').value = ''; $('slash').classList.remove('open'); paint(); return R.v === 'work' ? act.ctxNow() : toast(t('There is no chat to compact here yet.')); }
  const p = plan(), re = redoing(), busy = !re && R.v === 'work' && S.busy.includes(R.id);
  const q = draft().q || [], text = mention.join(p.t, q); if (!text.trim() && !draft().f.length) return busy ? plait.stop(R.id) : undefined;
  const wid = R.v === 'work' ? R.id : undefined, from = wid ? last(work()) : null, files = [...draft().f], was = { t: p.t, f: files, q, ...(re && { redo: re }), at: Date.now() }, next = re ? { t: re.t || '', f: [...(re.f || [])], q: re.q, at: Date.now() } : { t: '', f: [] };
  const put = d => { drafts[key] = { ...d, f: [...d.f] }; storeDrafts(); if ($('ask') && page() === key) $('ask').value = d.t; paint(); };
  // Restore after a failed send only if the user has not typed or attached something new meanwhile.
  const back = () => { const d = drafts[key] || { t: '', f: [] }, cur = page() === key && $('ask') ? $('ask').value : d.t; if (cur === next.t && (d.q?.length || 0) === (next.q?.length || 0) && d.f.length === next.f.length && d.f.every((f, i) => f === next.f[i])) put(was); };
  sending.add(key); $('slash').classList.remove('open'); if (!busy) document.querySelector('.send')?.classList.add('fly'); put(next);
  try {
    if (busy) { await plait.send({ id: wid, ai: p.ai, text, files }); dropAi(wid); if (page() === key) { draw(); $('main').scrollTop = 1e7; } return; }
    const id = await plait.send({ id: wid, sp: p.sp?.id || '', ai: p.ai, text, files, redo: re?.at });
    dropAi(id); if (wid && wid !== id) dropAi(wid);
    pick = {}; if (!works.get(id)?.full) return act.work(id); fresh = from && from !== last(works.get(id)); R = { v: 'work', id }; draw(!from); $('main').scrollTop = 1e7; $('ask')?.focus();
  } catch (e) { back(); oops(e); if (!busy) document.querySelector('.send')?.classList.remove('fly'); } finally { sending.delete(key); }
}
// The icons have a page of their own in the same window, so the window stays small however many there are.
const iconGrid = (q, now) => { const f = q.toLowerCase().trim(), hit = (k, g) => !f || [k, iconName(k), g, t(g)].some(x => x.toLowerCase().includes(f)); return Object.entries(ICONS).map(([g, L]) => { const on = L.filter(k => hit(k, g)); return on.length ? `<div class="lbl">${esc(t(g))}</div><div class="grid">${on.map(k => `<button class="b ico" data-p="i:${k}" aria-label="${esc(iconName(k))}" title="${esc(iconName(k))}" aria-pressed="${now === k}">${ic(k)}</button>`).join('')}</div>` : ''; }).join('') || `<p class="soft none">${esc(t('No icon with that name'))}</p>`; };
const iconPage = s => `<div class="sphd"><button class="b ico" data-p="back" aria-label="${esc(t('Back'))}" title="${esc(t('Back'))}">${ic('back')}</button><input class="fld" id="icq" maxlength="30" placeholder="${esc(t('Find an icon'))}" aria-label="${esc(t('Find an icon'))}"></div><div class="icons sp" id="icl" style="--h:${s.h}">${iconGrid('', s.icon)}</div>`;
function editor(id) {
  const s = space(id), L = S.settings.spaces, i = L.indexOf(s);
  return `<div class="sphd"><button class="b ico" data-p="icons" aria-label="${esc(t('Change the icon'))}" title="${esc(t('Change the icon'))}">${spIcon(s)}</button><input class="fld" id="spn" maxlength="40" value="${esc(s.name)}" aria-label="${esc(t('Name'))}"></div><label class="lbl" for="sph">${esc(t('Colour'))}</label><input class="rng" id="sph" type="range" min="0" max="359" value="${s.h}" style="--h:${s.h}"><div class="lbl">${esc(t('Start with'))}</div><div class="seg3">${order().map(a => `<button class="b" data-p="a:${a}" aria-pressed="${s.ai === a}">${nm(a)}</button>`).join('')}</div><div class="lbl">${esc(t('Folder the AIs work in'))}</div><button class="op" data-p="f" title="${esc(s.folder || '')}">${ic('tray')}<span>${esc(s.folder ? s.folder.split(/[\\/]/).slice(-2).join(' / ') : 'Documents / Plait')}<small>${esc(t('Choose another folder'))}</small></span></button><div style="display:flex;margin-top:8px"><button class="b ico" data-p="u" aria-label="${esc(t('Move up'))}" ${i ? '' : 'disabled'}>${ic('up')}</button><button class="b ico" data-p="d" aria-label="${esc(t('Move down'))}" ${i < L.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button class="b" data-p="x" style="margin-left:auto">${ic('bin')}${esc(t('Remove'))}</button></div>`;
}
function openEditor(id) {
  const find = () => { const L = [...document.querySelectorAll(`[data-a=editsp][data-v="${id}"]`)]; return L.find(x => x.offsetWidth) || L[0]; }, el = find(); if (!el) return;
  const bind = () => { $('spn').oninput = e => { space(id).name = e.target.value.trim() || t('Untitled'); saveSettings(); draw(); pop.anchor = find(); };
    // While the bead moves only the colour changes; the page is drawn again when it is let go.
    $('sph').oninput = e => { const h = space(id).h = +e.target.value; for (const x of [e.target, ...document.querySelectorAll(`#pop .sp,#spaces li[data-id="${id}"] .sp,.page[data-k="${id}"] .ph .sp`)]) x.style.setProperty('--h', h); };
    $('sph').onchange = () => { saveSettings(); draw(); pop.anchor = find(); };
  };
  // Another page in the same window. It moves up when it would reach below the edge.
  const show = (html, on) => { const p = $('pop'); p.innerHTML = html; const low = p.offsetTop + p.offsetHeight + 8 - innerHeight; if (low > 0) p.style.top = Math.max(8, p.offsetTop - low) + 'px'; p.querySelector(on)?.focus({ preventScroll: true }); };
  const main = on => { show(editor(id), on); bind(); };
  const fn = async v => {
    const L = S.settings.spaces, s = space(id), i = L.indexOf(s), x = v.slice(2);
    if (v === 'icons') { show(iconPage(s), '#icq'); $('icl').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' }); $('icq').oninput = e => { $('icl').innerHTML = iconGrid(e.target.value, s.icon); $('icl').scrollTop = 0; }; $('icq').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) $('icl').querySelector('button')?.click(); }; return; }
    if (v === 'back') return main('[data-p=icons]');
    if (v === 'x') { L.splice(i, 1); shut(); if (R.v === 'space' && R.id === id) R = { v: 'home' }; saveSettings(); draw(); return toast(t('{name} removed. Its work and files are kept.', { name: s.name }), () => { L.splice(i, 0, s); saveSettings(); draw(); }); }
    if (v === 'f') { const f = await plait.pickFolder(); if (!f) return; s.folder = f; } else if (v[0] === 'i') s.icon = x; else if (v[0] === 'a') s.ai = x; else { L.splice(i, 1); L.splice(i + (v === 'u' ? -1 : 1), 0, s); }
    saveSettings(); draw(); if (!$('pop').classList.contains('open')) return; main(v[0] === 'i' ? '[data-p=icons]' : `[data-p="${v}"]:not(:disabled)`); pop.anchor = find();
  };
  pop(el, editor(id), fn); if ($('spn')) { bind(); $('spn').select(); }
}
// Renames a label everywhere, or deletes it when there is no new name. A name that exists already joins the two. Undo touches only the chats that had it.
async function relabel(name, to) {
  if (to === name) return; const was = S.settings.labels, i = was.indexOf(name), joins = was.includes(to), had = all().filter(w => w.label === name).map(w => w.id), put = label => Promise.all(had.map(id => plait.edit(id, { label }))).catch(oops);
  S.settings.labels = was.flatMap(l => l !== name ? [l] : to && !joins ? [to] : []); if (to && !joins && i < 0) S.settings.labels.push(to);
  saveSettings(); await put(to); const n = had.length, x = { name, to, n };
  toast(joins ? t('Label {name} is now part of {to}.', x) : to ? t('Label {name} is now {to}.', x) : n === 1 ? t('Label {name} deleted. 1 chat had it.', x) : n ? t('Label {name} deleted. {n} chats had it.', x) : t('Label {name} deleted.', x), () => {
    const now = S.settings.labels.filter(l => l !== name && (joins || l !== to)); if (i >= 0) now.splice(i, 0, name); S.settings.labels = now; saveSettings(); put(name);
  });
}
const addSpace = (name, icon, h) => { const s = { id: crypto.randomUUID(), name, icon, h, ai: order()[0] || 'claude' }; S.settings.spaces.push(s); saveSettings(); return s.id; };

// Changing a synced chat keeps it in Plait, which gives it a new id.
const change = (id, x) => plait.edit(id, x).then(n => { if (n !== id && R.id === id) act.work(n); }).catch(oops);
// What is left of one plan, in the sidebar. It stays open and changes in place while Plait asks again.
const asking = new Set(), usageOpen = v => $('pop').classList.contains('open') && !!$('pop').querySelector(`[data-use="${v}"]`);
function usageCard(v) {
  const x = info(v), sp = S.spent[v] || { in: 0, cached: 0, out: 0 }, first = S.settings.order[0] === v, busy = asking.has(v), at = x.read || x.at;
  const note = [x.windows.length ? t('Your plan reports a percentage, not a token count.') : '', busy ? t('Checking…') : at ? t('Checked {time}.', { time: clock(at) }) : ''].filter(Boolean).join(' ');
  return `<div class="use ${v}" data-use="${v}" aria-busy="${busy}"><p>${nm(v)}</p>${connectText(v) ? `<p class="soft">${connectText(v)}</p>` : ''}${x.windows.map(w => `<div class="win"><span>${esc(tMsg(w.name))}</span><b>${esc(t('{n}% left', { n: w.left }))}</b><i><b style="width:${w.left}%"></b></i><small class="soft">${w.resets ? esc(t('Resets {time}', { time: clock(w.resets) })) : ''}</small></div>`).join('')}<div class="win"><span>${esc(t('Tokens today, through Plait'))}</span><b>${used(sp).toLocaleString(locale())}</b><small class="soft">${esc(t('{inn} in, {out} out, plus {cached} cached', { inn: (sp.in - sp.cached).toLocaleString(locale()), out: sp.out.toLocaleString(locale()), cached: sp.cached.toLocaleString(locale()) }))}</small></div><p class="soft" role="status" style="font-size:13.5px">${esc(note)}</p></div>${joinBtn(v) ? `<div class="acts" style="padding:4px 8px 8px">${joinBtn(v)}</div>` : ''}${op('again', ic('clock'), esc(busy ? t('Checking…') : t('Check again')))}${first ? '' : op('first', ic('up'), esc(t('Use before the others')))}`;
}
function usageDraw(v) { if (!usageOpen(v)) return; const p = $('pop'), had = p.contains(document.activeElement) && document.activeElement.dataset.p; p.innerHTML = usageCard(v); if (had) p.querySelector(`[data-p="${had}"]`)?.focus({ preventScroll: true }); }
async function lookAgain(v) { if (asking.has(v)) return; asking.add(v); usageDraw(v); try { await plait.look(v); } catch (e) { oops(e); } finally { asking.delete(v); usageDraw(v); } }
const act = {
  home() { const sp = R.v === 'space' ? R.id : R.v === 'work' ? work()?.sp : ''; for (const d of document.querySelectorAll('dialog[open]')) d.close(); pick = space(sp) ? { sp } : {}; R = { v: 'home' }; draw(1); $('ask').focus(); }, find() { $('q').value = ''; hits(); $('find').showModal(); },
  space(v) { pick = {}; R = { v: 'space', id: v }; draw(1); if (memory.has(space(v))) memory.load(v, true); }, work(v, el) { pick = {}; const q = el?.closest?.('#hits') && spots[v]; jump = q ? { id: v, ...q, q: $('q').value.toLowerCase().trim() } : null; if ($('find').open) $('find').close(); opened(null); want = v; return plait.open(v).catch(oops); },
  fold(v) { if (unfolded.delete(v)) justOpened = ''; else { unfolded.add(v); justOpened = v; } try { localStorage.unfolded = JSON.stringify([...unfolded]); } catch { /* only a preference */ } nav(); justOpened = ''; document.querySelector(`[data-a=fold][data-v="${v}"]`)?.focus({ preventScroll: true }); },
  tools() { R = { v: 'tools' }; draw(1); }, refresh(v) { plait.refresh(v); },
  chats() { from = ''; many = 60; R = { v: 'chats' }; draw(1); }, from(v) { from = v; many = 60; draw(); }, moreChats() { many += 100; draw(); }, syncset() { act.settings(); act.jump('sync'); },
  bin() { R = { v: 'bin' }; draw(1); },
  slim() { S.settings.slim = !S.settings.slim; saveSettings(); document.body.classList.toggle('slim', S.settings.slim || narrow.matches); },
  settings() { R = { v: 'settings' }; draw(1); }, toolsof(v) { tab = v; act.tools(); },
  async attach() { const d = draft(); d.f.push(...await plait.pickFiles()); paint(); $('ask')?.focus(); }, unclip(v) { draft().f.splice(+v, 1); paint(); }, unmention(v) { draft().q.splice(+v, 1); storeDrafts(); paint(); $('ask')?.focus({ preventScroll: true }); },
  cmds() { const t = $('ask'); t.focus(); const at = t.selectionStart; if (!composer.token(t.value, at)) t.put((at && !/\s/.test(t.value[at - 1]) ? ' ' : '') + '/'); hot = 0; slash(); paint(); },
  thread(v) { view.thread(R.id, v); },
  ai(v, el) {
    const c = plan().ai, note = a => { const l = outUntil(a), w = tight(a); return info(a).state === 'signin' ? t('Sign in first') : info(a).state === 'missing' ? t('Not installed') : info(a).state === 'error' ? t('Did not answer the last check') : l ? t('Out {until}', { until: until(l) }) : w ? t('{n}% left, {tokens} tokens today', { n: w.left, tokens: k(todayTokens(a)) }) : t('{tokens} tokens today', { tokens: k(todayTokens(a)) }); };
    pop(el, order().map(a => op(a, `<span class="ai ${a}">${ic(a)}</span>`, AI[a], esc(note(a)), a === c)).join('') + (info(c).models.length ? `<label class="lbl" for="mdl">${esc(t('{ai} model', { ai: AI[c] }))}</label><select class="fld" id="mdl"><button><selectedcontent></selectedcontent></button><div class="ops">${modelOps(c)}</div></select>` : ''), x => { pick.ai = x; if (R.v === 'work') x === last(work()) ? dropAi(R.id) : keepAi(R.id, x); shut(); paint(); $('ask').focus(); });
    if ($('mdl')) $('mdl').onchange = e => { S.settings.models[c] = e.target.value; saveSettings(); };
  },
  sp(v, el) { const c = plan().sp?.id; pop(el, S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === c)).join('') + op('', spIcon(), esc(t('Unfiled')), '', !c), x => { pick.sp = x; shut(); paint(); $('ask').focus(); }); },
  perm(v, el) {
    const c = S.settings.edits || 'ask';
    pop(el, `<p class="lbl">${esc(t('Permissions'))}</p>` + PERMS.map(([id, icon, name, sub]) => op(id, `<span class="perm-ic p-${id}">${ic(icon)}</span>`, esc(t(name)), esc(t(sub)), id === c)).join('') + `<p class="soft" style="padding:8px 10px 4px;font-size:13px">${esc(t('Applies to every chat. An AI can still ask you questions.'))}</p>`, x => {
      shut(); allowAll(x).then(ok => { if (ok) { S.settings.edits = x; saveSettings(); paint(); } $('ask')?.focus(); });
    });
  },
  group(v, el) { pop(el, [['label', 'Label'], ['ai', 'AI'], ['due', 'Due date'], ['none', 'Nothing']].map(([g, label]) => op(g, '', esc(t(label)), '', S.settings.group === g)).join(''), x => { S.settings.group = x; saveSettings(); shut(); draw(); }); },
  move(v, el) { const id = R.id; pop(el, [...S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === work().sp)), op('', spIcon(), esc(t('Unfiled')), '', !space(work().sp))].join(''), x => { shut(); moveTo(id, x); }); },
  label(v, el) {
    // The settings are replaced whenever they are saved, so the labels are read anew each time.
    const id = v || R.id, L = () => S.settings.labels, cur = () => works.get(id)?.label || '', pen = l => t('Rename the label {name}', { name: l }), bin = l => t('Delete the label {name}', { name: l });
    const html = at => L().map((l, i) => i === at ? `<input class="fld" id="lbn" maxlength="30" value="${esc(l)}" aria-label="${esc(pen(l))}">` : `<div class="oprow">${op(i, ic('tag'), esc(l), '', l === cur())}<button class="b ico" data-p="r:${i}" aria-label="${esc(pen(l))}" title="${esc(t('Rename'))}">${ic('pen')}</button><button class="b ico" data-p="x:${i}" aria-label="${esc(bin(l))}" title="${esc(t('Delete'))}">${ic('bin')}</button></div>`).join('') + (cur() ? op('none', ic('shut'), esc(t('No label'))) : '') + `<input class="fld" id="nlb" maxlength="30" placeholder="${esc(t('New label, then Enter'))}" aria-label="${esc(t('New label'))}">`;
    const bind = () => { if ($('nlb')) $('nlb').onkeydown = e => { const t = e.target.value.trim(); if (e.key !== 'Enter' || !t) return; if (!L().includes(t)) { L().push(t); saveSettings(); } shut(); change(id, { label: t }); }; };
    const show = at => { if (!$('nlb')) return; $('pop').innerHTML = html(at); bind(); ($('lbn') || $('nlb')).focus({ preventScroll: true }); };
    pop(el, html(), async x => {
      const i = +x.slice(2), name = L()[i];
      if (x[0] === 'r') { show(i); $('lbn').select(); $('lbn').onkeydown = async e => { if (e.key !== 'Enter') return; const to = e.target.value.trim(); if (to) await relabel(name, to); show(); }; return; }
      if (x[0] === 'x') { await relabel(name, ''); return show(); }
      const label = x === 'none' ? '' : L()[x]; shut(); change(id, { label });
    });
    bind();
  },
  // The same from the heading of a label on the page of a space.
  labelName(name, el) {
    pop(el, `<label class="lbl" for="lbn">${esc(t('Name of the label, in every space'))}</label><input class="fld" id="lbn" maxlength="30" value="${esc(name)}">${op('ok', ic('ok'), esc(t('Rename')))}${op('x', ic('bin'), esc(t('Delete this label')))}`, x => { const to = x === 'x' ? '' : $('lbn').value.trim(); if (x !== 'x' && !to) return; shut(); relabel(name, to); });
    if ($('lbn')) { $('lbn').select(); $('lbn').onkeydown = e => { if (e.key === 'Enter') pop.fn('ok'); }; }
  },
  more(v, el) {
    const w = work(); pop(el, `<label class="lbl" for="wt">${esc(t('Title'))}</label><input class="fld" id="wt" maxlength="90" value="${esc(w.t)}"><div style="height:6px"></div>${op('label', ic('tag'), esc(t('Label')), w.label ? esc(w.label) : esc(t('No label')))}${op('due', ic('clock'), esc(t('Due date')), w.due ? esc(due(w.due)) : esc(t('None')))}${op('open', ic('tray'), esc(t('Open its folder')))}${op('find', ic('find'), esc(t('Find in this conversation')), 'Ctrl F')}${op('export', ic('down'), esc(t('Save as a file')), esc(t('Word, PDF or Markdown')))}${w.chat ? '' : op('rep', ic('auto'), esc(t('Repeat this')), esc(t('Make it an automation')))}${w.chat ? '' : op('del', ic('bin'), esc(t('Delete this work')))}`, async x => {
      if (x === 'label') return act.label(w.id, el);
      if (x === 'due') return calendar(el, w.due, d => change(w.id, { due: d }));
      shut(); if (x === 'open') return plait.openFolder(w.id);
      if (x === 'find') return finder(); if (x === 'rep') return act.repeat(w.id); if (x === 'export') return exportMenu(el, { id: w.id }); act.drop(w.id);
    });
    if (!$('wt')) return; $('wt').onchange = e => change(w.id, { t: e.target.value.trim() || w.t });
  },
  async drop(id) { const ai = keptAi(id); try { const kept = await plait.remove(id), moved = R.v === 'work' && R.id === id; dropAi(id); if (moved) R = { v: 'space', id: space(kept.sp) ? kept.sp : '' }; draw(moved); toast(t('Moved to Deleted chats.'), async () => { if (await act.restore(kept.id) && ai) { keepAi(kept.id, ai); if (R.v === 'work' && R.id === kept.id) paint(); } }); } catch (e) { oops(e); } }, known: id => chats().find(c => c.id === id),
  async restore(v) { try { if (await plait.restore(v)) { toast(t('Restored.')); return true; } } catch (e) { oops(e); } },
  async purge(v) { if (!await sure(t('Delete this chat permanently?'), t('This cannot be undone. Files the AIs made stay in the folder.'), t('Delete permanently'), true)) return; try { if (await plait.purge(v)) { dropAi(v); toast(t('Deleted permanently.')); } } catch (e) { oops(e); } },
  async purgeAll() { const ids = (S.bin || []).map(w => w.id), n = ids.length; if (!n) return; if (!await sure(n === 1 ? t('Delete 1 chat permanently?') : t('Delete all {n} chats permanently?', { n }), t('This cannot be undone. Files the AIs made stay in the folder.'), t('Delete permanently'), true)) return; try { if (await plait.purge()) { ids.forEach(dropAi); toast(t('Deleted chats emptied.')); } } catch (e) { oops(e); } },
  newsp() { const L = S.settings.spaces.length; S.settings.slim = false; const id = addSpace(t('New space'), SP[L % SP.length], HUE[L % HUE.length]); R = { v: 'space', id }; draw(1); openEditor(id); },
  first(v) { const [n, i, h] = v.split('|'); R = { v: 'space', id: addSpace(n, i, +h) }; draw(1); $('ask').focus(); },
  editsp(v) { if (S.settings.slim && !(R.v === 'space' && R.id === v)) { R = { v: 'space', id: v }; draw(1); } openEditor(v); },
  // Changed in place, so it can glide. The next drawing of the sidebar makes the same thing.
  plans() {
    plansOpen = !plansOpen; try { localStorage.plans = plansOpen ? 'open' : ''; } catch { /* only a preference */ }
    const p = $('left'), b = p.querySelector('.ph1>.b'); p.classList.toggle('open', plansOpen); b.setAttribute('aria-expanded', plansOpen); b.title = plansOpen ? t('Show less') : t('Show names and today’s tokens'); p.querySelector('.peek').inert = plansOpen; p.querySelector('.pfull').inert = !plansOpen; if (p.contains(document.activeElement) || document.activeElement === document.body) b.focus({ preventScroll: true });
  },
  today(v, el) {
    const L = [...new Set([...order(), ...Object.keys(S.spent)])].filter(a => liveAI(a) && AI[a]);
    pop(el, `<div class="use"><p><b>${esc(t('Tokens used today'))}</b></p>${L.map(a => `<div class="win"><span>${nm(a)}</span><b>${todayTokens(a).toLocaleString(locale())}</b></div>`).join('')}<p class="soft" style="font-size:13.5px">${esc(t('Only what went through Plait. Text an AI had already read is not counted. Plans report what is left as a percentage, so tokens do not add up to it.'))}</p></div>${op('more', ic('chart'), esc(t('Where it goes')), esc(t('By day, space and chat')))}`, () => usagePage.act.usagePage());
  },
  usage(v, el) {
    pop(el, usageCard(v), async p => {
      if (p === 'again') return lookAgain(v);
      shut(); if (p === 'first') { S.settings.order = [v, ...S.settings.order.filter(a => a !== v)]; saveSettings(); return draw(); }
    });
    // Figures older than a minute are read again by themselves, while the old ones stay in view.
    if (usageOpen(v) && info(v).state === 'ready' && info(v).windows.length && Date.now() - (info(v).read || 0) > 60000) lookAgain(v);
  },
  stmt() { const w = work(); change(w.id, { statement: statement(w) }); }, file(v) { view.file(R.id, work().files[v].path); },
  copy() { copy($('stm').value); }, copyMsg(v) { const [, s, i] = v.split('-'); rich($(v), work().segs[s].m[i].t); },
  async eyeOn() { const w = work(); try { await plait.send({ id: w.id, ai: last(w), text: '/review' }); } catch (e) { oops(e); } },
  yes: v => plait.answer(v, { ok: true }), always: v => plait.answer(v, { ok: true, always: true }), no: v => plait.answer(v, { ok: false }),
  later() { plait.edit(R.id, { resume: !work().resume }); if (!work().resume) toast(t('It continues when the limit resets, as long as Plait is open.')); },
  unqueue(v) { plait.edit(R.id, { queue: work().queue.map((_, i) => i).filter(i => i !== +v) }); },
  async editQueue(v) {
    const w = work(), q = w?.queue?.[+v]; if (!q) return;
    try {
      await plait.edit(w.id, { queue: w.queue.map((_, i) => i).filter(i => i !== +v) });
      const t = putBack(q.text, q.files);
      if (q.ai) { pick.ai = q.ai; keepAi(w.id, q.ai); }
      const box = $('ask'); if (box) { box.value = t; box.focus(); box.setSelectionRange(t.length, t.length); }
      paint();
    } catch (e) { oops(e); }
  },
  // Sent, but not read yet. It comes back whole, or not at all.
  async backNow(v) { const id = R.id; try { const q = await plait.takeBack(id, v); if (!q) return toast(t('It was just read. Use “Recall & edit” in the chat to change it.')); const text = putBack(q.text, q.files), box = $('ask'); if (q.ai) { pick.ai = q.ai; keepAi(id, q.ai); } if (box) { box.value = text; box.focus(); box.setSelectionRange(text.length, text.length); } paint(); } catch (e) { oops(e); } },
  async dropNow(v) { try { const q = await plait.takeBack(R.id, v); q ? toast(t('Taken back.'), () => act.sendAgain(q)) : toast(t('It was just read, so it is in the chat now.')); } catch (e) { oops(e); } },
  async sendAgain(q) { try { await plait.send({ id: R.id, ai: q.ai, text: q.text, files: q.files }); dropAi(R.id); } catch (e) { oops(e); } },
  // The AI stops, so it does not go on with something you are changing. Cancel leaves the chat as it is.
  recall() {
    const w = work(), m = w && !w.chat && lastYou(w); if (!m) return; if (redoing()) return $('ask').focus();
    if ($('ask')) keepDraft(); const { t, f, q } = draft(), own = mention.split(m.t); if (S.busy.includes(w.id)) plait.stop(w.id);
    putDraft({ t: own.text, q: own.list, f: (m.files || []).map(n => w.files.findLast(x => x.name === n)?.path).filter(Boolean), redo: { at: m.at, t, f, q } });
  },
  unrecall() { const r = redoing(); if (r) putDraft({ t: r.t, f: r.f, q: r.q }); },
  async unwait(v) { const w = work(), q = w.queue[+v]; try { await plait.edit(w.id, { queue: w.queue.map((_, i) => i).filter(i => i !== +v), error: null }); await plait.send({ id: w.id, ai: q.ai, text: q.text, files: q.files }); dropAi(w.id); } catch (e) { oops(e); } },
  // Every other AI that could go on, in a list of its own, so the card keeps its size however many there are.
  otherAi(v, el) { const w = work(), now = el.previousElementSibling.dataset.v; pop(el, `<p class="lbl">${esc(t('Who goes on?'))}</p>${order().filter(a => a !== now && usable(a)).map(a => op(a, `<span class="ai ${a}">${ic(a)}</span>`, esc(AI[a]), tight(a) ? t('{n}% of its plan left', { n: tight(a).left }) : '')).join('')}`, a => { shut(); pick.next = a; draw(); }); }, wait() { plait.edit(R.id, { limit: null }); }, clearErr() { plait.edit(R.id, { error: null }); },
  async cont(v) { const id = R.id, text = $('brief')?.value, was = keptAi(id); pick = {}; dropAi(id); fresh = true; try { await plait.send({ id, ai: v, text: text === undefined ? t('Your limit has reset. Continue where you stopped.') : t('Continue this work.') + '\n\n' + text }); } catch (e) { if (was) keepAi(id, was); oops(e); } },
  async retry() { const w = work(), m = w.segs.at(-1).m.findLast(m => m.r === 'you' && !m.btw); try { await plait.send({ id: w.id, ai: plan().ai, text: cutOff(w) ? 'Your answer broke off. Continue exactly where you stopped. Check the files first if you were changing any.' : m.t }); dropAi(w.id); } catch (e) { oops(e); } },
  undo() { $('toast').classList.remove('on'); toast.undo?.(); toast.undo = null; },
  openAlert(v) { dropAlert(v); act.work(v); },
  dropAlert(v) { dropAlert(v); },
};
// A message taken back goes above anything already typed, so neither is lost.
const putBack = (text, files) => { const d = draft(), own = mention.split(text); d.q = [...own.list, ...(d.q || [])]; d.t = [own.text, d.t.trim()].filter(Boolean).join('\n\n'); d.f = [...new Set([...(files || []), ...d.f])]; d.at = Date.now(); storeDrafts(); return d.t; };
const copy = text => navigator.clipboard.writeText(text).then(() => toast(t('Copied')), () => toast(t('Could not copy. Select the text instead.')));
let spots = {};
async function hits() { const v = $('q').value.toLowerCase().trim(), q = v ? words() : [''], found = (v ? await (window.__search = plait.find(v)) : [[]]).map(x => new Set(x)); if ($('q').value.toLowerCase().trim() !== v) return; const r = [...all(), ...chats()].filter(w => { const t = (w.t + ' ' + (space(w.sp)?.name || '') + ' ' + w.label + ' ' + names(w)).toLowerCase(); return q.length && q.every((x, i) => t.includes(x) || found[i]?.has(w.id)); }).slice(0, 40); spots = v ? await plait.spots(v, r.filter(w => !w.chat).slice(0, 20).map(w => w.id)) : {}; if ($('q').value.toLowerCase().trim() !== v) return;   $('hits').innerHTML = r.map(w => row(w, spots[w.id])).join('') || `<p class="empty">${esc(t("No work matches. Try one word from the title, or an AI's name."))}</p>`; }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const s = e.target.closest('[data-s]'); if (s) return choose(s.dataset.s);
  const p = e.target.closest('[data-p]'); if (p) return pop.fn?.(p.dataset.p);
  const b = e.target.closest('[data-a]'); if (!b || window.dragged) return; act[b.dataset.a](b.dataset.v || '', b);
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#pop') && !pop.anchor?.contains(e.target)) shut(); if (!e.target.closest('#slash,.comp')) $('slash').classList.remove('open'); });
$('slash').addEventListener('pointerdown', e => e.preventDefault()); // keep the caret in the message
document.addEventListener('submit', e => {
  if (e.target.closest('dialog')) return; // a dialog closes itself
  e.preventDefault(); if (e.target.dataset.make) return act.aMake(); const id = e.target.dataset.ask; if (!id) return send();
  const answers = {}; e.target.querySelectorAll('fieldset').forEach(f => { const own = f.querySelector('[name=own]').value.trim(), v = [...f.querySelectorAll(':checked')].map(x => x.value); if (own) v.push(own); answers[f.dataset.q] = v; });
  plait.answer(id, { ok: true, answers });
});
document.addEventListener('input', e => { const i = e.target.id; if (i === 'ask') { hot = 0; paint(); slash(); } if (i === 'brief') pick.next = document.querySelector('[data-a=cont]')?.dataset.v; /* what you wrote is kept, also when the other AI is ready again */ if (i === 'q') hits(); if (i === 'fq') lookFor(e.target.value.trim()); if (i === 'tf') toolsFind(e.target.value); });
document.addEventListener('change', e => { if (e.target.id === 'stm') plait.edit(R.id, { statement: e.target.value }); if (e.target.id === 'sab') { const s = space(R.id); s.about = e.target.value.trim(); about.open = s.id; saveSettings(); } if (e.target.id === 'sck') { const s = space(R.id); s.check = e.target.value.trim(); if (!s.check) delete s.auto; about.open = s.id; saveSettings(); draw(); } });
document.addEventListener('contextmenu', e => { const r = e.target.closest('.row[data-a=work],.kid[data-a=work]'), s = e.target.closest('#spaces li'); if (r) { e.preventDefault(); const b = r.getBoundingClientRect(); if ($('find').open) $('find').close(); rowMenu(r.dataset.v, e.clientX || b.left + 20, e.clientY || b.bottom); } else if (s) { e.preventDefault(); act.editsp(s.dataset.id); } });
document.addEventListener('keydown', e => {
  const menu = $('slash').classList.contains('open');
  if (e.key === 'Escape') { if (menu) $('slash').classList.remove('open'); else if ($('pop').classList.contains('open')) shut(true); else if (!unfind() && !document.querySelector('dialog[open]') && !view.close() && R.v === 'work') { if (redoing()) act.unrecall(); else if (S.busy.includes(R.id)) plait.stop(R.id); } }
  if (e.target.id === 'fq' && e.key === 'Enter') { e.preventDefault(); moreAct[e.shiftKey ? 'fprev' : 'fnext'](); }
  if (e.altKey && !e.ctrlKey && ['y', 'n'].includes(e.key.toLowerCase())) { const b = document.querySelector(`.talk .hand [data-a=${e.key.toLowerCase() === 'y' ? 'yes' : 'no'}]`); if (b) { e.preventDefault(); b.click(); } }
  if (e.target.id === 'ask' && !e.isComposing) {
    if (menu && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); const n = document.querySelectorAll('[data-s]').length; hot = (hot + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; return slash(); }
    if (menu && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey))) { e.preventDefault(); return choose($('s' + hot).dataset.s); }
    if (e.key === 'ArrowUp' && !e.target.value && R.v === 'work') { const m = work().segs.flatMap(s => s.m).findLast(m => m.r === 'you'); if (m) { e.preventDefault(); e.target.value = m.t; paint(); } return; }
    if (e.key === 'Enter' && !e.shiftKey && (S.settings.enter !== 'ctrl' || e.ctrlKey)) { e.preventDefault(); if (e.target.value.trim() || draft().f.length || draft().q?.length) send(); }
  }
  if (e.target.id === 'q' && e.key === 'Enter') $('hits').querySelector('button')?.click();
  if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('find').open) act.find(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); finder(); }
  if (e.ctrlKey && e.key === ',') { e.preventDefault(); act.settings(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); act.home(); }
});
$('find').addEventListener('click', e => { if (e.target === $('find')) $('find').close(); });
const typing = e => !e.dataTransfer.types.includes('Files') && e.target.closest?.('input,textarea,#ask'); // dropped words go where you drop them
document.addEventListener('dragover', e => { if (!typing(e)) e.preventDefault(); });
document.addEventListener('drop', e => { if (typing(e)) return; e.preventDefault(); const t = $('ask'); if (!t) return; const L = [...e.dataTransfer.files].map(plait.pathOf).filter(Boolean); if (L.length) draft().f.push(...L); else { const x = e.dataTransfer.getData('text/plain'); if (x) { t.value += (t.value && !/\s$/.test(t.value) ? ' ' : '') + x; t.focus(); } } paint(); });
dark.addEventListener('change', () => nav());

const made = new Map(), blocks = (text, i, L) => { const end = i === L.length - 1, raw = end ? reading.mend(text) : text, at = (end ? `${raw}\0` : raw) + (raw.includes('![') ? R.id : ''); let h = made.get(at); if (!h) { h = md(raw, { live: true, end }); if (made.size > 300) made.clear(); made.set(at, h); } return h; };
let want = null; // the work asked for; only one work keeps its messages in this window
const opened = w => { for (const [id, x] of works) if (x.chat && id !== w?.id) works.delete(id); for (const x of works.values()) if (x.full && x.id !== w?.id && !S.busy.includes(x.id)) { x.segs = x.segs.map(s => ({ ai: s.ai, m: [] })); x.full = false; } };
const sameMsg = (a, b) => a && b && !a.live && !b.live && a.r === b.r && (a.r === 'ai' || (a.r === 'aside' && !a.th && !b.th && a.error === b.error && (a.wrote?.length || 0) === (b.wrote?.length || 0))) && a.at === b.at && a.t === b.t && a.cut === b.cut && a.note === b.note && a.look === b.look && JSON.stringify(a.debate) === JSON.stringify(b.debate) && (a.shown?.length || 0) === (b.shown?.length || 0) && (a.tokens?.out || 0) === (b.tokens?.out || 0);
function merge(d) {
  stale(); const w = works.get(d.id); if (!w?.full && !(d.from && !d.from[0] && !d.from[1])) return works.set(d.id, { ...d, full: false, segs: d.segs.map(s => ({ ai: s.ai, m: [] })) });
  const segs = w?.full ? w.segs : [];
  if (d.from) {
    segs.length = Math.min(segs.length, d.segs.length);
    d.segs.forEach((s, i) => {
      if (i < d.from[0]) return;
      if (i > d.from[0] || !segs[i]) { const old = segs[i]?.m || []; segs[i] = { ...s, m: s.m.map((m, k) => sameMsg(old[k], m) ? old[k] : m) }; }
      else { const prev = segs[i].m, at = d.from[1]; segs[i].m = [...prev.slice(0, at), ...s.m.map((m, k) => sameMsg(prev[at + k], m) ? prev[at + k] : m)]; }
    });
  }
  if (d.patch) for (const p of d.patch) if (segs[p.s]?.m) segs[p.s].m[p.m] = p.item;
  works.set(d.id, { ...d, segs, full: true });
}
const moving = new Set(); let queued = false;
function flush() { queued = false; const m = $('main'), low = m.scrollHeight - m.scrollTop - m.clientHeight < 140; for (const key of moving) { const [, s, i] = key.split('-'), el = $(key), x = work()?.segs[s]?.m[i]; if (el && x?.live && !x.th) { /* a finished one is drawn whole already */ sync(el, marked.lexer(x.t, { gfm: true, breaks: true }).filter(t => t.type !== 'space').map(t => t.raw).map(blocks)); reading.grow(el); } } moving.clear(); if (low) m.scrollTop = 1e7; }
const fixed = () => R.v === 'tools' || R.v === 'settings' || R.v === 'bin' || R.v === 'now' || R.v === 'usage';
const here = id => (R.v === 'work' && R.id === id) || R.v !== 'work';
const alertMap = new Map();
let chimeCtx;
function chime(urgent) {
  if (!document.hasFocus() || !S.settings.notifySound) return;
  try {
    const ctx = chimeCtx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime, notes = urgent ? [587.33, 783.99] : [523.25, 659.25];
    notes.forEach((hz, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = now + i * 0.11;
      o.type = 'sine'; o.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(urgent ? 0.065 : 0.045, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.25);
    });
  } catch { /* audio unavailable */ }
}
function renderAlerts() {
  const box = $('notes'); if (!box) return;
  box.innerHTML = [...alertMap.values()].map(a => {
    const fresh = !a.shown; a.shown = true; // only a new card moves in
    const urgent = a.kind === 'ask' || a.kind === 'question';
    const label = a.kind === 'ask' ? t('{ai} needs permission', { ai: AI[a.ai] || t('An AI') }) : a.kind === 'question' ? t('{ai} has a question', { ai: AI[a.ai] || t('An AI') }) : a.kind === 'limit' ? t('Limit reached') : a.kind === 'error' ? t('Needs attention') : t('Chat done');
    const icon = a.kind === 'ask' ? 'shield' : a.kind === 'reply' ? 'ok' : a.kind === 'limit' ? 'clock' : a.ai && I[a.ai] ? a.ai : 'who';
    return `<div class="note-card ${a.ai || 'acc'} ${fresh ? 'in' : ''}" role="${urgent ? 'alert' : 'status'}"><button class="note-go" data-a="openAlert" data-v="${esc(a.id)}"><span class="note-ic">${ic(icon)}</span><span class="note-body"><small>${esc(label)}</small><strong>${esc(a.t || t('Untitled'))}</strong>${a.detail ? `<em>${esc(tMsg(a.detail))}</em>` : ''}</span></button><button class="b ico note-x" data-a="dropAlert" data-v="${esc(a.id)}" aria-label="${esc(t('Dismiss'))}" title="${esc(t('Dismiss'))}">${ic('shut')}</button></div>`;
  }).join('');
}
function dropAlert(id) {
  const cur = alertMap.get(id); if (!cur) return;
  clearTimeout(cur.timer); alertMap.delete(id); renderAlerts();
}
function pushAlert(d) {
  if (!S.settings.notify || (d.kind === 'reply' && !S.settings.notifyDone)) return;
  if (R.v === 'work' && R.id === d.id && document.hasFocus()) return;
  const prev = alertMap.get(d.id); if (prev) clearTimeout(prev.timer);
  const item = { ...d };
  if (d.kind === 'reply') item.timer = setTimeout(() => dropAlert(d.id), 6500);
  alertMap.delete(d.id); alertMap.set(d.id, item);
  while (alertMap.size > 4) dropAlert(alertMap.keys().next().value);
  renderAlerts();
  chime(d.kind === 'ask' || d.kind === 'question');
}
plait.on((type, d) => {
  if (!S) return;
  if (type === 'big') return winButtons(d);
  if (type === 'menu') return rightClick(d);
  if (type === 'done') return pushAlert(d);
  if (type === 'delta') { const m = works.get(d.id)?.segs[d.s]?.m[d.m]; if (!m) return; delete thought[d.id]; if (d.say !== undefined) { const x = m.say?.[d.say]; if (x) x.t += d.t; } else m.t += d.t; if (m.th) { if (R.v === 'work' && R.id === d.id) { threads.soon(); side.soon(); view.tick(m.ref); } return; } if (R.v === 'work' && R.id === d.id) { moving.add(`m-${d.s}-${d.m}`); if (!queued) { queued = true; setTimeout(requestAnimationFrame, 40, flush); } } return; }
  if (type === 'open') { if (d.again) { if (R.v !== 'work' || R.id !== d.id) return; works.set(d.id, { ...d, full: true }); return draw(); } opened(d); works.set(d.id, { ...d, full: true }); stale(); if (want === d.id) { want = null; R = { v: 'work', id: d.id }; dropAlert(d.id); draw(1); } return; }
  if (type === 'think') { const first = !thought[d.id]; thought[d.id] = ((thought[d.id] || '') + d.t).slice(-20000); if (R.v === 'work' && R.id === d.id) { thought.due ||= setTimeout(() => { thought.due = 0; if (thought.fresh) { thought.fresh = false; draw(); } else paintNow(); }, 90); if (first) thought.fresh = true; } return; }
  if (type === 'work') {
    const prev = works.get(d.id), own = () => works.get(d.id)?.segs.at(-1)?.m.filter(m => !m.th && m.r !== 'plan').length, n = own();
    const total = w => w?.segs?.reduce((k, s) => k + (s.m?.length || 0), 0) || 0, before = total(prev);
    merge(d);
    const cur = works.get(d.id), patchOnly = prev?.full && d.patch?.length && total(cur) === before && !!prev.run === !!cur.run && prev.error === cur.error && !prev.limit === !cur.limit && (prev.queue?.length || 0) === (cur.queue?.length || 0) && (!d.from || d.segs.every((s, i) => i < d.from[0] || !s.m.length));
    if (own() !== n) delete thought[d.id];
    if (here(d.id) && !fixed()) {
      if (patchOnly && R.v === 'work' && R.id === d.id) { threads.paint(); side.soon(); view.draw(); paintNow(); }
      else draw();
    } else if (R.v === 'bin') nav();
    return;
  }
  if (type === 'procs') { const n = L => (L || []).filter(p => p.work === R.id).length, was = n(S.procs); S.procs = d; if (R.v === 'work' && n(d) !== was) draw(); else side.soon(); return; }
  if (type === 'bin') { S.bin = d; if (R.v === 'bin') draw(); else { nav(); if (R.v === 'settings') part('data'); } return; }
  if (type === 'chats') { S.chats[d.ai] = d.list; if (R.v === 'chats' || (R.v === 'home' && !$('ask')?.value)) draw(); else nav(); return; }
  if (type === 'works') { works = new Map(d.map(w => [w.id, w])); if (!d.length) clearAis(); else pruneAis(); stale(); if (fixed()) nav(); else draw(); return; }
  if (type === 'settings') { S.settings = d; applyLook(); stale(); if (R.v === 'settings') { nav(); part('ais'); } else draw(); return; }
  if (type === 'search') { S.search = d; if (R.v === 'settings') part('ais'); if (d) toast(tMsg(d)); return; }
  if (type === 'update') { S.update = d; if (R.v === 'settings') part('about'); if (d.state === 'ready') toast(t('Plait {version} is ready.', { version: d.version }), () => plait.installUpdate(), t('Restart now')); return; }
  if (type === 'joining') return joinNews(d);
  if (type === 'context') return gauge.news(d.id);
  if (type === 'board') { coord.news(d); side.soon(); nav(); nowPage.show(); return; }
  if (type === 'bring') return webChats.news(d);
  if (type === 'programs') { S.programs = d; if (R.v === 'settings') part('about'); return; }
  if (type === 'toolUpdates') { S.toolUpdates = d; nav(); redraw(); return; }
  if (type === 'go') return act.work(d);
  if (type === 'gone') { works.delete(d); dropAlert(d); dropAi(d); stale(); return; }
  if (type === 'info') { S.info[d.ai] = d.info; usageDraw(d.ai); nav(); if (R.v === 'settings') part('ais'); else if (R.v === 'tools') redraw(); else if (R.v === 'home' && !$('ask')?.value) draw(); else paint(); return; }
  if (type === 'view') return view.on(d);
  if (['memory', 'recalled', 'remembered'].includes(type)) return memory.on(type, d);
  if (type === 'quiet') { (S.quiet ||= {})[d.id] = d.at; nowPage.look(); return; }
  if (type === 'servers' || type === 'signing') { S[type] = d; redraw(); if (type === 'signing' && here(R.id) && S.asks.some(a => a.kind === 'connect' && a.work === R.id)) draw(); return; }
  if (type === 'asks' || type === 'busy') {
    S[type] = d; if (type === 'busy') for (const id of Object.keys(thought)) if (id !== 'due' && !d.includes(id)) delete thought[id];
    if (type === 'asks') { const ids = new Set(d.map(a => a.work)); for (const a of [...alertMap.values()]) if ((a.kind === 'ask' || a.kind === 'question') && !ids.has(a.id)) dropAlert(a.id); }
    if (fixed()) nav(); else draw(); return;
  }
  if (type === 'autos') { S.autos = d; if (fixed()) nav(); else draw(); return; }
  S[type] = d; stale(); nav();
});
plait.state().then(s => { S = s; works = new Map(s.works.map(w => [w.id, w])); pruneAis(); Object.assign(act, setAct, teams.act, toolAct, appAct, handsAct, side.act, coord.act, knots.act, tail.act, nowPage.act, usagePage.act, memory.act, moreAct, autoAct, reading.act); $('main').addEventListener('scroll', () => { if (R.v === 'settings') spy(); }, { passive: true }); applyLook(); composer.setup(askBox); plait.cleanPastes(Object.values(drafts).flatMap(d => [...d.f, ...(d.redo?.f || [])])); draw(1); $('ask').focus(); if (S.settings.restored) { delete S.settings.restored; S.settings.restored = false; saveSettings(); sure(t('Backup restored'), t('To be safe, automations and the AIs and servers you added are turned off, and permissions are back to asking. Turn on what you trust in Settings and in Plugins and tools.'), t('OK')); } });
setInterval(() => { if (!$('pop').classList.contains('open')) nav(); if (R.v === 'work' && work()?.limit) draw(); else paint(); }, 60000); // reset times pass while the window is open
