/* global lights, $, esc, ic, op, pop, shut, toast, oops, plait, act, S, R:writable, I, AI, LOGO, works, work, space, draw, clip, nm, spIcon, sync, askCard, cord, order, usable, outUntil, info, clock, all, last, calendar, saveSettings, sayWhen, DAYS, dateOf, keepDraft, cleanWhen, calHtml, calMonth, calKeys, dial, dialHtml, names, t, tMsg, locale */
// Automations. Each one is a line you read from left to right: when, who does what, and where the answer lands. Every stop on it can be pressed.
I.auto = 'M4 17.500c4.500 0 4.500-9 9-9a4.500 4.500 0 1 1-3.200 7.700M4 8.500c1.700 0 2.800 1.200 3.700 2.700M13 6v2.500l2.500-1';
I.hand = 'M8 14.500V6.200c0-1 1.500-1.400 2.200-.7L18 11c.9.600.9 1.600 0 2.200l-7.800 5.300c-.8.500-2.200.2-2.200-.8';
let plan0 = null, making = '', typedA = ''; // plan0: one being made by hand, from its first change until it is saved
const byHand = () => plan0 || { name: '', sp: '', when: { days: [], at: '08:00' }, steps: [{ ai: order().find(usable) || order()[0], text: '' }] };
const AUTO = id => id === 'new' ? byHand() : S.autos.find(a => a.id === id);
// Every run is a conversation of its own. Lists show only the newest of each automation, and search finds them all.
const tidy = w => !w.made && (!w.auto || !S.autos.some(a => a.id === w.auto) || S.autos.some(a => a.last?.work === w.id));
const soon = ms => {
  const d = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), time = new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  if (d === 0) return t('Next today at {time}', { time });
  if (d === 1) return t('Next tomorrow at {time}', { time });
  return t('Next {day} at {time}', { day: new Date(ms).toLocaleDateString(locale(), d > 1 && d < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }), time });
};

/* ---------- the line ---------- */
// Two strands cross between stops, like the cord in a conversation. The thick one belongs to the AI that hands its work on.
const link = (a, b) => `<svg class="ln" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="thin" stroke="${b}" d="M0 12C28 0 72 24 100 12"/><path class="thick" stroke="${a}" d="M0 12C28 24 72 0 100 12"/>${lights('M0 12C28 24 72 0 100 12')}</svg>`;
const ink = ai => AI[ai] ? `var(--${ai})` : 'var(--soft)';
function whenParts(w) {
  if (!w.at) return [sayWhen(w), w.every_hours ? t('While Plait is open') : ''];
  const loc = locale(), [h, m] = w.at.split(':'), time = new Date(2024, 0, 7, h, m).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  if (w.date) return [new Date(w.date + 'T00:00').toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }), time];
  const d = w.days.join();
  if (!d) return [t('Every day'), time];
  if (d === 'mon,tue,wed,thu,fri') return [t('Every weekday'), time];
  if (d === 'sun,sat') return [t('Every weekend'), time];
  if (w.days.length === 6) return [t('Every day but {day}', { day: new Date(2024, 0, 7 + DAYS.findIndex(x => !w.days.includes(x))).toLocaleDateString(loc, { weekday: 'long' }) }), time];
  const ns = [...w.days].sort((a, b) => (DAYS.indexOf(a) + 6) % 7 - (DAYS.indexOf(b) + 6) % 7).map(x => new Date(2024, 0, 7 + DAYS.indexOf(x)).toLocaleDateString(loc, { weekday: w.days.length > 2 ? 'short' : 'long' }));
  const days = loc.startsWith('en') ? `${ns.length > 1 ? ns.slice(0, -1).join(', ') + ' and ' : ''}${ns.at(-1)}` : new Intl.ListFormat(loc, { style: 'long', type: 'conjunction' }).format(ns);
  return [t('Every {days}', { days }), time];
}
function flow(a, id) {
  const w = works.get(a.last?.work), live = w && S.busy.includes(w.id), at = live ? a.steps.length - 1 - (w.queue?.length || 0) : -1, tag = id ? 'button' : 'span';
  const stop = (cls, go, name, icon, head, sub, line) => `<li class="${cls}">${line || ''}<${tag} class="stop" ${id ? `data-a="${go[0]}" data-v="${esc(go[1])}" aria-label="${esc(name)}"` : ''}><span class="nd">${icon}</span><strong>${head}</strong><small>${sub}</small></${tag}></li>`;
  const [day, sub] = whenParts(a.when);
  return `<ol class="flow">${stop('pl', ['aWhen', id], t('When: {when}. Change', { when: sayWhen(a.when) }), ic(a.when.at || a.when.every_hours ? 'clock' : 'hand'), esc(day), esc(sub), link('var(--soft)', ink(a.steps[0].ai)))}${a.steps.map((s, i) => {
    const next = a.steps[i + 1], out = id && !usable(s.ai);
    return stop(`${s.ai} ${i === at ? 'on' : ''}`, ['aStep', `${id}|${i}`], t('Step {n}, {ai}: {text}. Change', { n: i + 1, ai: AI[s.ai] || t('a removed AI'), text: s.text }), ic(I[s.ai] ? s.ai : 'who'), esc(AI[s.ai] || t('Removed AI')), s.text ? esc(clip(s.text, 64)) : esc(t('Say what it should do')), link(ink(s.ai), next ? ink(next.ai) : 'var(--soft)')) .replace('</strong>', out && AI[s.ai] ? ` <i class="soft">${esc(t('out'))}</i></strong>` : '</strong>');
  }).join('')}${stop('pl end', ['aLand', id], w ? t('Open the newest answer') : t('Choose where answers go'), ic(w ? 'file' : 'tray'), esc(w ? t('Newest answer') : t('Answer')), w ? (live ? esc(t('Being written')) : esc(clock(a.last.at))) : esc(t('In {space}', { space: space(a.sp)?.name || t('Unfiled') })))}</ol>`;
}
function state(a) {
  const w = works.get(a.last?.work);
  if (w && S.asks.some(q => q.work === w.id)) return `<button class="b up" data-a="work" data-v="${esc(w.id)}">${esc(t('Needs your answer'))}</button>`;
  if (w && S.busy.includes(w.id)) return `<span class="ai ${last(w)}">${esc(t('{ai} is working', { ai: AI[last(w)] }))}</span>`;
  const bad = a.last?.error ? tMsg(a.last.error) : w?.error ? tMsg(w.error) : (w?.limit && t('An AI reached its limit.')), text = bad ? `<span class="warn">${esc(t('Last run stopped: {reason}', { reason: clip(bad, 90) }))}</span> ` : '';
  if (!a.on) return `${text}<span class="soft">${esc(done(a) ? t('Done') : t('Paused'))}</span>`;
  if (a.next && a.next < Date.now() - 60000) return `<span class="soft">${esc(usable(a.steps[0].ai) ? t('Starting soon') : t('Waiting for {ai}', { ai: AI[a.steps[0].ai] || t('its AI') }))}</span>`;
  return `${text}<span class="soft">${esc(a.next ? soon(a.next) : t('Runs when you press Run'))}</span>`;
}
const done = a => !a.on && a.when.date && a.last;
const block = a => `<section class="auto ${a.on || done(a) ? '' : 'off'}" aria-label="${esc(a.name)}"><div class="ah"><button class="an" data-a="aMenu" data-v="${a.id}" title="${esc(t('Rename, run and more'))}" aria-haspopup="true">${esc(a.name)}${ic('chev', 'chev')}</button><span class="st">${state(a)}</span>${!done(a) && (a.when.at || a.when.every_hours) ? `<button class="switch acc" role="switch" data-a="aFlip" data-v="${a.id}" aria-checked="${a.on}" aria-label="${esc(t('Run {name} by itself', { name: a.name }))}"><i></i></button>` : `<button class="b up" data-a="aRun" data-v="${a.id}">${esc(done(a) ? t('Run again') : t('Run'))}</button>`}</div>${flow(a, a.id)}</section>`;
// In a chat, when an AI made one. The whole text is shown, because it will run without asking again.
function autoCard(q) {
  const a = q.auto, [head, yes] = { new: [t('{ai} wants to set this up', { ai: AI[q.ai] }), a.on ? t('Turn it on') : t('Save it')], change: [t('{ai} wants to change this automation', { ai: AI[q.ai] }), t('Save the change')], remove: [t('{ai} wants to delete this automation', { ai: AI[q.ai] }), t('Delete it')] }[q.how];
  return `<section class="hand ${q.ai}" aria-label="${esc(t('Automation'))}"><h2>${esc(head)}</h2><p class="soft">${esc(a.name)}. ${esc(sayWhen(a.when))}.</p>${flow({ ...a, last: null })}<details class="raw" ${a.steps.some(s => s.text.length > 64) ? 'open' : ''}><summary class="soft">${esc(t('Everything it will be told'))}${ic('chev', 'chev')}</summary>${a.steps.map((s, i) => `<p class="tellx"><b>${i + 1}. ${esc(AI[s.ai] || '')}</b>${esc(s.text)}</p>`).join('')}</details><div class="acts"><button class="b go" data-a="yes" data-v="${q.id}">${esc(yes)}</button><button class="b" data-a="no" data-v="${q.id}">${esc(t('Not now'))}</button></div></section>`;
}

/* ---------- the page ---------- */
// Up to three, from your own spaces and due dates, and only with AIs that are ready.
function ideas() {
  const L = order().filter(usable), [a, b = a] = L, c = L[2] || b, out = [], sp = S.settings.spaces.map(s => [s, all().filter(w => w.sp === s.id).length]).sort((x, y) => y[1] - x[1])[0]?.[0], code = S.settings.spaces.find(s => s.folder && (s.icon === 'code' || s.check)); if (!a) return out;
  const now = dateOf(new Date()), w = all().filter(w => w.due > now).sort((x, y) => x.due.localeCompare(y.due))[0], had = new Set(S.autos.map(x => x.name));
  if (w) { const d = new Date(w.due + 'T00:00'); d.setDate(d.getDate() - 1); if (dateOf(d) > now) out.push({ name: t('A last check before {title} is due', { title: clip(w.t, 40) }), sp: w.sp, when: { date: dateOf(d), at: '17:00' }, steps: [{ ai: b, text: t('Tomorrow I hand in "{title}". Find my conversation about it with search_work and read_work, and look at its files. List what is missing or weak, most important first.', { title: w.t }) }, { ai: a, text: t('Turn the list above into a plan for tonight, with a time for each part.') }] }); }
  if (code) out.push({ name: t('Weekly look through {space}', { space: code.name }), sp: code.id, when: { days: ['fri'], at: '16:00' }, steps: [{ ai: a, text: t('Read the code in this folder that changed in the last week. Look for bugs, with file and line. Do not change anything.') }, { ai: b, text: t('Check each bug listed above in the code itself. Keep only the real ones and say how to fix each.') }] });
  if (sp) out.push({ name: t('What to do in {space} this week', { space: sp.name }), sp: sp.id, when: { days: ['mon'], at: '09:00' }, steps: [{ ai: a, text: t('Look at the files in this folder and at my earlier conversations about {space}. List what is unfinished and what to do first this week. Keep it under 150 words.', { space: sp.name }) }] });
  out.push({ name: t('Morning news, summed up'), sp: '', when: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: '08:00' }, steps: [{ ai: c, text: t('Find the five most important science and technology stories since yesterday. Give the link and date of each page you opened.') }, { ai: a, text: t('Sum up the stories above in plain words, two sentences each, and keep the links.') }] });
  return out.filter(x => !had.has(x.name)).slice(0, 3);
}
function autosPage(m, enter) {
  if (enter || !$('au')) { m.innerHTML = '<div class="page autos"><div id="au"></div></div>'; }
  const box = $('au'), d = byHand(), who = order().find(usable) || order()[0], w = works.get(making), q = S.asks.filter(x => x.work === making), L = S.autos, I3 = L.length < 3 ? ideas() : [];
  if (w?.made) making = '';
  const listFmt = new Intl.ListFormat(locale(), { style: 'long', type: 'conjunction' });
  sync(box, [`<div class="ph"><h1>${esc(t('Automations'))}</h1></div><form class="ask1 ${who || ''}" data-make="1"><textarea id="aq" rows="1" maxlength="4000" aria-label="${esc(t('What should happen by itself?'))}" placeholder="${esc(t('Every weekday at 8, let {ai1} find the news and {ai2} sum it up', { ai1: AI[order().filter(usable)[1]] || AI[who] || t('an AI'), ai2: AI[who] || t('an AI') }))}">${esc(typedA)}</textarea><button class="b go send" aria-label="${esc(t('Set it up'))}">${ic('send')}</button></form><p class="why">${esc(t('Say it in your own words. You see it before anything runs.'))}</p>`,
    w && !w.made ? (q.length ? q.map(askCard).join('') : S.busy.includes(w.id) ? `<p class="busy ${last(w)}"><span class="wait"></span>${esc(t('{ai} is setting it up', { ai: AI[last(w)] }))}</p>` : `<p class="note">${esc(w.error ? tMsg(w.error) : (w.limit ? t('{ai} reached its limit.', { ai: AI[w.limit.ai] }) : t('{ai} answered in the chat.', { ai: AI[last(w)] })))} <button class="lk" data-a="work" data-v="${esc(w.id)}">${esc(t('Open the chat'))}</button></p>`) : '',
    who ? `<div class="sec">${esc(t('Or set it up by hand'))}</div><section class="hand auto acc" aria-label="${esc(t('New automation'))}"><div class="ah"><button class="an" data-a="aMenu" data-v="new" aria-haspopup="true">${esc(d.name || t('New automation'))}${ic('chev', 'chev')}</button></div>${flow(d, 'new')}<p class="soft">${esc(t('Press any part of the line to change it.'))}</p><div class="acts"><button class="b go" data-a="aKeep">${esc(t('Turn it on'))}</button>${plan0 ? `<button class="b" data-a="aDrop0">${esc(t('Start over'))}</button>` : ''}</div></section>` : '',
    ...L.map(block),
    I3.length ? `<div class="sec">${esc(L.length ? t('Another idea') : t('Ideas to start from'))}</div>${I3.slice(0, L.length ? 1 : 3).map((x, i) => `<button class="row" data-a="aIdea" data-v="${i}"><span><strong>${esc(x.name)}</strong><small>${esc(t('{when}, with {ais}', { when: sayWhen(x.when), ais: listFmt.format([...new Set(x.steps.map(s => AI[s.ai]))]) }))}</small></span>${cord({ segs: x.steps.map(s => ({ ai: s.ai, m: [] })) })}<span></span></button>`).join('')}` : '',
    L.length ? `<p class="soft foot">${esc(S.settings.tray ? t('They also run when the window is closed, while Plait waits by the clock. One that was missed runs once when Plait starts. If an AI is out, another one that suits the work does its part.') : t('They run while Plait is open. One that was missed runs once when Plait starts. If an AI is out, another one that suits the work does its part.'))}${S.settings.startup ? '' : ` <button class="lk" data-a="aStart">${esc(t('Open Plait when Windows starts'))}</button>`}</p>` : '']);
}

/* ---------- changing one ---------- */
async function keepAuto(id, x) {
  try { if (id === 'new') { plan0 = { ...byHand(), ...x, ...(x.when && { when: cleanWhen(x.when) }) }; draw(); } else await plait.saveAuto({ id, ...x }); return true; } catch (e) { oops(e); }
}
const anchor = (go, v) => document.querySelector(`[data-a="${go}"][data-v="${v}"]`);
function whenPop(id, el, time = '08:00') {
  const w = () => AUTO(id).when, mode = w().date ? 'once' : w().every_hours ? 'hours' : w().at ? 'days' : 'hand', all7 = () => w().days.length ? w().days : DAYS, tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return dateOf(d); };
  let month = w().date ? new Date(w().date + 'T00:00') : new Date(), timer; time = w().at || time;
  const html = () => `<div class="seg3" role="group" aria-label="${esc(t('How often'))}">${[['days', t('Days')], ['hours', t('Hours')], ['once', t('Once')], ['hand', t('By hand')]].map(([k, lbl]) => `<button class="b" data-p="m:${k}" aria-pressed="${k === mode}">${esc(lbl)}</button>`).join('')}</div>${mode === 'days' ? `<div class="days acc" role="group" aria-label="${esc(t('Days'))}">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button data-p="d:${DAYS[i]}" aria-pressed="${all7().includes(DAYS[i])}" aria-label="${new Date(2024, 0, 7 + i).toLocaleDateString(locale(), { weekday: 'long' })}">${new Date(2024, 0, 7 + i).toLocaleDateString(locale(), { weekday: 'narrow' })}</button>`).join('')}</div>` : mode === 'once' ? calHtml(month, w().date, dateOf(new Date())) : ''}${mode === 'days' || mode === 'once' ? dialHtml() : mode === 'hours' ? `<label class="lbl" for="aev">${esc(t('Hours between runs'))}</label><input class="fld" id="aev" maxlength="4" inputmode="decimal" value="${esc(w().every_hours || 2)}">` : `<p class="lbl">${esc(t('It runs only when you press Run.'))}</p>`}`;
  const mine = () => pop.fn === picked && $('pop').classList.contains('open');
  // Redrawn in place, so that the popover stays where it is and the keyboard keeps its button.
  function show() { const k = document.activeElement?.dataset?.p; $('pop').innerHTML = html(); wire(); if (k) $('pop').querySelector(`[data-p="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  async function save(x) {
    clearTimeout(timer); const ok = await keepAuto(id, { when: x }), e = anchor('aWhen', id); if (!mine() || !e) return; pop.anchor = e;
    if (ok && (x.date ? 'once' : x.every_hours ? 'hours' : x.at ? 'days' : 'hand') !== mode) { shut(); return whenPop(id, e, time); }
    if (!ok) time = w().at || time; show();
  }
  function wire() {
    if ($('aat')) dial($('pop').querySelector('.dial'), time, val => {
      time = val; clearTimeout(timer); const go = async () => { const ok = await keepAuto(id, { when: { ...w(), at: val } }); if (!mine()) return; pop.anchor = anchor('aWhen', id) || pop.anchor; if (!ok) { time = w().at; show(); } };
      if (id === 'new') go(); else timer = setTimeout(go, 300); // turning the dial would otherwise save at every tick
    });
    if ($('aev')) $('aev').onchange = e => { const n = Number(e.target.value.replace(',', '.')); if (!(n >= .5 && n <= 168)) return toast(t('Choose between half an hour and 168 hours.')); keepAuto(id, { when: { every_hours: n } }); };
    for (const x of ['aat', 'aev']) if ($(x)) $(x).onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); shut(true); } };
  }
  function picked(v) {
    if (v[1] !== ':') { if (v[0] === 'd') { month = new Date(v.slice(1) + 'T00:00'); return save({ date: v.slice(1), at: time }); } month = calMonth(month, Number(v.slice(1))); return show(); }
    const x = v.slice(2); if (v[0] === 'd') { const L = all7().includes(x) ? all7().filter(d => d !== x) : [...all7(), x]; if (L.length) save({ days: L, at: time }); return; }
    if (x !== mode) save(x === 'days' ? { days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: time } : x === 'hours' ? { every_hours: 2 } : x === 'once' ? { date: tomorrow(), at: time } : {});
  }
  pop(el, html(), picked); if (!mine()) return; wire(); $('pop').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true, focusVisible: pop.keys });
  $('pop').onkeydown = e => { if (mode === 'once' && mine()) calKeys(e, month, d => { month = d; show(); }); };
}
function stepPop(id, i, el) {
  const a = AUTO(id), s = a.steps[i], set = L => keepAuto(id, { steps: L }), typed = () => a.steps.map((x, j) => j === i ? { ...x, text: $('ast').value.trim() || x.text } : x);
  pop(el, `<div class="seg3 wrapx" role="group" aria-label="${esc(t('Who does it'))}">${[...new Set([...order(), s.ai])].filter(x => AI[x]).map(x => `<button class="b" data-p="ai:${x}" aria-pressed="${x === s.ai}">${nm(x)}</button>`).join('')}</div><label class="lbl" for="ast">${esc(t('What it should do'))}</label><textarea class="fld tellx ${s.ai}" id="ast" maxlength="6000" placeholder="${esc(i ? t('It sees the answers before it') : t('The result you want, and where to look'))}">${esc(s.text)}</textarea>${a.steps.length < 6 ? op('add', ic('plus'), esc(t('Add a step after this'))) : ''}${i ? op('up', ic('back'), esc(t('Do this earlier'))) : ''}${a.steps.length > 1 ? op('del', ic('bin'), esc(t('Remove this step'))) : ''}`, async v => {
    const L = typed();
    if (v.startsWith('ai:')) { L[i] = { ...L[i], ai: v.slice(3) }; if (id !== 'new' && L.some(x => !x.text)) return; await set(L); const e = anchor('aStep', `${id}|${i}`); shut(); if (e) stepPop(id, i, e); return; }
    shut(); if (v === 'add') return addStep(id, i, L); if (v === 'del') L.splice(i, 1); else L.splice(i - 1, 0, L.splice(i, 1)[0]); set(L);
  });
  const box = $('ast'); box.focus({ preventScroll: true }); box.onchange = () => { const L = typed(); if (L[i].text !== a.steps[i].text) set(L); };
}
// A new step needs its words first, so a saved automation is never left with an empty one.
function addStep(id, i, L) {
  const seen = L.map(s => s.ai), ai = order().filter(usable).find(x => !seen.includes(x)) || L[i].ai, e = anchor('aStep', `${id}|${i}`); if (!e) return; let who = ai, draft = '';
  const show = () => { shut(); pop(anchor('aStep', `${id}|${i}`), `<div class="seg3 wrapx" role="group" aria-label="${esc(t('Who does it'))}">${order().map(x => `<button class="b" data-p="ai:${x}" aria-pressed="${x === who}">${nm(x)}</button>`).join('')}</div><label class="lbl" for="ast">${esc(t('What it should do next'))}</label><textarea class="fld tellx ${who}" id="ast" maxlength="6000" placeholder="${esc(t('It sees the answers before it'))}">${esc(draft)}</textarea><div class="acts"><button class="b go ${who}" data-p="ok">${esc(t('Add step'))}</button></div>`, v => {
    if (v !== 'ok') { who = v.slice(3); draft = $('ast').value; return show(); } const text = $('ast').value.trim(); if (!text) return $('ast').focus(); const N = [...L]; N.splice(i + 1, 0, { ai: who, text }); shut(); keepAuto(id, { steps: N });
  }); $('ast').focus({ preventScroll: true }); }; show();
}
function landPop(id, el) { const a = AUTO(id); pop(el, `<p class="lbl">${esc(t('Keep the answers in'))}</p>${S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === a.sp)).join('')}${op('', spIcon(), esc(t('Unfiled')), '', !space(a.sp))}`, x => { shut(); keepAuto(id, { sp: x }); }); }
// Puts a ready-made one in the by-hand line, without losing what was there.
function fill0(x) { const was = plan0; plan0 = x; if (was) toast(t('What you had by hand was replaced.'), () => { plan0 = was; draw(); }); }
const autoAct = {
  autos() { R = { v: 'autos' }; draw(1); }, aWhen: (v, el) => whenPop(v, el), aStep(v, el) { const [id, i] = v.split('|'); stepPop(id, +i, el); },
  aLand(v, el) { const w = works.get(AUTO(v).last?.work); w ? act.work(w.id) : landPop(v, el); },
  async aFlip(v, el) { const on = !AUTO(v).on; el.setAttribute('aria-checked', on); try { await plait.saveAuto({ id: v, on }); } catch (e) { oops(e); draw(); } },
  async aRun(v) { try { await plait.runAuto(v); toast(t('It is running.')); } catch (e) { oops(e); } },
  aMenu(v, el) {
    const a = AUTO(v), old = all().filter(w => w.auto === v); pop(el, `<label class="lbl" for="ant">${esc(t('Name'))}</label><input class="fld" id="ant" maxlength="80" value="${esc(a.name)}" placeholder="${esc(t('What it does, in a few words'))}">${v === 'new' ? '' : op('run', ic('send'), esc(t('Run now')))}${op('land', ic('tray'), esc(t('Where answers go')), esc(space(a.sp)?.name || t('Unfiled')))}${old.length > 1 ? op('old', ic('clock'), esc(t('Earlier answers')), esc(old.length - 1 === 1 ? t('1 kept') : t('{n} kept', { n: old.length - 1 }))) : ''}${a.always?.length ? op('ask', ic('shut'), esc(t('Ask me again')), esc(t('Take back what you always allow here'))) : ''}${v === 'new' ? '' : op('del', ic('bin'), esc(t('Delete')), esc(t('Its answers are kept')))}`, async x => {
      if (x === 'land') { shut(); return landPop(v, el); }
      if (x === 'old') { shut(); return pop(el, old.slice(0, 30).map(w => op(esc(w.id), ic('file'), esc(clock(w.at)), esc(names(w)))).join(''), id => { shut(); act.work(id); }); }
      shut(); if (x === 'run') return act.aRun(v); if (x === 'ask') { await plait.forget(v); return toast(t('It asks you again from now on.')); }
      const kept = await plait.dropAuto(v); toast(t('{name} deleted.', { name: kept.name }), () => plait.saveAuto(kept).catch(oops));
    });
    $('ant').onchange = e => { const val = e.target.value.trim(); if (val) keepAuto(v, { name: val }); }; $('ant').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); shut(true); } };
  },
  aIdea(v) { fill0(structuredClone(ideas()[v])); draw(); $('main').scrollTo({ top: 0, behavior: 'smooth' }); }, aDrop0() { plan0 = null; draw(); },
  async aKeep() { const d = byHand(), i = d.steps.findIndex(s => !s.text); if (i >= 0) { toast(t('Say what this step should do.')); return anchor('aStep', `new|${i}`)?.click(); } try { await plait.saveAuto({ ...d, on: true }); plan0 = null; draw(); toast(t('It is on.')); } catch (e) { oops(e); } },
  aStart() { S.settings.startup = true; saveSettings(); draw(); toast(t('Plait opens with Windows from now on.')); },
  async aMake() { const text = $('aq').value.trim(), ai = order().find(usable); if (!text) return $('aq').focus(); if (!ai) return toast(t('Connect an AI in the sidebar first.')); try { making = await plait.send({ ai, text: '/automation ' + text }); typedA = ''; $('aq').value = ''; draw(); } catch (e) { oops(e); } },
  // The messages of a conversation become the steps, each with the AI that answered it.
  async repeat(v) { try { const [w] = await plait.whole({ id: v }), L = w.segs.flatMap(s => s.m.filter(m => m.r === 'you' && m.t.trim()).map(m => ({ ai: s.ai, text: m.t.trim().slice(0, 6000) }))).slice(0, 6); if (!L.length) return; fill0({ name: clip(w.t, 78), sp: works.get(v)?.sp || '', when: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: '08:00' }, steps: L }); act.autos(); } catch (e) { oops(e); } },
};
document.addEventListener('input', e => { if (e.target.id === 'aq') typedA = e.target.value; });
document.addEventListener('keydown', e => { if (e.target.id === 'aq' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); act.aMake(); } });
// Said once under the message box, when much the same was asked at least twice before.
const wordsOf = t => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
function again(t) { const q = wordsOf(t); if (q.size < 4) return false; let n = 0; for (const w of all().slice(0, 300)) { if (w.auto || w.made) continue; const o = wordsOf(w.last || w.t); let k = 0; for (const x of q) if (o.has(x)) k++; if (k / Math.max(q.size, o.size) >= .7 && ++n > 1) return true; } return false; }
