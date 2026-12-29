/* global longs, shots, autosPage, autoCard, autoAct, tidy, again, md, filesCard, diffView, patch, about, finder, unfind, unlook, land, jump:writable, rowMenu, rich, moreAct, exportMenu, sources, $, esc, plait, marked, DOMPurify, I, SP, HUE, ic, LOGO, AI, lanes, ribbon, bend, cord, pop, shut, op, toast */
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
const clock = t => new Date(t).toLocaleString([], new Date(t).toDateString() === new Date().toDateString() ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const when = t => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d < 1 ? 'Today' : d < 2 ? 'Yesterday' : new Date(t).toLocaleDateString([], d < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }); };
const due = d => new Date(d + 'T00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const NONE = { state: 'gone', windows: [], models: [], commands: [] }, info = a => S.info[a] || NONE, tight = a => info(a).windows.filter(w => !w.resets || w.resets > Date.now()).sort((x, y) => x.left - y.left)[0];
const outUntil = a => { const l = info(a).limit; if (l && (l.resets || (l.at || 0) + 15 * 60000) > Date.now()) return l; const w = tight(a); return w && w.left <= 0 ? w : null; };
const usable = a => ['ready', 'checking'].includes(info(a).state) && !outUntil(a) && !S.settings.off[a], order = () => S.settings.order.filter(a => !S.settings.off[a]);
// Chats from the AI programs on this computer. They look like work in the lists, and become work when you reply here.
const chats = () => BUILT.flatMap(a => S.chats[a]).sort((x, y) => y.at - x.at).map(c => ({ ...c, chat: true, sp: '', label: '', segs: [{ ai: c.ai, m: [] }] }));
const APP = { claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity' }, loose = w => !space(w.sp) && !w.web;
const until = l => l?.resets ? `until ${clock(l.resets)}` : 'for now';
// Cached input is re-read text that costs far less, so it is shown apart from the total.
const used = t => t ? t.in - t.cached + t.out : 0, todayTokens = a => used(S.spent[a]);
const liveAI = a => BUILT.includes(a) || S.settings.custom.some(p => p.id === a && !p.gone);
const sum = ms => ms.reduce((n, m) => n + used(m.tokens), 0), spent = w => sum(w.segs.flatMap(s => s.m));
const spIcon = s => s ? `<span class="sp" style="--h:${s.h};display:flex">${ic(s.icon)}</span>` : `<span class="soft" style="display:flex">${ic('tray')}</span>`;
const saveSettings = () => { stale(); return plait.settings(S.settings); };
// What you have typed but not sent, for every page of its own, also after closing Plait.
const drafts = (() => { try { return JSON.parse(localStorage.drafts || '{}'); } catch { return {}; } })(), page = () => R.v === 'work' ? 'w:' + R.id : R.v === 'space' ? 's:' + R.id : 'home';
const draft = () => drafts[page()] ||= { t: '', f: [] };
function keepDraft() { const d = draft(), t = $('ask').value; if (d.t !== t) { d.t = t; d.at = Date.now(); } clearTimeout(keepDraft.t); keepDraft.t = setTimeout(storeDrafts, 400); }
function storeDrafts() { const L = Object.entries(drafts).filter(([, d]) => d.t || d.f.length || d.redo).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 40); try { localStorage.drafts = JSON.stringify(Object.fromEntries(L)); } catch { /* full: kept until Plait closes */ } }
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
const oops = e => toast(String(e.message || e).replace(/^Error invoking remote method '\w+': (Error: )?/, ''));

function applyLook() { const d = document.documentElement; d.classList.toggle('still', !!S.settings.still); const v = (k, x) => d.style.setProperty(k, x), s = S.settings; v('--th', s.tint); v('--tc', s.tintc); v('--ah', s.accent); v('--sd', s.depth); setAIs(s.custom, s.hues, s.marks); }

/* ---------- choosing a space and an AI ---------- */
function guess(t) {
  if (!S.settings.suggest) return null;
  const words = t.toLowerCase().match(/[a-z0-9]{3,}/g) || []; let best = null, n = 0;
  bags ||= S.settings.spaces.map(s => [s, new Set((s.name + ' ' + all().filter(w => w.sp === s.id).map(w => w.t + ' ' + w.label).join(' ')).toLowerCase().match(/[a-z0-9]{4,}|\b\d{3}\b/g))]);
  for (const [s, bag] of bags) {
    const c = words.filter(x => bag.has(x)).length; if (c > n) { n = c; best = s; }
  }
  return best;
}
function plan() {
  const t = $('ask')?.value || '', sp = pick.sp !== undefined ? space(pick.sp) : R.v === 'space' ? space(R.id) : guess(t);
  const first = R.v === 'work' && S.info[last(work())] ? last(work()) : sp?.ai && !S.settings.off[sp.ai] ? sp.ai : order()[0] || S.settings.order[0];
  const kept = R.v === 'work' && keptAi(R.id);
  return { t, sp, first, ai: pick.ai || (R.v === 'space' && sp && coord.on(sp) && coord.chat(sp.id) && usable(last(works.get(coord.chat(sp.id)))) ? last(works.get(coord.chat(sp.id))) : kept && liveAI(kept) && usable(kept) ? kept : (R.v === 'work' && S.info[last(work())]) || usable(first) ? first : S.settings.order.find(usable) || first) };
}
function why(p) {
  const w = R.v === 'work' && work(), st = info(p.ai).state, l = outUntil(p.ai);
  if (w?.chat && !p.t.trim()) return `Live from ${APP[last(w)]}. Your reply starts a copy here, and the original stays as it is.`;
  if (st === 'missing' || st === 'signin') return `${AI[p.ai]} is not connected yet. Click it in the sidebar.`;
  if (st === 'error') return `${AI[p.ai]} did not answer the last check. Click it in the sidebar to see why.`;
  if (w && !S.info[last(w)]) return `${AI[last(w)]} was removed. ${AI[p.ai]} can carry on.`;
  if (l) return `${AI[p.ai]} is out ${until(l)}. You can choose another AI.`;
  if (w && p.ai !== last(w) && cost.count) return cost.older ? `${AI[p.ai]} gets the newest messages whole and short notes on ${cost.older} older ones. It can look up the rest.` : `${AI[p.ai]} gets the ${cost.count === 1 ? 'message' : `${cost.count} messages`} it has not seen.`;
  if (!w && p.ai !== p.first) return `${AI[p.first]} ${outUntil(p.first) ? `is out ${until(outUntil(p.first))}` : 'is not connected'}. ${AI[p.ai]} is next in your order.`;
  if (!w && again(p.t)) return 'You asked much the same before. Automations can do it for you.';
  return !w && p.sp && R.v === 'home' && p.t.trim() ? `Looks like ${p.sp.name}.` : '';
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
const allowAll = async mode => mode !== 'full' || S.settings.edits === 'full' || sure('Turn off the guardrails?', `Every AI in every chat can run commands, change files and use tools without asking you, until you switch back.${S.asks.some(a => !['question', 'auto', 'connect'].includes(a.kind)) ? ' Permission requests that are waiting now are approved too.' : ''}`, 'Turn off guardrails', true);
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
  if ($('spB')) $('spB').innerHTML = spIcon(p.sp) + `<span>${p.sp ? esc(p.sp.name) : 'Unfiled'}</span>` + ic('chev', 'chev');
  if ($('permB')) { const cur = PERMS.find(x => x[0] === S.settings.edits) || PERMS[0]; $('permB').className = `b perm p-${cur[0]}`; $('permB').setAttribute('aria-label', `Permissions: ${cur[2]}`); $('permB').innerHTML = ic(cur[1]) + `<span>${cur[2]}</span>` + ic('chev', 'chev'); $('permB').title = `${cur[2]}: ${cur[3]}`; }
  const b = c.querySelector('.send'), full = p.t.trim() || files.length, stop = busy && !full; b.disabled = !busy && !full; b.dataset.busy = stop ? 1 : ''; b.setAttribute('aria-label', stop ? 'Stop' : re ? 'Send the edited message' : !busy ? 'Send' : SENDS[sendsAs(p)][0]);
  if (b.dataset.icon !== String(stop)) { b.dataset.icon = stop; b.innerHTML = ic(stop ? 'stop' : 'send'); }
  if (R.v === 'work') price(p.ai);
  const n = Math.ceil(p.t.length / 4) + (R.v === 'work' && p.ai !== last(work()) ? cost.n : 0);
  $('est').textContent = busy ? (p.t.trim() ? SENDS[sendsAs(p)][1] : elapsed(work())) : p.t.trim() ? `about ${k(n)} token${n === 1 ? '' : 's'}` : '';
  $('est').title = busy && S.quiet?.[R.id] ? `No sign from ${AI[last(work())]} for a while. Hard work can be quiet: you can wait or stop it.` : busy ? $('est').textContent : EST;
  const note = re ? `${ic('pen')}<span><b>Editing your last message.</b> ${left(work()) ? 'Sending it replaces the answer. Files that answer changed stay, unless you undo them above first.' : 'Sending it replaces the answer.'}</span><button type="button" class="b" data-a="unrecall" title="Cancel" data-key="Esc">Cancel</button>` : '';
  if ($('redo').dataset.on !== note) { $('redo').dataset.on = note; $('redo').innerHTML = note; }
  composer.cards($('clips'), files); $('ask').refresh();
  $('why').textContent = why(p); gauge.paint(p.ai);
}
const EST = 'Your message and the messages this AI has not seen. Its own instructions and plugins add more.';
// Changes the last answer made that can still be undone.
const left = w => { const L = w.segs.flatMap(s => s.m); return L.slice(L.indexOf(lastYou(w))).some(m => m.r === 'files' && !m.undone); };
const elapsed = w => { const t = w.segs.at(-1)?.m.findLast(m => m.r === 'you' && !m.btw)?.at, s = t ? Math.max(0, Math.round((Date.now() - t) / 1000)) : 0; const q = S.quiet?.[w.id]; return q ? `Quiet for ${Math.floor((Date.now() - q) / 60000)} min` : `Working, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => { if (S && R.v === 'work' && S.busy.includes(R.id) && !redoing() && $('est') && work()?.full && !$('ask')?.value.trim()) $('est').textContent = elapsed(work()); }, 1000);
const comp = ph => `<form class="comp"><div id="redo"></div><div id="clips"></div>${composer.html(ph)}<div class="tools"><button type="button" class="b ico" data-a="attach" aria-label="Attach files" title="Attach files">${ic('clip')}</button><button type="button" class="b" id="aiB" data-a="ai" aria-haspopup="true" aria-label="Choose AI"></button>${R.v === 'home' ? '<button type="button" class="b" id="spB" data-a="sp" aria-haspopup="true" aria-label="Choose space"></button>' : ''}<button type="button" class="b perm" id="permB" data-a="perm" aria-haspopup="true" aria-label="Permissions"></button><button type="button" class="b ico" data-a="cmds" aria-label="Commands and skills" title="Commands and skills">${ic('slash')}</button>${gauge.html}<span id="est" class="soft"></span><button class="b go send"></button></div></form><p class="why" id="why" aria-live="polite"></p>`;

/* ---------- sidebar ---------- */
function meterWord(a) {
  const x = info(a), w = tight(a), l = outUntil(a);
  return x.state === 'missing' ? 'Not installed' : x.state === 'signin' ? 'Sign in' : x.state === 'error' ? 'Problem' : l ? (l.resets ? `Back ${clock(l.resets)}` : 'Out') : w ? `${w.left}% left` : x.state === 'checking' ? 'Checking' : x.local ? 'On this PC' : 'Connected';
}
const meterSays = a => `${AI[a]}: ${meterWord(a)}, ${k(todayTokens(a))} tokens today`;
function meter(a) {
  const l = outUntil(a), word = meterWord(a), n = l ? 0 : tight(a)?.left;
  return `<button class="meter ${a}" data-a="usage" data-v="${a}" title="${esc(meterSays(a))}"><span class="ai">${ic(a)}<span class="w">${esc(AI[a])}</span></span>${n === undefined || l ? `<span class="w word">${word}</span>` : `${strand([[a, 0, n]], n)}<b class="w">${n}%</b>`}</button>`;
}
// A strand of cord. Each part is [AI, from, to] in percent; what is left over stays a thin thread.
const WAVE = 'M0 6C10 1 15 1 25 6S40 11 50 6 65 1 75 6 90 11 100 6', strand = (parts, bead) => `<span class="str" aria-hidden="true"><svg viewBox="0 0 100 12" preserveAspectRatio="none"><path d="${WAVE}"/>${parts.map(([a, from, to]) => `<path class="on" style="stroke:var(--${a});clip-path:inset(-4px ${100 - to}% -4px ${from}%)" d="${WAVE}"/>`).join('')}</svg>${bead > 0 && bead < 100 ? `<i style="left:${bead}%"></i>` : ''}</span>`;
// Today's tokens as one cord: each AI's share in its own colour.
function today() {
  const L = [...new Set([...order(), ...Object.keys(S.spent)])].filter(a => liveAI(a) && AI[a]).map(a => [a, todayTokens(a)]).filter(x => x[1]), all = L.reduce((n, x) => n + x[1], 0); let at = 0;
  return `<button class="today w" data-a="today" title="Tokens your AIs used through Plait today"><span>Used today</span><b>${k(all)} tokens</b>${strand(L.map(([a, n]) => [a, at, at += n / all * 100]))}</button>`;
}
// What is left on the plans. Wound up it is one line: each AI's mark, its percent and a short strand. Unwound it has names and today's tokens.
let plansOpen = localStorage.plans === 'open'; const PEEK = 6;
function peek(a, bare) {
  const x = info(a), l = outUntil(a), n = l ? 0 : tight(a)?.left, bad = l || ['missing', 'signin', 'error'].includes(x.state), word = l ? 'Out' : n !== undefined ? n + '%' : bad ? '!' : '';
  return `<button class="pk ${a}${bad || n <= 15 ? ' low' : ''}${n === undefined || l ? ' none' : ''}" data-a="usage" data-v="${a}" title="${esc(meterSays(a))}" aria-label="${esc(meterSays(a))}"><span class="ai">${ic(a)}${bare || !word ? '' : `<b>${word}</b>`}</span>${strand(n ? [[a, 0, n]] : [])}</button>`;
}
function plans() {
  const all = order(), low = a => outUntil(a) || tight(a)?.left <= 15, L = plansOpen ? all : [...all.filter(low), ...all.filter(a => !low(a))], few = L.length > PEEK ? L.slice(0, PEEK - 1) : L, more = L.length - few.length, tip = plansOpen ? 'Show less' : 'Show names and today’s tokens';
  return `<div class="left${plansOpen ? ' open' : ''}" id="left"><div class="ph1"><p class="cap w">Left on your plans</p><div class="peek" ${plansOpen ? 'inert' : ''}>${few.map(a => peek(a, few.filter(b => outUntil(b) || tight(b)).length > 3)).join('')}${more ? `<button class="pk" data-a="plans" title="${more} more">+${more}</button>` : ''}</div><button class="b ico" data-a="plans" aria-expanded="${plansOpen}" aria-label="Left on your plans" title="${tip}">${ic('chev')}</button></div><div class="pfull"${plansOpen ? '' : ' inert'}><div><div class="plans">${all.map(meter).join('')}</div>${today()}</div></div></div>`;
}
// The chats of a space, unfolded below it. Which ones are open is kept for next time.
let unfolded = new Set(); try { unfolded = new Set(JSON.parse(localStorage.unfolded || '[]')); } catch { /* all closed */ } let justOpened = '';
const FEW = 8;
function inside(s) {
  const L = all().filter(w => w.sp === s.id && tidy(w)); if (!L.length) return ''; const on = unfolded.has(s.id), shown = L.sort((a, b) => !!b.pin - !!a.pin).slice(0, FEW), cur = R.v === 'work' && L.find(w => w.id === R.id); if (cur && !shown.includes(cur)) shown[FEW - 1] = cur;
  return `<button class="b ico fold" data-a="fold" data-v="${s.id}" aria-expanded="${on}" aria-label="Chats in ${esc(s.name)}" title="${on ? 'Hide its chats' : 'Show its chats'}">${ic('chev')}</button>${on ? `<div class="kids ${justOpened === s.id ? 'grow' : ''}"><div>${strands([...shown.map(w => [last(w), R.v === 'work' && R.id === w.id, S.busy.includes(w.id)]), ...(L.length > shown.length ? [['', false, false]] : [])])}${shown.map(w => `<button class="kid" data-a="work" data-v="${esc(w.id)}"${w.t.length > 24 ? ` title="${esc(w.t)}"` : ''}${R.v === 'work' && R.id === w.id ? ' aria-current="page"' : ''}><span>${esc(w.t)}</span>${S.asks.some(a => a.work === w.id) ? '<em title="Needs your answer"></em>' : ''}</button>`).join('')}${L.length > shown.length ? `<button class="kid all" data-a="space" data-v="${s.id}"><span>All ${L.length} chats</span></button>` : ''}</div></div>` : ''}`;
}
function nav() {
  const st = S.settings, cur = c => c ? ' aria-current="page"' : '', un = all().filter(w => loose(w) && tidy(w)).length, out = chats().length + all().filter(w => w.web && !space(w.sp)).length, del = (S.bin || []).length, needs = new Set(S.asks.map(a => a.work));
  const away = w => S.busy.includes(w.id) && !(R.v === 'work' && R.id === w.id);
  const weave = L => {
    const ais = [...new Set(L.map(last))], a = ais[0], b = ais[1] || a;
    const tip = L.length === 1 ? `${AI[a]} is working` : `${L.length} chats running`;
    return `<span class="weave" title="${esc(tip)}" aria-label="${esc(tip)}"><svg viewBox="0 0 28 14" aria-hidden="true"><g class="wb"><path class="s2" style="stroke:var(--${b});opacity:${ais[1] ? .85 : .38}" d="M0 7Q7 12.5 14 7T28 7T42 7T56 7"/><path class="s1" style="stroke:var(--${a})" d="M0 7Q7 1.5 14 7T28 7T42 7T56 7"/></g></svg></span>`;
  };
  const unRun = all().filter(w => loose(w) && away(w));
  const autoRun = S.autos.map(a => works.get(a.last?.work)).filter(w => w && away(w));
  const toolUp = S.toolUpdates?.count || 0;
  document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; document.body.classList.toggle('slim', st.slim || narrow.matches);
  const down = $('spaces')?.scrollTop; blend($('nav'), `<div class="brand">${LOGO}<b>Plait</b><button class="b ico" data-a="slim" aria-label="Toggle sidebar" title="Toggle sidebar">${ic('side')}</button></div>
  <button class="nl" data-a="home" title="New"${cur(R.v === 'home')}>${ic('pen')}<span>New</span></button><button class="nl" data-a="find" title="Find">${ic('find')}<span>Find</span><kbd>Ctrl K</kbd></button>
  <button class="nl" data-a="tools" title="${toolUp ? `Plugins and tools — ${toolUp} ${toolUp === 1 ? 'update' : 'updates'} available` : 'Plugins and tools'}"${cur(R.v === 'tools')}>${ic('plug')}<span>Plugins and tools</span>${toolUp ? '<em class="up" title="Updates available"></em>' : ''}</button>
  <button class="nl" data-a="autos" title="${autoRun.length ? `Automations — ${autoRun.length} running` : 'Automations'}"${cur(R.v === 'autos')}>${ic('auto')}<span>Automations</span>${S.autos.some(a => needs.has(a.last?.work)) ? '<em title="Needs your answer"></em>' : autoRun.length ? weave(autoRun) : ''}</button>
  ${un || (lift && !lift.web) ? `<button class="nl" data-drop="" data-a="space" data-v="" title="${unRun.length ? `Unfiled — ${unRun.length === 1 ? `${AI[last(unRun[0])]} is working` : `${unRun.length} chats running`}` : 'Unfiled'}"${cur(R.v === 'space' && !R.id)}>${ic('tray')}<span>Unfiled</span>${unRun.length ? weave(unRun) : `<kbd>${un || ''}</kbd>`}</button>` : ''}
  ${`<button class="nl" ${lift?.web ? 'data-drop=""' : ''} data-a="chats" title="Synced chats"${cur(R.v === 'chats' || (R.v === 'work' && work()?.chat))}>${ic('sync')}<span>Synced chats</span>${out ? `<kbd>${out}</kbd>` : ''}</button>`}
  ${del || R.v === 'bin' ? `<button class="nl" data-a="bin" title="Deleted chats"${cur(R.v === 'bin')}>${ic('bin')}<span>Deleted chats</span><kbd>${del || ''}</kbd></button>` : ''}
  <div class="sph"><span>Your spaces</span><button class="b ico plus" data-a="newsp" aria-label="New space" title="New space">${ic('plus')}</button></div>
  <ul id="spaces">${st.spaces.map(s => { const spRun = all().filter(w => w.sp === s.id && away(w)), ask = all().some(w => w.sp === s.id && needs.has(w.id)); const tip = spRun.length ? `${s.name} — ${spRun.length === 1 ? `${AI[last(spRun[0])]} is working` : `${spRun.length} chats running`}` : s.name; return `<li data-id="${s.id}" data-drop="${s.id}"><button class="nl${spRun.length ? ' live' : ''}" data-a="space" data-v="${s.id}" title="${esc(tip)}"${cur((['space', 'vault'].includes(R.v) && R.id === s.id) || (R.v === 'work' && work()?.sp === s.id))}>${spIcon(s)}<span>${esc(s.name)}</span>${ask ? '<em title="Needs your answer"></em>' : spRun.length ? weave(spRun) : ''}</button><button class="b ico edit" data-a="editsp" data-v="${s.id}" aria-label="Customize ${esc(s.name)}" title="Customize">${ic('more')}</button>${inside(s)}</li>`; }).join('')}${lift ? `<li data-drop="+"><span class="nl">${ic('plus')}<span>New space</span></span></li>` : ''}</ul>
  <div class="room">${plans()}
  <button class="nl" data-a="settings" data-key="Ctrl ," title="Settings"${cur(R.v === 'settings')}>${ic('tune')}<span>Settings</span></button></div>`); if (down) $('spaces').scrollTop = down;
}

/* ---------- lists ---------- */
function status(w) {
  if (w.chat) return `${APP[w.ai]}${w.cwd ? ', ' + w.cwd.split(/[\\/]/).filter(Boolean).pop() : ''}`;
  if (S.asks.some(a => a.work === w.id)) return 'Needs your answer';
  if (S.busy.includes(w.id)) return `${AI[last(w)]} is working`;
  if (w.limit) return `${AI[w.limit.ai]} reached its limit. Ready to continue.`;
  return (w.due ? `Due ${due(w.due)}. ` : '') + (w.last || names(w));
}
const row = (w, spot) => { const live = !w.chat && S.busy.includes(w.id), c = cord(w, live); return `<button class="row ${held.has(w.id) ? 'held' : ''} ${live ? `running ${last(w)}` : ''}" data-a="work" data-v="${esc(w.id)}"><span><strong>${w.pin ? ic('up', 'pin') : ''}${esc(w.t)}</strong><small>${spot?.t ? lit(spot.t) : esc(status(w))}</small></span>${c}<time>${when(w.at || w.created)}</time></button>`; };
const words = () => $('q').value.toLowerCase().split(/\s+/).filter(x => /[\p{L}\p{N}]/u.test(x));
const lit = t => { const ws = words().map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return ws.length ? t.split(new RegExp(`(${ws.join('|')})`, 'gi')).map((x, i) => i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)).join('') : esc(t); };
function groups(L) {
  const top = L.filter(w => w.pin); if (top.length) { const rest = L.filter(w => !w.pin); return [['Pinned', top], ...(rest.length ? groups(rest) : [])]; }
  const g = S.settings.group, key = w => g === 'label' ? w.label || 'No label' : g === 'ai' ? names(w) : g === 'due' ? (w.due ? 'Due ' + due(w.due) : 'No due date') : '', m = new Map;
  if (g === 'due') L = [...L].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  L.forEach(w => m.set(key(w), [...(m.get(key(w)) || []), w])); return [...m];
}

/* ---------- one piece of work ---------- */
const usageLine = m => m.tokens ? `<span title="Tokens. In includes the AI's own instructions and plugins. Cached text was already read earlier and costs less.">${k(m.tokens.in - m.tokens.cached)} in, ${k(m.tokens.out)} out${m.tokens.cached ? `, ${k(m.tokens.cached)} cached` : ''}${m.model ? ` · ${esc(m.model)}` : ''}</span>` : '';
function message(m, ai, id, recallable) {
  if (m.r === 'files') return filesCard(m) + shots.files({ ...m, ai: m.ai || ai }) + view.files(m);
  if (m.r === 'plan') { const n = (m.list || []).filter(p => p.state === 'done').length; return m.list?.length ? `<details class="did planc ${ai}" ${n < m.list.length ? 'open' : ''}><summary class="soft">${ic('ok')}${n === m.list.length ? `Plan done, ${n} steps` : `Plan, ${n} of ${m.list.length} done`}${ic('chev', 'chev')}</summary>${threads.plan(m.list)}</details>` : ''; }
  if (m.r === 'fold') return `<p class="did soft" title="This chat had grown long, so ${esc(AI[m.ai])} goes on from short notes. That keeps answers quick and uses less of your plan. Everything here stays, and it can look up older messages.">${ic('fold')} ${esc(AI[m.ai])} now goes on from notes: ${k(m.from)} tokens became ${k(m.to)}.</p>`;
  if (m.r === 'note') return `<p class="did soft">${ic('back')} ${esc(m.t.split('.')[0])}.</p>`;
  if (m.r === 'check') return `<details class="did chk"><summary class="soft">${ic(m.ok ? 'ok' : 'shut')}${m.ok ? 'Check passed' : 'Check failed'}: ${esc(clip(m.t, 60))}${ic('chev', 'chev')}</summary><pre class="diff out">${esc(m.out || 'It printed nothing.')}</pre></details>`;
  if (m.r === 'you') { const pics = shots.mine(m), other = (m.files || []).filter(n => !pics || !shots.is(n)), long = m.t.length > 1400 || m.t.split('\n').length > 16; const re = recallable && !!redoing(); if (re) recallable = false; const from = m.from?.board || m.from?.job ? `<p class="from-th"><span class="soft">${ic('coord')} ${m.from.job ? `From the coordinator, ${esc(m.from.job)}` : 'Reports, sent by Plait'}</span></p>` : m.from ? `<p class="from-th ${esc(m.from.ai)}"><button class="b" data-a="thread" data-v="${esc(m.from.ref)}" title="Open this thread">${ic(m.from.ai)}<span>From thread: ${esc(m.from.part)}</span></button></p>` : ''; return `${from}<div class="msg you ${long ? 'long' : ''} ${re ? 'redo' : ''}" id="${id}"${long ? ' data-a="unfold"' : ''}>${esc(m.t)}${other.length ? `<small>${ic('file')}${other.map(esc).join(', ')}</small>` : ''}</div>${long ? longs.button(m.t, id) : ''}${pics}${recallable ? `<div class="you-acts">${recallable ? `<button class="b recall" data-a="recall" title="Edit this message and send it again">${ic('pen')}<span>Recall &amp; edit</span></button>` : ''}</div>` : ''}`; }
  if (m.r === 'again') return threads.back(m, id);
  if (m.r === 'aside') return `<details class="aside ${m.ai}" ${m.live || m.by === 'you' ? 'open' : ''}><summary>${nm(m.ai)} <span class="soft">${m.part ? esc(m.part) : m.by === 'you' ? 'answered on the side' : `was asked by ${esc(AI[m.by])}`}</span>${ic('chev', 'chev')}</summary>${m.by === 'you' ? '' : `<p class="soft q">${esc(m.q)}</p>`}<div class="msg md ${m.live ? 'wait' : ''}" id="${id}">${md(m.t, { live: m.live, shown: m.shown })}</div>${m.error ? `<p class="soft">${esc(m.error)}</p>` : ''}${m.wrote?.length ? `<small class="soft">${ic('file')}Changed ${m.wrote.map(p => esc(p.split(/[\\/]/).pop())).join(', ')}</small>` : ''}<p class="tok">${usageLine(m)}${m.live || !m.t ? '' : `<button class="b ico" data-a="copyMsg" data-v="${id}" aria-label="Copy" title="Copy">${ic('copy')}</button>`}</p></details>`;
  return `<div class="msg md ${ai} ${m.live ? 'wait' : ''}" id="${id}">${md(m.t, { live: m.live, shown: m.shown })}</div>${m.live ? '' : `<p class="tok">${usageLine(m)}${notes(m)}${m.cut ? '<span>Stopped early</span>' : ''}<button class="b ico" data-a="copyMsg" data-v="${id}" aria-label="Copy" title="Copy">${ic('copy')}</button></p>`}`;
}
const seen = new WeakMap(); // drawn text of a finished message, kept while the message lives
// Steps in words: "Read 3 files, ran 2 commands".
const stepRow = x => { const d = doing(x), path = ['read', 'write', 'look'].includes(d.kind) && x.t ? ` data-path="${esc(x.t)}" title="${esc(x.t)}"` : ''; return `<p${path}>${ic(d.icon)}<span><b>${esc(d.did)}</b> ${esc(d.what)}</span></p>`; };
function stepsText(L) {
  const D = L.map(doing); if (D.length === 1) return clip(`${D[0].did} ${D[0].what}`.trim(), 90); const by = new Map; for (const d of D) by.set(d.kind, [...(by.get(d.kind) || []), d]);
  const n = (v, one) => `${v} ${one}${v === 1 ? '' : 's'}`, say = (kind, L) => { const own = new Set(L.map(d => d.what)).size; return ({ read: () => `Read ${n(own, 'file')}`, look: () => `Looked at ${n(own, 'picture')}`, write: () => `Changed ${n(own, 'file')}`, run: () => `Ran ${n(L.length, 'command')}`, find: () => 'Searched the files', web: () => 'Searched the web', open: () => `Opened ${n(own, 'web page')}` }[kind] || (() => kind === 'other' ? `Used ${n(L.length, 'tool')}` : L[0].did))(); };
  const T = [...by].map(([k, L]) => say(k, L)); return clip(T.map((t, i) => i ? t[0].toLowerCase() + t.slice(1) : t).join(', '), 110);
}
function body(s, si, skip = 0, lastYou = -1) {
  const h = [], th = s.m.some(m => m.th || m.r === 'again'), planned = s.m.some(m => m.r === 'plan'), hide = m => m.kid || (th && ['run_agents', 'ask_ai', 'pass_on'].includes(toolKind(m.name))) || (planned && toolKind(m.name) === 'plan'); // the cards say it better
  for (let i = Math.max(0, skip); i < s.m.length; i++) {
    if (s.m[i].th) { const L = [], ids = []; while (s.m[i]?.th) { ids.push(`m-${si}-${i}`); L.push(s.m[i++]); } i--; const kids = m => L.filter(x => x.up === m.ref), order = L.filter(m => !L.some(x => x.ref === m.up)).flatMap(function all(m) { return [m, ...kids(m).flatMap(all)]; }); h.push(threads.card(order, order.map(m => ids[L.indexOf(m)]))); continue; }
    if (s.m[i].r !== 'tool') { const m = s.m[i], id = `m-${si}-${i}`; let x = m.r === 'page' ? view.card(m, id) : m.r === 'you' ? undefined : seen.get(m); if (x === undefined) { x = message(m, s.ai, id, m.r === 'you' && i === lastYou); if (!m.live && m.r !== 'you') seen.set(m, x); } h.push(x); continue; }
    let t = []; while (s.m[i]?.r === 'tool') t.push(s.m[i++]); i--; const pics = shots.steps(t, s.ai); t = t.filter(m => !hide(m)); if (!t.length) { if (pics) h.push(pics); continue; }
    h.push(`<details class="did steps"><summary class="soft">${ic(doing(t.at(-1)).icon)}${esc(stepsText(t))}${ic('chev', 'chev')}</summary>${t.map(stepRow).join('')}</details>`); if (pics) h.push(pics);
  }
  return h;
}
// What the AI does at this moment, in one line, with its thoughts below when it shows them. Kept out of sync(), because it changes all the time.
const thought = {};
function nowOf(w) {
  const m = w.segs.at(-1).m.findLast(m => m.r !== 'plan' && !m.btw && !(m.r === 'aside' && !m.th) && m.r !== 'note'), t = thought[w.id] || '';
  if (m?.r !== 'tool') { const n = threads.out().length; if (n) return { icon: 'who', say: n === 1 ? 'Waiting for one thread' : `Waiting for ${n} threads`, t: '' }; if (m?.th) return { icon: 'pen', say: 'Putting the results together', t }; }
  if (t) return { icon: 'spark', say: 'Thinking', t }; if (m?.r !== 'tool') return { icon: 'spark', say: 'Getting started', t: '' };
  const d = doing(m); return { icon: d.icon, say: clip(`${d.now} ${d.what}`.trim(), 140), t: '' };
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
      h = `<div class="cross ${s.ai} ${fresh && i === w.segs.length - 1 ? 'new' : ''}"><svg viewBox="0 0 44 72" aria-hidden="true">${ks.map(a => { const p = L[i - 1][a], q = L[i][a], wd = v => v ? 2 : 5; return ribbon(p === q ? [[0, x(p), wd(p)], [72, x(p), wd(p)]] : bend(0, 72, x(p), x(q), wd(p), wd(q)), { ai: a, down: true, cls: 'cross-p' }); }).join('')}</svg><p>${nm(s.ai)} <span class="soft">continued from ${AI[w.segs[i - 1].ai]}</span></p></div>`;
    } else h = `<div class="cross"><span></span><p style="padding:8px 0">${nm(s.ai)} <span class="soft">started this</span></p></div>`;
    return h + `<section class="seg" aria-label="${AI[s.ai]}"><div class="lane" aria-hidden="true"><svg>${Object.keys(L[i]).map(a => { const v = L[i][a] ? 2 : 5; return `<rect fill="var(--${a})" x="${x(L[i][a]) - v / 2}" width="${v}" height="100%"/>${i === w.segs.length - 1 ? `<circle fill="var(--${a})" cx="${x(L[i][a])}" cy="100%" r="${v / 2}"/>` : ''}`; }).join('')}</svg></div><div class="says"></div></section>`;
  });
}
const notes = m => m.note ? `<span>${esc(m.note)}</span>` : '';
function askCard(a) {
  if (a.kind === 'auto') return autoCard(a);
  if (a.kind === 'connect') return connectCard(a);
  if (a.kind === 'team') return `<section class="hand ${a.ai}" aria-label="Permission"><h2>${AI[a.ai]} wants to ${a.jobs ? `start ${a.tasks.length === 1 ? 'a job' : `${a.tasks.length} jobs`}` : `open ${a.tasks.length === 1 ? 'a thread' : `${a.tasks.length} threads`}`}</h2><ul class="team">${a.tasks.map(t => `<li><details><summary>${nm(t.ai)}<span>${esc(t.title)}<small>${[t.model ? esc(t.model) : ({ light: 'Small model', heavy: 'Strong model' })[t.level] || '', t.files?.length ? `writes ${esc(t.files.join(', '))}` : 'only reads'].filter(Boolean).join(' · ')}</small></span>${ic('chev', 'chev')}</summary><p>${esc(t.brief)}</p></details></li>`).join('')}</ul><p class="soft">Each one uses its own plan. ${a.jobs ? 'It runs in a chat of its own, with the same tools and permissions as any chat here.' : a.tasks.some(t => t.files?.length) ? 'They can write only the files shown, and run no commands.' : 'None of them can change your files.'}${!a.jobs && a.tasks.some(t => BUILT.includes(t.ai)) ? ` ${[...new Set(a.tasks.map(t => t.ai).filter(x => BUILT.includes(x)))].map(x => AI[x]).join(', ')} can read this work’s folder and search the web.` : ''}</p><div class="acts"><button class="b go" data-a="yes" data-v="${a.id}">Start</button>${a.canAlways ? `<button class="b up" data-a="always" data-v="${a.id}" title="For threads that only read">Always in this chat</button>` : ''}<button class="b" data-a="no" data-v="${a.id}">${a.jobs ? 'Not now' : 'Do it without them'}</button></div></section>`;
  if (a.kind === 'question') return `<form class="hand ${a.ai}" data-ask="${a.id}"><h2>${AI[a.ai]} has a question</h2>${a.questions.map((q, i) => `<fieldset data-q="${esc(q.id)}"><legend>${esc(q.text)}</legend>${q.options.map(o => `<label class="op"><input type="${q.many ? 'checkbox' : 'radio'}" name="q${i}" value="${esc(o.label)}"><span>${esc(o.label)}${o.note ? `<small>${esc(o.note)}</small>` : ''}</span></label>`).join('')}<input class="fld" name="own" placeholder="Or write your own answer" aria-label="Your own answer"></fieldset>`).join('')}<div class="acts"><button class="b go">Answer</button><button type="button" class="b up" data-a="no" data-v="${a.id}">Skip</button></div></form>`;
  return `<section class="hand ${a.to || a.ai}" aria-label="Permission"><h2>${a.kind === 'relay' ? `${AI[a.ai]} wants to ask ${AI[a.to]}` : `${AI[a.ai]} wants to use: ${esc(a.name)}`}</h2>${a.detail && a.detail !== a.full ? `<p class="soft">${esc(a.detail)}</p>` : ''}${a.diff?.length ? `${a.diff.map(diffView).join('')}<details class="raw"><summary class="soft">Exactly what it sends${ic('chev', 'chev')}</summary><pre>${esc(a.full)}</pre></details>` : `<pre>${esc(a.full)}</pre>`}${a.kind === 'relay' ? `<p class="soft">This text goes to ${AI[a.to]} and uses that plan.</p>` : ''}<div class="acts"><button class="b go" data-a="yes" data-v="${a.id}" title="Allow once" data-key="Alt Y">Allow once</button>${a.canAlways ? `<button class="b up" data-a="always" data-v="${a.id}">${a.kind === 'relay' ? `Always ask ${AI[a.to]} here` : ({ files: 'Allow all file changes in this work', work: 'Allow in this work', tool: 'Allow this tool in this work', hands: 'Allow all its steps in this work', site: 'Allow this site in this work' })[a.scope] || 'Allow this exact action in this work'}</button>`.replace('in this work<', a.repeats ? 'in this automation<' : 'in this work<') : ''}<button class="b" data-a="no" data-v="${a.id}" title="Don't allow" data-key="Alt N">Don't allow</button></div></section>`;
}
function limitCard(w) {
  const next = order().filter(a => a !== w.limit.ai && usable(a)), n = pick.next || next[0];
  const selfB = w => w.limit.resets ? `<button class="b ${w.resume ? '' : 'up'}" data-a="later" aria-pressed="${!!w.resume}">${ic('sync')}${w.resume ? 'Will continue by itself. Cancel' : 'Continue by itself then'}</button>` : '';
  if (!n) return `<section class="hand"><h2>${AI[w.limit.ai]} has reached its limit ${until(w.limit)}</h2><p class="soft">No other AI is ready. Connect one in the sidebar, or wait.</p><div class="acts">${selfB(w)}<button class="b up" data-a="wait">${ic('clock')}Wait</button></div></section>`;
  return `<section class="hand ${n}" aria-label="Continue with another AI"><h2>${AI[w.limit.ai]} is out ${until(w.limit)}. Continue with ${AI[n]}?</h2><p class="soft">Next in your order${tight(n) ? `, ${tight(n).left}% of its plan left` : ''}. It can open the same files.</p><textarea id="brief" aria-label="Brief for the next AI"></textarea><p class="soft" id="briefN"></p><div class="acts"><button class="b go" data-a="cont" data-v="${n}">${ic(n)}Continue with ${AI[n]}</button>${selfB(w)}<button class="b up" data-a="wait">${ic('clock')}Wait for ${AI[w.limit.ai]}</button>${next.filter(a => a !== n).map(a => `<button class="b" data-a="nextai" data-v="${a}">Use ${AI[a]} instead</button>`).join('')}</div></section>`;
}
async function fillBrief(w, ai) { const c = await plait.preview(w.id, ai); if (!$('brief')) return; $('brief').value = c.brief; $('briefN').textContent = `Sent with the last ${c.count} messages${c.older ? ` and notes on ${c.older} older ones` : ''}, about ${k(c.tokens)} tokens.`; }

/* ---------- pages ---------- */
let shell = '';
function draw(enter) {
  const seats = enter ? null : seatsNow(); nav(); const m = $('main'), st = $('stage'), was = $('ask') && draw.page, at = $('ask')?.selectionStart, had = document.activeElement?.id === 'ask', y = m.scrollTop, low = m.scrollHeight - m.scrollTop - m.clientHeight < 90;
  const oldBrief = !enter && $('brief')?.value;
  if (R.v === 'work' && !work()) R = { v: 'home' };
  if (R.v === 'vault' && !memory.has(space(R.id))) R = space(R.id) ? { v: 'space', id: R.id } : { v: 'home' };
  if (R.v !== 'work') { side.leave(); shell = ''; } memory.leave();
  if (R.v === 'home') {
    const L = all().filter(tidy).sort((x, y) => !!y.pin - !!x.pin).slice(0, 6), C = chats().slice(0, L.length > 3 ? 3 : 6);
    m.innerHTML = `<div class="home"><h1>What are you working on?</h1>${comp('Ask anything, or type / for commands')}${firstAIs(L.length)}${L.length ? `<div class="sec">Pick up where you left off</div>${L.map(w => row(w)).join('')}` : ''}${S.settings.spaces.length || firstAIs(L.length) ? '' : `<div class="sec">Make your first space</div><p class="soft">A space keeps one course or project together, whichever AI you use. You can change everything later.</p><div class="acts">${[['Assignments', 'book', 145], ['Research', 'compass', 300], ['Coding', 'code', 255]].map(([n, i, h]) => `<button class="b up" data-a="first" data-v="${n}|${i}|${h}"><span class="sp" style="--h:${h};display:flex">${ic(i)}</span>${n}</button>`).join('')}</div>`}${C.length ? `<div class="sec">From your AI programs</div>${C.map(w => row(w)).join('')}` : ''}</div>`;
  } else if (R.v === 'space') {
    const s = space(R.id), L = all().filter(w => (s ? w.sp === s.id && !coord.mine(w) : loose(w)) && tidy(w)); if ($('sab') && document.activeElement === $('sab') && !enter) return;
    m.innerHTML = `<div class="page parts"><div class="ph">${s ? `<svg class="i sp" style="--h:${s.h}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[s.icon]}"/></svg>` : ic('tray')}<h1>${s ? esc(s.name) : 'Unfiled'}</h1><div class="r"><button class="b" data-a="group" aria-haspopup="true">Group by ${({ label: 'label', ai: 'AI', due: 'due date', none: 'nothing' })[S.settings.group]}${ic('chev', 'chev')}</button>${s ? `<button class="b up" data-a="editsp" data-v="${s.id}">Customize</button><button class="b ico" data-a="spmore" aria-label="More" title="More" aria-haspopup="true">${ic('more')}</button>` : ''}</div></div>${s ? coord.choice(s) + comp(coord.on(s) ? 'Tell the coordinator what you want done' : 'Start something in ' + s.name) + memory.peek(s) + coord.panel(s) + about(s) : ''}${L.length ? groups(L).map(([n, v]) => `${n ? sec(esc(n), v.length) : '<div style="height:24px"></div>'}${v.map(w => row(w)).join('')}`).join('') : s && coord.jobs(s.id).length ? '' : '<p class="empty">Nothing here yet. Write your first message above and it will be kept in this space.</p>'}</div>`;
  } else if (R.v === 'chats') {
    const L = [...chats(), ...all().filter(w => w.web && !space(w.sp))].filter(w => !from || w.segs[0].ai === from).sort((x, y) => y.at - x.at), days = new Map; L.slice(0, many).forEach(w => days.set(when(w.at), [...(days.get(when(w.at)) || []), w]));
    m.innerHTML = `<div class="page parts ${from}"><div class="ph">${ic('sync')}<h1>Synced chats</h1><div class="r"><button class="b up" data-a="syncset">Sync settings</button></div></div><p class="soft lead">Chats from the AI programs on this computer, kept up to date while Plait runs. Drag one onto a space to keep it there.</p>${webChats.page()}
    <div class="seg3" role="group" aria-label="AI"><button class="b" data-a="from" data-v="" aria-pressed="${!from}">All</button>${BUILT.filter(a => S.chats[a].length || L.some(w => w.segs[0].ai === a)).map(a => `<button class="b" data-a="from" data-v="${a}" aria-pressed="${from === a}">${nm(a)}</button>`).join('')}</div>
    ${[...days].map(([d, v]) => `${sec(d, v.length)}${v.map(w => row(w)).join('')}`).join('') || ''}${L.length > many ? `<div class="acts"><button class="b up" data-a="moreChats">Show older chats</button></div>` : ''}</div>`;
  } else if (R.v === 'bin') {
    const L = [...(S.bin || [])].sort((a, b) => (b.deleted || 0) - (a.deleted || 0)), days = new Map;
    L.forEach(w => { const d = when(w.deleted || w.at || w.created); days.set(d, [...(days.get(d) || []), w]); });
    const item = w => `<div class="row bin-row" data-v="${esc(w.id)}"><span><strong>${esc(w.t)}</strong><small>${esc(space(w.sp)?.name || (w.web ? 'Synced chats' : 'Unfiled'))}</small></span>${w.segs?.length ? cord(w) : ''}<div class="bin-acts"><button class="b up" data-a="restore" data-v="${esc(w.id)}">Restore</button><button class="b ico" data-a="purge" data-v="${esc(w.id)}" aria-label="Delete permanently" title="Delete permanently">${ic('bin')}</button></div></div>`;
    m.innerHTML = `<div class="page parts"><div class="ph">${ic('bin')}<h1>Deleted chats</h1>${L.length ? '<div class="r"><button class="b" data-a="purgeAll">Delete all</button></div>' : ''}</div><p class="soft lead">Restore a chat, or delete it for good. Files the AIs made stay in their folder.</p>
    ${[...days].map(([d, v]) => `${sec(d, v.length)}${v.map(item).join('')}`).join('') || '<p class="empty">No deleted chats.</p>'}</div>`;
  } else if (R.v === 'vault') memory.page(m);
  else if (R.v === 'tools') toolsPage(m);
  else if (R.v === 'autos') autosPage(m, enter);
  else if (R.v === 'settings') settingsPage(m);
  else {
    const w = work(), s = space(w.sp), asks = S.asks.filter(a => a.work === w.id), busy = S.busy.includes(w.id), live = w.segs.at(-1).m.some(x => x.live && x.r === 'ai'), total = spent(w);
    const top = `<button class="b ico back" data-a="space" data-v="${s ? s.id : ''}" aria-label="Back to ${s ? esc(s.name) : 'Unfiled'}">${ic('back')}</button><h1>${esc(w.t)}</h1>${total ? `<span class="soft t" title="Tokens used by this work, in and out, without cached text">${k(total)} tokens</span>` : ''}<div class="r"><button class="b t" data-a="move" aria-haspopup="true">${spIcon(s)}${s ? esc(s.name) : 'Unfiled'}</button><button class="b t" data-a="label" aria-haspopup="true">${ic('tag')}${esc(w.label || 'Add label')}</button>${side.button()}<button class="b ico" data-a="more" aria-label="More" title="More" aria-haspopup="true">${ic('more')}</button></div>`, out = w.limit && !busy && !usable(w.limit.ai) && !redoing(), dock = !out, key = w.id + dock;
    if (enter || shell !== key) { shell = key; m.innerHTML = `<div class="col"><div class="top"></div><div class="talk"></div>${dock ? `<div class="dock">${comp('Reply, or switch AI and keep going')}</div>` : ''}</div>`; }
    const talk = m.querySelector('.talk'); sync(m.querySelector('.top'), [top]);
    sync(talk, [...thread(w), `${busy && !live && !asks.length ? `<div class="now ${last(w)}" id="now" role="status"><i></i><b></b><details hidden><summary><span></span></summary><div></div></details></div>` : ''}`, ...asks.map(askCard), `${w.error ? `<section class="hand"><h2>${cutOff(w) ? 'The answer is not finished' : 'That did not work'}</h2><p class="soft">${esc(w.error)}</p><div class="acts"><button class="b up" data-a="retry">${cutOff(w) ? 'Continue' : 'Try again'}</button><button class="b" data-a="clearErr">Dismiss</button></div></section>` : ''}`, out ? limitCard(w) : '', queueCard(w, busy)]);
    const says = talk.querySelectorAll('.says'); let skip = enter && !jump ? w.segs.reduce((n, s) => n + s.m.length, 0) - 30 : 0; const early = skip > 0; // the last screens first, the rest once they are on screen
    let lySeg = -1, lyIdx = -1;
    if (!w.chat) for (let i = w.segs.length - 1; i >= 0; i--) { const j = w.segs[i].m.findLastIndex(m => m.r === 'you' && !m.btw); if (j >= 0) { lySeg = i; lyIdx = j; break; } }
    w.segs.forEach((s, i) => { sync(says[i], body(s, i, skip, i === lySeg ? lyIdx : -1)); skip -= s.m.length; });
    if (early) requestIdleCallback(() => { if (R.v !== 'work' || R.id !== w.id) return; const up = m.scrollHeight - m.scrollTop, end = up - m.clientHeight < 90; draw(); m.scrollTop = end ? 1e7 : m.scrollHeight - up; if (end) requestAnimationFrame(() => { m.scrollTop = 1e7; }); }, { timeout: 500 });
    longs.keep(); threads.paint(); paintNow(); side.draw(); if (out && !oldBrief) fillBrief(w, pick.next || document.querySelector('[data-a=cont]')?.dataset.v || w.limit.ai);
  }
  const box = $('ask'); if (box && (was !== page() || !box.value)) box.value = draft().t; draw.page = page();
  if (enter) { unfind(); $('slash').classList.remove('open'); m.firstElementChild.classList.add('in'); m.scrollTop = R.v === 'work' ? 1e7 : 0; if (R.v === 'work') { requestAnimationFrame(() => { m.scrollTop = 1e7; }); $('ask')?.focus({ preventScroll: true }); } }
  else { m.scrollTop = low && R.v === 'work' ? 1e7 : y; if (box && had && was === page()) { box.focus({ preventScroll: true }); box.setSelectionRange(at, at); } if (oldBrief && $('brief')) $('brief').value = oldBrief; }
  if (seats) settle(seats); fresh = false; paint(); view.draw(); inFront(); if (enter && jump) requestAnimationFrame(() => requestAnimationFrame(land));
}
const kindOf = a => S.settings.custom.find(c => c.id === a)?.kind;
const connectText = a => { const s = info(a).state; if (kindOf(a) && s === 'missing') return 'OpenCode is not on this computer yet. Plait can install it for you, without an account.'; if (!BUILT.includes(a) && s !== 'error') return s === 'signin' ? 'Needs a key. Open Settings, choose this AI and press Edit.' : ''; return s === 'missing' ? `${({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity CLI' })[a]} is not on this computer yet. Plait uses it to reach ${AI[a]}, and can install it for you.` : s === 'signin' ? `Sign in with your ${({ claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Google' })[a]} account in your browser. Plait never sees your password.` : s === 'error' ? esc(clip(info(a).error || 'Something went wrong.', 260)) : ''; };

/* ---------- record ---------- */
function statement(w) {
  return `AI use in "${w.t}"\n\n` + w.segs.map(s => { const y = s.m.filter(m => m.r === 'you'), mod = s.m.find(m => m.model)?.model; return `${AI[s.ai]}${mod ? ` (${mod})` : ''}, ${new Date(s.m[0].at).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}. I asked: ${y.map(m => `"${clip(m.t, 160)}"`).join('; ')}` + s.m.filter(m => m.r === 'aside').map(m => `\n${AI[m.ai]} was also asked on the side.`).join(''); }).join('\n\n') + '\n\nWhat I checked and changed: [write this yourself]';
}
/* ---------- what the message box asks for ---------- */
const askBox = {
  known: n => plaitCmds().some(([x]) => x === n.toLowerCase()) || info(plan().ai).commands.some(c => c.name === n),
  openLink: url => view.web(url), note: text => toast(text), enterSends: () => S.settings.enter !== 'ctrl',
  async onLongPaste(x) { const d = draft(); d.f.push(await plait.keepPaste(x)); d.at = Date.now(); storeDrafts(); paint(); },
  look(p, f) { if (!f?.image) return false; const L = [...document.querySelectorAll('#clips .leaf.pic')].map(e => ({ src: e.querySelector('img').src, n: e.querySelector('b').textContent, el: e })); shots.show(L, Math.max(0, L.findIndex(x => x.src === f.image))); return true; },
  peek: p => plait.peekPaste(p), read: p => plait.readPaste(p), drop: p => { const d = draft(); d.f = d.f.filter(f => f !== p); storeDrafts(); paint(); },
};

// What you sent while an AI works. It reads a plain message at its next step. The rest waits until the answer is done.
const queueCard = (w, busy) => {
  const L = (w.queue || []).map((q, i) => [q, i]), now = L.filter(([q]) => busy && q.now), rest = L.filter(([q]) => !busy || !q.now);
  const part = (title, L, item) => L.length ? `<p class="soft">${title}</p>${L.map(item).join('')}` : '';
  return L.length ? `<section class="queue" aria-label="Waiting to be read">${part(`${AI[now[0]?.[0].ai]} reads this ${now.length && now[0][0].ai === 'gemini' && S.asks.some(a => a.work === w.id) ? 'after your answer' : 'at its next step'}`, now, ([q]) => `<div>${longs.line(q.text)}<button class="b ico" data-a="backNow" data-v="${q.id}" aria-label="Take back and edit" title="Take back and edit">${ic('pen')}</button><button class="b ico" data-a="dropNow" data-v="${q.id}" aria-label="Take back" title="Take back">${ic('shut')}</button></div>`)}${part(busy ? 'Next, when this answer is done' : 'Waiting', rest, ([q, i]) => `<div>${longs.line(q.text)}${busy ? '' : `<button class="b up" data-a="unwait" data-v="${i}">Send now</button>`}<button class="b ico" data-a="editQueue" data-v="${i}" aria-label="Recall and edit" title="Recall and edit">${ic('pen')}</button><button class="b ico" data-a="unqueue" data-v="${i}" aria-label="Remove" title="Remove">${ic('shut')}</button></div>`)}</section>` : '';
};

/* ---------- slash menu ---------- */
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, '-').replace(/^-|-$/g, ''); // the same rule as src/lib.js
const plaitCmds = () => [...allSkills().map(s => [s.name, s.about]), ['btw', 'Ask something quick on the side, even while an AI is working'], ['compact', 'Let the AI go on from short notes, when a chat has grown long'], ...order().filter(a => ['ready', 'checking'].includes(info(a).state)).map(a => ['ask ' + slug(AI[a]), `Ask ${AI[a]} on the side`])];
let hot = 0;
function slash() {
  const t = $('ask'), box = $('slash'), k = t && t.selectionStart === t.selectionEnd && composer.token(t.value, t.selectionStart), m = k ? [0, k.mark, k.q] : t && t.value.match(/^([/@])([^\n]*)$/); slash.at = k || null; const first = !k?.from; if (!m || document.activeElement !== t) return box.classList.remove('open');
  const q = m[2].toLowerCase(), ai = plan().ai;
  const own = plaitCmds().filter(([n]) => first || m[1] === '@' || !n.startsWith('ask ')).filter(([n]) => m[1] === '@' ? n.startsWith('ask ' + q) : n.startsWith(q)).map(([n, d]) => ({ v: m[1] === '@' ? '@' + n.slice(4) : '/' + n, d, own: 1 }));
  const its = m[1] === '@' || q.includes(' ') ? [] : info(ai).commands.filter(c => c.name !== 'compact' && c.name.toLowerCase().includes(q)).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 40).map(c => ({ v: '/' + c.name, d: c.about }));
  const L = [...own, ...its]; if (!L.length || (!k && L.some(x => t.value.startsWith(x.v + ' ')))) return box.classList.remove('open');
  hot = Math.min(hot, L.length - 1); const head = i => i === 0 && own.length ? '<p class="lbl">Plait, across your AIs</p>' : i === own.length ? `<p class="lbl">${AI[ai]} skills and commands</p>` : '';
  box.innerHTML = L.map((x, i) => `${head(i)}<button class="op ${i === hot ? 'hot' : ''}" id="s${i}" role="option" aria-selected="${i === hot}" tabindex="-1" data-s="${esc(x.v)}"><span>${esc(x.v)}<small>${esc(clip(x.d, 110))}</small></span></button>`).join('');
  const r = document.querySelector('.comp').getBoundingClientRect(), up = r.top > innerHeight - r.bottom; box.style.left = r.left + 'px'; box.style.width = r.width + 'px'; box.style.top = up ? 'auto' : r.bottom + 6 + 'px'; box.style.bottom = up ? innerHeight - r.top + 6 + 'px' : 'auto'; box.style.maxHeight = Math.min(340, (up ? r.top : innerHeight - r.bottom) - 50) + 'px';
  box.classList.add('open'); t.setAttribute('aria-activedescendant', 's' + hot); $('s' + hot)?.scrollIntoView({ block: 'nearest' });
}
function choose(v) { const t = $('ask'), k = slash.at; t.focus(); if (k) { const gap = t.value[k.to] === ' '; t.put(v + (gap ? '' : ' '), 'type', k.from, k.to); if (gap) t.setSelectionRange(k.from + v.length + 1, k.from + v.length + 1); } else t.value = v + ' '; $('slash').classList.remove('open'); paint(); }

/* ---------- actions ---------- */
// An answer that broke off can go on from where it stopped.
const cutOff = w => { const m = w.segs.at(-1)?.m.findLast(m => m.r === 'ai' || (m.r === 'you' && !m.btw)); return m?.r === 'ai' && !!m.cut; };
const sending = new Set();
async function send() {
  const key = page(); if (sending.has(key)) return;
  if (/^\/compact$/i.test(draft().t.trim())) { drafts[key] = { t: '', f: draft().f }; storeDrafts(); $('ask').value = ''; $('slash').classList.remove('open'); paint(); return R.v === 'work' ? act.ctxNow() : toast('There is no chat to compact here yet.'); }
  const p = plan(), re = redoing(), busy = !re && R.v === 'work' && S.busy.includes(R.id);
  if (!p.t.trim() && !draft().f.length) return busy ? plait.stop(R.id) : undefined;
  const wid = R.v === 'work' ? R.id : undefined, from = wid ? last(work()) : null, files = [...draft().f], was = { t: p.t, f: files, ...(re && { redo: re }), at: Date.now() }, next = re ? { t: re.t || '', f: [...(re.f || [])], at: Date.now() } : { t: '', f: [] };
  const put = d => { drafts[key] = { ...d, f: [...d.f] }; storeDrafts(); if ($('ask') && page() === key) $('ask').value = d.t; paint(); };
  // Restore after a failed send only if the user has not typed or attached something new meanwhile.
  const back = () => { const d = drafts[key] || { t: '', f: [] }, cur = page() === key && $('ask') ? $('ask').value : d.t; if (cur === next.t && d.f.length === next.f.length && d.f.every((f, i) => f === next.f[i])) put(was); };
  sending.add(key); $('slash').classList.remove('open'); if (!busy) document.querySelector('.send')?.classList.add('fly'); put(next);
  try {
    if (busy) { await plait.send({ id: wid, ai: p.ai, text: p.t, files }); dropAi(wid); if (page() === key) { draw(); $('main').scrollTop = 1e7; } return; }
    const id = await plait.send({ id: wid, sp: p.sp?.id || '', ai: p.ai, text: p.t, files, redo: re?.at, ...(R.v === 'space' && p.sp && coord.on(p.sp) && { lead: true }) });
    dropAi(id); if (wid && wid !== id) dropAi(wid);
    pick = {}; if (!works.get(id)?.full) return act.work(id); fresh = from && from !== last(works.get(id)); R = { v: 'work', id }; draw(!from); $('main').scrollTop = 1e7; $('ask')?.focus();
  } catch (e) { back(); oops(e); if (!busy) document.querySelector('.send')?.classList.remove('fly'); } finally { sending.delete(key); }
}
function editor(id) {
  const s = space(id), L = S.settings.spaces, i = L.indexOf(s);
  return `<input class="fld" id="spn" maxlength="40" value="${esc(s.name)}" aria-label="Name"><div class="lbl">Icon</div><div class="grid">${SP.map(n => `<button class="b ico" data-p="i:${n}" aria-label="${n}" aria-pressed="${s.icon === n}">${ic(n)}</button>`).join('')}</div><div class="lbl">Colour</div><div class="grid">${HUE.map((h, j) => `<button class="b ico" data-p="h:${h}" aria-label="Colour ${j + 1}" aria-pressed="${s.h === h}"><span class="dot" style="--h:${h}"></span></button>`).join('')}</div><div class="lbl">Start with</div><div class="seg3">${order().map(a => `<button class="b" data-p="a:${a}" aria-pressed="${s.ai === a}">${nm(a)}</button>`).join('')}</div><div class="lbl">Folder the AIs work in</div><button class="op" data-p="f" title="${esc(s.folder || '')}">${ic('tray')}<span>${esc(s.folder ? s.folder.split(/[\\/]/).slice(-2).join(' / ') : 'Documents / Plait')}<small>Choose another folder</small></span></button><div style="display:flex;margin-top:8px"><button class="b ico" data-p="u" aria-label="Move up" ${i ? '' : 'disabled'}>${ic('up')}</button><button class="b ico" data-p="d" aria-label="Move down" ${i < L.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button class="b" data-p="x" style="margin-left:auto">${ic('bin')}Remove</button></div>`;
}
function openEditor(id) {
  const find = () => { const L = [...document.querySelectorAll(`[data-a=editsp][data-v="${id}"]`)]; return L.find(x => x.offsetWidth) || L[0]; }, el = find(); if (!el) return;
  const bind = () => { $('spn').oninput = e => { space(id).name = e.target.value.trim() || 'Untitled'; saveSettings(); draw(); pop.anchor = find(); }; };
  const fn = async v => {
    const L = S.settings.spaces, s = space(id), i = L.indexOf(s), x = v.slice(2);
    if (v === 'x') { L.splice(i, 1); shut(); if (R.v === 'space' && R.id === id) R = { v: 'home' }; saveSettings(); draw(); return toast(`${s.name} removed. Its work and files are kept.`, () => { L.splice(i, 0, s); saveSettings(); draw(); }); }
    if (v === 'f') { const f = await plait.pickFolder(); if (!f) return; s.folder = f; } else if (v[0] === 'i') s.icon = x; else if (v[0] === 'h') s.h = +x; else if (v[0] === 'a') s.ai = x; else { L.splice(i, 1); L.splice(i + (v === 'u' ? -1 : 1), 0, s); }
    saveSettings(); draw(); if (!$('spn')) return; $('pop').innerHTML = editor(id); bind(); $('pop').querySelector(`[data-p="${v}"]:not(:disabled)`)?.focus(); pop.anchor = find();
  };
  pop(el, editor(id), fn); if ($('spn')) { bind(); $('spn').select(); }
}
const addSpace = (name, icon, h) => { const s = { id: crypto.randomUUID(), name, icon, h, ai: order()[0] || 'claude' }; S.settings.spaces.push(s); saveSettings(); return s.id; };

// Changing a synced chat keeps it in Plait, which gives it a new id.
const change = (id, x) => plait.edit(id, x).then(n => { if (n !== id && R.id === id) act.work(n); }).catch(oops);
const act = {
  home() { const sp = R.v === 'space' ? R.id : R.v === 'work' ? work()?.sp : ''; for (const d of document.querySelectorAll('dialog[open]')) d.close(); pick = space(sp) ? { sp } : {}; R = { v: 'home' }; draw(1); $('ask').focus(); }, find() { $('q').value = ''; hits(); $('find').showModal(); },
  space(v) { pick = {}; R = { v: 'space', id: v }; draw(1); if (memory.has(space(v))) memory.load(v, true); }, work(v, el) { pick = {}; const q = el?.closest?.('#hits') && spots[v]; jump = q ? { id: v, ...q, q: $('q').value.toLowerCase().trim() } : null; if ($('find').open) $('find').close(); opened(null); want = v; return plait.open(v).catch(oops); },
  fold(v) { if (unfolded.delete(v)) justOpened = ''; else { unfolded.add(v); justOpened = v; } try { localStorage.unfolded = JSON.stringify([...unfolded]); } catch { /* only a preference */ } nav(); justOpened = ''; document.querySelector(`[data-a=fold][data-v="${v}"]`)?.focus({ preventScroll: true }); },
  tools() { R = { v: 'tools' }; draw(1); }, refresh(v) { plait.refresh(v); },
  chats() { from = ''; many = 60; R = { v: 'chats' }; draw(1); }, from(v) { from = v; many = 60; draw(); }, moreChats() { many += 100; draw(); }, syncset() { act.settings(); act.jump('sync'); },
  bin() { R = { v: 'bin' }; draw(1); },
  slim() { S.settings.slim = !S.settings.slim; saveSettings(); document.body.classList.toggle('slim', S.settings.slim || narrow.matches); },
  settings() { R = { v: 'settings' }; draw(1); }, toolsof(v) { tab = v; act.tools(); },
  async attach() { const d = draft(); d.f.push(...await plait.pickFiles()); paint(); $('ask')?.focus(); }, unclip(v) { draft().f.splice(+v, 1); paint(); },
  cmds() { const t = $('ask'); t.focus(); const at = t.selectionStart; if (!composer.token(t.value, at)) t.put((at && !/\s/.test(t.value[at - 1]) ? ' ' : '') + '/'); hot = 0; slash(); paint(); },
  thread(v) { view.thread(R.id, v); },
  ai(v, el) {
    const c = plan().ai, note = a => { const l = outUntil(a), w = tight(a); return info(a).state === 'signin' ? 'Sign in first' : info(a).state === 'missing' ? 'Not installed' : info(a).state === 'error' ? 'Did not answer the last check' : l ? `Out ${until(l)}` : w ? `${w.left}% left, ${k(todayTokens(a))} tokens today` : `${k(todayTokens(a))} tokens today`; };
    pop(el, order().map(a => op(a, `<span class="ai ${a}">${ic(a)}</span>`, AI[a], note(a), a === c)).join('') + (info(c).models.length ? `<label class="lbl" for="mdl">${AI[c]} model</label><select class="fld" id="mdl"><button><selectedcontent></selectedcontent></button><div class="ops">${modelOps(c)}</div></select>` : ''), x => { pick.ai = x; if (R.v === 'work') x === last(work()) ? dropAi(R.id) : keepAi(R.id, x); shut(); paint(); $('ask').focus(); });
    if ($('mdl')) $('mdl').onchange = e => { S.settings.models[c] = e.target.value; saveSettings(); };
  },
  sp(v, el) { const c = plan().sp?.id; pop(el, S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === c)).join('') + op('', spIcon(), 'Unfiled', '', !c), x => { pick.sp = x; shut(); paint(); $('ask').focus(); }); },
  perm(v, el) {
    const c = S.settings.edits || 'ask';
    pop(el, '<p class="lbl">Permissions</p>' + PERMS.map(([id, icon, name, sub]) => op(id, `<span class="perm-ic p-${id}">${ic(icon)}</span>`, name, sub, id === c)).join('') + '<p class="soft" style="padding:8px 10px 4px;font-size:13px">Applies to every chat. An AI can still ask you questions.</p>', x => {
      shut(); allowAll(x).then(ok => { if (ok) { S.settings.edits = x; saveSettings(); paint(); } $('ask')?.focus(); });
    });
  },
  group(v, el) { pop(el, [['label', 'Label'], ['ai', 'AI'], ['due', 'Due date'], ['none', 'Nothing']].map(([g, t]) => op(g, '', t, '', S.settings.group === g)).join(''), x => { S.settings.group = x; saveSettings(); shut(); draw(); }); },
  move(v, el) { const id = R.id; pop(el, [...S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === work().sp)), op('', spIcon(), 'Unfiled', '', !space(work().sp))].join(''), x => { shut(); moveTo(id, x); }); },
  label(v, el) {
    const id = v || R.id, cur = works.get(id)?.label || '', L = S.settings.labels; pop(el, L.map((l, i) => op(i, ic('tag'), esc(l), '', l === cur)).join('') + (cur ? op('none', ic('shut'), 'No label') : '') + '<input class="fld" id="nlb" maxlength="30" placeholder="New label, then Enter" aria-label="New label">', x => { shut(); change(id, { label: x === 'none' ? '' : L[x] }); });
    if ($('nlb')) $('nlb').onkeydown = e => { const t = e.target.value.trim(); if (e.key !== 'Enter' || !t) return; if (!L.includes(t)) { L.push(t); saveSettings(); } shut(); change(id, { label: t }); };
  },
  more(v, el) {
    const w = work(); pop(el, `<label class="lbl" for="wt">Title</label><input class="fld" id="wt" maxlength="90" value="${esc(w.t)}"><div style="height:6px"></div>${op('label', ic('tag'), 'Label', w.label || 'No label')}${op('due', ic('clock'), 'Due date', w.due ? due(w.due) : 'None')}${op('open', ic('tray'), 'Open its folder')}${op('find', ic('find'), 'Find in this conversation', 'Ctrl F')}${op('export', ic('down'), 'Save as a file', 'Word, PDF or Markdown')}${w.chat ? '' : op('rep', ic('auto'), 'Repeat this', 'Make it an automation')}${w.chat ? '' : op('del', ic('bin'), 'Delete this work')}`, async x => {
      if (x === 'label') return act.label(w.id, el);
      if (x === 'due') return calendar(el, w.due, d => change(w.id, { due: d }));
      shut(); if (x === 'open') return plait.openFolder(w.id);
      if (x === 'find') return finder(); if (x === 'rep') return act.repeat(w.id); if (x === 'export') return exportMenu(el, { id: w.id }); act.drop(w.id);
    });
    if (!$('wt')) return; $('wt').onchange = e => change(w.id, { t: e.target.value.trim() || w.t });
  },
  async drop(id) { const ai = keptAi(id); try { const kept = await plait.remove(id), moved = R.v === 'work' && R.id === id; dropAi(id); if (moved) R = { v: 'space', id: space(kept.sp) ? kept.sp : '' }; draw(moved); toast('Moved to Deleted chats.', async () => { if (await act.restore(kept.id) && ai) { keepAi(kept.id, ai); if (R.v === 'work' && R.id === kept.id) paint(); } }); } catch (e) { oops(e); } }, known: id => chats().find(c => c.id === id),
  async restore(v) { try { if (await plait.restore(v)) { toast('Restored.'); return true; } } catch (e) { oops(e); } },
  async purge(v) { if (!await sure('Delete this chat permanently?', 'This cannot be undone. Files the AIs made stay in the folder.', 'Delete permanently', true)) return; try { if (await plait.purge(v)) { dropAi(v); toast('Deleted permanently.'); } } catch (e) { oops(e); } },
  async purgeAll() { const ids = (S.bin || []).map(w => w.id), n = ids.length; if (!n) return; if (!await sure(n === 1 ? 'Delete 1 chat permanently?' : `Delete all ${n} chats permanently?`, 'This cannot be undone. Files the AIs made stay in the folder.', 'Delete permanently', true)) return; try { if (await plait.purge()) { ids.forEach(dropAi); toast('Deleted chats emptied.'); } } catch (e) { oops(e); } },
  newsp() { const L = S.settings.spaces.length; S.settings.slim = false; const id = addSpace('New space', SP[L % SP.length], HUE[L % HUE.length]); R = { v: 'space', id }; draw(1); openEditor(id); },
  first(v) { const [n, i, h] = v.split('|'); R = { v: 'space', id: addSpace(n, i, +h) }; draw(1); $('ask').focus(); },
  editsp(v) { if (S.settings.slim && !(R.v === 'space' && R.id === v)) { R = { v: 'space', id: v }; draw(1); } openEditor(v); },
  // Changed in place, so it can glide. The next drawing of the sidebar makes the same thing.
  plans() {
    plansOpen = !plansOpen; try { localStorage.plans = plansOpen ? 'open' : ''; } catch { /* only a preference */ }
    const p = $('left'), b = p.querySelector('.ph1>.b'); p.classList.toggle('open', plansOpen); b.setAttribute('aria-expanded', plansOpen); b.title = plansOpen ? 'Show less' : 'Show names and today’s tokens'; p.querySelector('.peek').inert = plansOpen; p.querySelector('.pfull').inert = !plansOpen; if (p.contains(document.activeElement) || document.activeElement === document.body) b.focus({ preventScroll: true });
  },
  today(v, el) {
    const L = [...new Set([...order(), ...Object.keys(S.spent)])].filter(a => liveAI(a) && AI[a]);
    pop(el, `<div class="use"><p><b>Tokens used today</b></p>${L.map(a => `<div class="win"><span>${nm(a)}</span><b>${todayTokens(a).toLocaleString()}</b></div>`).join('')}<p class="soft" style="font-size:13.5px">Only what went through Plait. Text an AI had already read is not counted. Plans report what is left as a percentage, so tokens do not add up to it.</p></div>`, () => {});
  },
  usage(v, el) {
    const x = info(v), t = S.spent[v] || { in: 0, cached: 0, out: 0 }, first = S.settings.order[0] === v;
    pop(el, `<div class="use ${v}"><p>${nm(v)}</p>${connectText(v) ? `<p class="soft">${connectText(v)}</p>` : ''}${x.windows.map(w => `<div class="win"><span>${esc(w.name)}</span><b>${w.left}% left</b><i><b style="width:${w.left}%"></b></i><small class="soft">${w.resets ? 'Resets ' + clock(w.resets) : ''}</small></div>`).join('')}<div class="win"><span>Tokens today, through Plait</span><b>${used(t).toLocaleString()}</b><small class="soft">${(t.in - t.cached).toLocaleString()} in, ${t.out.toLocaleString()} out, plus ${t.cached.toLocaleString()} cached</small></div><p class="soft" style="font-size:13.5px">${x.windows.length ? 'Your plan reports a percentage, not a token count.' : ''} ${x.at ? 'Checked ' + clock(x.at) + '.' : ''}</p></div>${joinBtn(v) ? `<div class="acts" style="padding:4px 8px 8px">${joinBtn(v)}</div>` : ''}${op('again', ic('clock'), 'Check again')}${first ? '' : op('first', ic('up'), 'Use before the others')}`, async p => {
      shut(); if (p === 'again') return plait.refresh(v);
      if (p === 'first') { S.settings.order = [v, ...S.settings.order.filter(a => a !== v)]; saveSettings(); return draw(); }
    });
  },
  stmt() { const w = work(); change(w.id, { statement: statement(w) }); }, file(v) { view.file(R.id, work().files[v].path); },
  copy() { copy($('stm').value); }, copyMsg(v) { const [, s, i] = v.split('-'); rich($(v), work().segs[s].m[i].t); },
  yes: v => plait.answer(v, { ok: true }), always: v => plait.answer(v, { ok: true, always: true }), no: v => plait.answer(v, { ok: false }),
  later() { plait.edit(R.id, { resume: !work().resume }); if (!work().resume) toast('It continues when the limit resets, as long as Plait is open.'); },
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
  async backNow(v) { const id = R.id; try { const q = await plait.takeBack(id, v); if (!q) return toast('It was just read. Use “Recall & edit” in the chat to change it.'); const t = putBack(q.text, q.files), box = $('ask'); if (q.ai) { pick.ai = q.ai; keepAi(id, q.ai); } if (box) { box.value = t; box.focus(); box.setSelectionRange(t.length, t.length); } paint(); } catch (e) { oops(e); } },
  async dropNow(v) { try { const q = await plait.takeBack(R.id, v); q ? toast('Taken back.', () => act.sendAgain(q)) : toast('It was just read, so it is in the chat now.'); } catch (e) { oops(e); } },
  async sendAgain(q) { try { await plait.send({ id: R.id, ai: q.ai, text: q.text, files: q.files }); dropAi(R.id); } catch (e) { oops(e); } },
  // The AI stops, so it does not go on with something you are changing. Cancel leaves the chat as it is.
  recall() {
    const w = work(), m = w && !w.chat && lastYou(w); if (!m) return; if (redoing()) return $('ask').focus();
    if ($('ask')) keepDraft(); const { t, f } = draft(); if (S.busy.includes(w.id)) plait.stop(w.id);
    putDraft({ t: m.t, f: (m.files || []).map(n => w.files.findLast(x => x.name === n)?.path).filter(Boolean), redo: { at: m.at, t, f } });
  },
  unrecall() { const r = redoing(); if (r) putDraft({ t: r.t, f: r.f }); },
  async unwait(v) { const w = work(), q = w.queue[+v]; try { await plait.edit(w.id, { queue: w.queue.map((_, i) => i).filter(i => i !== +v), error: null }); await plait.send({ id: w.id, ai: q.ai, text: q.text, files: q.files }); dropAi(w.id); } catch (e) { oops(e); } },
  nextai(v) { pick.next = v; draw(); }, wait() { plait.edit(R.id, { limit: null }); }, clearErr() { plait.edit(R.id, { error: null }); },
  async cont(v) { const id = R.id, text = $('brief').value, was = keptAi(id); pick = {}; dropAi(id); fresh = true; try { await plait.send({ id, ai: v, text: 'Continue this work.\n\n' + text }); } catch (e) { if (was) keepAi(id, was); oops(e); } },
  async retry() { const w = work(), m = w.segs.at(-1).m.findLast(m => m.r === 'you' && !m.btw); try { await plait.send({ id: w.id, ai: plan().ai, text: cutOff(w) ? 'Your answer broke off. Continue exactly where you stopped. Check the files first if you were changing any.' : m.t }); dropAi(w.id); } catch (e) { oops(e); } },
  undo() { $('toast').classList.remove('on'); toast.undo?.(); toast.undo = null; },
  openAlert(v) { dropAlert(v); act.work(v); },
  dropAlert(v) { dropAlert(v); },
};
// A message taken back goes above anything already typed, so neither is lost.
const putBack = (text, files) => { const d = draft(); d.t = [text, d.t.trim()].filter(Boolean).join('\n\n'); d.f = [...new Set([...(files || []), ...d.f])]; d.at = Date.now(); storeDrafts(); return d.t; };
const copy = t => navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast('Could not copy. Select the text instead.'));
let spots = {};
async function hits() { const v = $('q').value.toLowerCase().trim(), q = v ? words() : [''], found = (v ? await (window.__search = plait.find(v)) : [[]]).map(x => new Set(x)); if ($('q').value.toLowerCase().trim() !== v) return; const r = [...all(), ...chats()].filter(w => { const t = (w.t + ' ' + (space(w.sp)?.name || '') + ' ' + w.label + ' ' + names(w)).toLowerCase(); return q.length && q.every((x, i) => t.includes(x) || found[i]?.has(w.id)); }).slice(0, 40); spots = v ? await plait.spots(v, r.filter(w => !w.chat).slice(0, 20).map(w => w.id)) : {}; if ($('q').value.toLowerCase().trim() !== v) return; $('hits').innerHTML = r.map(w => row(w, spots[w.id])).join('') || '<p class="empty">No work matches. Try one word from the title, or an AI\'s name.</p>'; }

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
document.addEventListener('input', e => { const i = e.target.id; if (i === 'ask') { hot = 0; paint(); slash(); } if (i === 'q') hits(); if (i === 'fq') lookFor(e.target.value.trim()); if (i === 'tf') toolsFind(e.target.value); });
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
    if (e.key === 'Enter' && !e.shiftKey && (S.settings.enter !== 'ctrl' || e.ctrlKey)) { e.preventDefault(); if (e.target.value.trim() || draft().f.length) send(); }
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
const sameMsg = (a, b) => a && b && !a.live && !b.live && a.r === b.r && (a.r === 'ai' || (a.r === 'aside' && !a.th && !b.th && a.error === b.error && (a.wrote?.length || 0) === (b.wrote?.length || 0))) && a.at === b.at && a.t === b.t && a.cut === b.cut && a.note === b.note && (a.shown?.length || 0) === (b.shown?.length || 0) && (a.tokens?.out || 0) === (b.tokens?.out || 0);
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
const fixed = () => R.v === 'tools' || R.v === 'settings' || R.v === 'bin';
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
    const label = a.kind === 'ask' ? `${AI[a.ai] || 'An AI'} needs permission` : a.kind === 'question' ? `${AI[a.ai] || 'An AI'} has a question` : a.kind === 'limit' ? 'Limit reached' : a.kind === 'error' ? 'Needs attention' : 'Chat done';
    const icon = a.kind === 'ask' ? 'shield' : a.kind === 'reply' ? 'ok' : a.kind === 'limit' ? 'clock' : a.ai && I[a.ai] ? a.ai : 'who';
    return `<div class="note-card ${a.ai || 'acc'} ${fresh ? 'in' : ''}" role="${urgent ? 'alert' : 'status'}"><button class="note-go" data-a="openAlert" data-v="${esc(a.id)}"><span class="note-ic">${ic(icon)}</span><span class="note-body"><small>${esc(label)}</small><strong>${esc(a.t || 'Untitled')}</strong>${a.detail ? `<em>${esc(a.detail)}</em>` : ''}</span></button><button class="b ico note-x" data-a="dropAlert" data-v="${esc(a.id)}" aria-label="Dismiss" title="Dismiss">${ic('shut')}</button></div>`;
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
  if (type === 'think') { thought[d.id] = ((thought[d.id] || '') + d.t).slice(-20000); if (R.v === 'work' && R.id === d.id) { thought.due ||= setTimeout(() => { thought.due = 0; paintNow(); }, 90); } return; }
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
  if (type === 'bin') { S.bin = d; if (R.v === 'bin') draw(); else { nav(); if (R.v === 'settings') part('data'); } return; }
  if (type === 'chats') { S.chats[d.ai] = d.list; if (R.v === 'chats' || (R.v === 'home' && !$('ask')?.value)) draw(); else nav(); return; }
  if (type === 'works') { works = new Map(d.map(w => [w.id, w])); if (!d.length) clearAis(); else pruneAis(); stale(); if (fixed()) nav(); else draw(); return; }
  if (type === 'settings') { S.settings = d; applyLook(); stale(); if (R.v === 'settings') { nav(); part('ais'); } else draw(); return; }
  if (type === 'update') { S.update = d; if (R.v === 'settings') part('about'); if (d.state === 'ready') toast(`Plait ${d.version} is ready.`, () => plait.installUpdate(), 'Restart now'); return; }
  if (type === 'joining') return joinNews(d);
  if (type === 'context') return gauge.news(d.id);
  if (type === 'board') { coord.news(d); side.soon(); return; }
  if (type === 'bring') return webChats.news(d);
  if (type === 'programs') { S.programs = d; if (R.v === 'settings') part('about'); return; }
  if (type === 'toolUpdates') { S.toolUpdates = d; nav(); redraw(); return; }
  if (type === 'go') return act.work(d);
  if (type === 'gone') { works.delete(d); dropAlert(d); dropAi(d); stale(); return; }
  if (type === 'info') { S.info[d.ai] = d.info; nav(); if (R.v === 'settings') part('ais'); else if (R.v === 'tools') redraw(); else if (R.v === 'home' && !$('ask')?.value) draw(); else paint(); return; }
  if (type === 'view') return view.on(d);
  if (['memory', 'recalled', 'remembered'].includes(type)) return memory.on(type, d);
  if (type === 'quiet') { (S.quiet ||= {})[d.id] = d.at; return; }
  if (type === 'servers' || type === 'signing') { S[type] = d; redraw(); if (type === 'signing' && here(R.id) && S.asks.some(a => a.kind === 'connect' && a.work === R.id)) draw(); return; }
  if (type === 'asks' || type === 'busy') {
    S[type] = d; if (type === 'busy') for (const id of Object.keys(thought)) if (id !== 'due' && !d.includes(id)) delete thought[id];
    if (type === 'asks') { const ids = new Set(d.map(a => a.work)); for (const a of [...alertMap.values()]) if ((a.kind === 'ask' || a.kind === 'question') && !ids.has(a.id)) dropAlert(a.id); }
    if (fixed()) nav(); else draw(); return;
  }
  if (type === 'autos') { S.autos = d; if (fixed()) nav(); else draw(); return; }
  S[type] = d; stale(); nav();
});
plait.state().then(s => { S = s; works = new Map(s.works.map(w => [w.id, w])); pruneAis(); Object.assign(act, setAct, toolAct, appAct, handsAct, side.act, coord.act, knots.act, tail.act, memory.act, moreAct, autoAct, reading.act); $('main').addEventListener('scroll', () => { if (R.v === 'settings') spy(); }, { passive: true }); applyLook(); composer.setup(askBox); plait.cleanPastes(Object.values(drafts).flatMap(d => [...d.f, ...(d.redo?.f || [])])); draw(1); $('ask').focus(); if (S.settings.restored) { delete S.settings.restored; S.settings.restored = false; saveSettings(); sure('Backup restored', 'To be safe, automations and the AIs and servers you added are turned off, and permissions are back to asking. Turn on what you trust in Settings and in Plugins and tools.', 'OK'); } });
setInterval(() => { if (!$('pop').classList.contains('open')) nav(); if (R.v === 'work' && work()?.limit) draw(); else paint(); }, 60000); // reset times pass while the window is open
