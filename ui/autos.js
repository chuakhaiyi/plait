/* global $, esc, ic, op, pop, shut, toast, oops, plait, act, S, R:writable, I, AI, LOGO, works, work, space, draw, clip, nm, spIcon, sync, askCard, cord, order, usable, outUntil, info, clock, all, last, calendar, saveSettings, sayWhen, DAYS, dateOf, keepDraft, cleanWhen, calHtml, calMonth, calKeys, dial, dialHtml */
// Automations. Each one is a line you read from left to right: when, who does what, and where the answer lands. Every stop on it can be pressed.
I.auto = 'M4 17.500c4.500 0 4.500-9 9-9a4.500 4.500 0 1 1-3.200 7.700M4 8.500c1.700 0 2.800 1.200 3.700 2.700M13 6v2.500l2.500-1';
I.hand = 'M8 14.500V6.200c0-1 1.500-1.400 2.200-.7L18 11c.9.600.9 1.600 0 2.200l-7.800 5.300c-.8.500-2.200.2-2.200-.8';
let plan0 = null, making = '', typedA = ''; // plan0: one being made by hand, from its first change until it is saved
const byHand = () => plan0 || { name: '', sp: '', when: { days: [], at: '08:00' }, steps: [{ ai: order().find(usable) || order()[0], text: '' }] };
const AUTO = id => id === 'new' ? byHand() : S.autos.find(a => a.id === id);
// Every run is a conversation of its own. Lists show only the newest of each automation, and search finds them all.
const tidy = w => !w.made && (!w.auto || !S.autos.some(a => a.id === w.auto) || S.autos.some(a => a.last?.work === w.id));
const soon = t => { const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), h = new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return `${d === 0 ? 'today' : d === 1 ? 'tomorrow' : new Date(t).toLocaleDateString([], d > 1 && d < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' })} at ${h}`; };

/* ---------- the line ---------- */
// Two strands cross between stops, like the cord in a conversation. The thick one belongs to the AI that hands its work on.
const link = (a, b) => `<svg class="ln" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="thin" stroke="${b}" d="M0 12C28 0 72 24 100 12"/><path class="thick" stroke="${a}" d="M0 12C28 24 72 0 100 12"/></svg>`;
const ink = ai => AI[ai] ? `var(--${ai})` : 'var(--soft)';
function flow(a, id) {
  const w = works.get(a.last?.work), live = w && S.busy.includes(w.id), at = live ? a.steps.length - 1 - (w.queue?.length || 0) : -1, tag = id ? 'button' : 'span';
  const stop = (cls, go, name, icon, head, sub, line) => `<li class="${cls}">${line || ''}<${tag} class="stop" ${id ? `data-a="${go[0]}" data-v="${esc(go[1])}" aria-label="${esc(name)}"` : ''}><span class="nd">${icon}</span><strong>${head}</strong><small>${sub}</small></${tag}></li>`;
  const [day, ...hour] = sayWhen(a.when).split(' at ');
  return `<ol class="flow">${stop('pl', ['aWhen', id], `When: ${sayWhen(a.when)}. Change`, ic(a.when.at || a.when.every_hours ? 'clock' : 'hand'), esc(day), esc(hour.join() || (a.when.every_hours ? 'While Plait is open' : '')), link('var(--soft)', ink(a.steps[0].ai)))}${a.steps.map((s, i) => {
    const next = a.steps[i + 1], out = id && !usable(s.ai);
    return stop(`${s.ai} ${i === at ? 'on' : ''}`, ['aStep', `${id}|${i}`], `Step ${i + 1}, ${AI[s.ai] || 'a removed AI'}: ${s.text}. Change`, ic(I[s.ai] ? s.ai : 'who'), esc(AI[s.ai] || 'Removed AI'), s.text ? esc(clip(s.text, 64)) : 'Say what it should do', link(ink(s.ai), next ? ink(next.ai) : 'var(--soft)')) .replace('</strong>', out && AI[s.ai] ? ' <i class="soft">out</i></strong>' : '</strong>');
  }).join('')}${stop('pl end', ['aLand', id], w ? 'Open the newest answer' : 'Choose where answers go', ic(w ? 'file' : 'tray'), w ? 'Newest answer' : 'Answer', w ? (live ? 'Being written' : esc(clock(a.last.at))) : `In ${esc(space(a.sp)?.name || 'Unfiled')}`)}</ol>`;
}
function state(a) {
  const w = works.get(a.last?.work);
  if (w && S.asks.some(q => q.work === w.id)) return `<button class="b up" data-a="work" data-v="${esc(w.id)}">Needs your answer</button>`;
  if (w && S.busy.includes(w.id)) return `<span class="ai ${last(w)}">${AI[last(w)]} is working</span>`;
  const bad = a.last?.error || w?.error || (w?.limit && 'An AI reached its limit.'), text = bad ? `<span class="warn">Last run stopped: ${esc(clip(bad, 90))}</span> ` : '';
  if (!a.on) return `${text}<span class="soft">${done(a) ? 'Done' : 'Paused'}</span>`;
  if (a.next && a.next < Date.now() - 60000) return `<span class="soft">${usable(a.steps[0].ai) ? 'Starting soon' : `Waiting for ${AI[a.steps[0].ai] || 'its AI'}`}</span>`;
  return `${text}<span class="soft">${a.next ? `Next ${soon(a.next)}` : 'Runs when you press Run'}</span>`;
}
const done = a => !a.on && a.when.date && a.last;
const block = a => `<section class="auto ${a.on || done(a) ? '' : 'off'}" aria-label="${esc(a.name)}"><div class="ah"><button class="an" data-a="aMenu" data-v="${a.id}" title="Rename, run and more" aria-haspopup="true">${esc(a.name)}${ic('chev', 'chev')}</button><span class="st">${state(a)}</span>${!done(a) && (a.when.at || a.when.every_hours) ? `<button class="switch acc" role="switch" data-a="aFlip" data-v="${a.id}" aria-checked="${a.on}" aria-label="Run ${esc(a.name)} by itself"><i></i></button>` : `<button class="b up" data-a="aRun" data-v="${a.id}">${done(a) ? 'Run again' : 'Run'}</button>`}</div>${flow(a, a.id)}</section>`;
// In a chat, when an AI made one. The whole text is shown, because it will run without asking again.
function autoCard(q) {
  const a = q.auto, [head, yes] = { new: ['wants to set this up', a.on ? 'Turn it on' : 'Save it'], change: ['wants to change this automation', 'Save the change'], remove: ['wants to delete this automation', 'Delete it'] }[q.how];
  return `<section class="hand ${q.ai}" aria-label="Automation"><h2>${AI[q.ai]} ${head}</h2><p class="soft">${esc(a.name)}. ${esc(sayWhen(a.when))}.</p>${flow({ ...a, last: null })}<details class="raw" ${a.steps.some(s => s.text.length > 64) ? 'open' : ''}><summary class="soft">Everything it will be told${ic('chev', 'chev')}</summary>${a.steps.map((s, i) => `<p class="tellx"><b>${i + 1}. ${esc(AI[s.ai] || '')}</b>${esc(s.text)}</p>`).join('')}</details><div class="acts"><button class="b go" data-a="yes" data-v="${q.id}">${yes}</button><button class="b" data-a="no" data-v="${q.id}">Not now</button></div></section>`;
}

/* ---------- the page ---------- */
// Up to three, from your own spaces and due dates, and only with AIs that are ready.
function ideas() {
  const L = order().filter(usable), [a, b = a] = L, c = L[2] || b, out = [], sp = S.settings.spaces.map(s => [s, all().filter(w => w.sp === s.id).length]).sort((x, y) => y[1] - x[1])[0]?.[0], code = S.settings.spaces.find(s => s.folder && (s.icon === 'code' || s.check)); if (!a) return out;
  const now = dateOf(new Date()), w = all().filter(w => w.due > now).sort((x, y) => x.due.localeCompare(y.due))[0], had = new Set(S.autos.map(x => x.name));
  if (w) { const d = new Date(w.due + 'T00:00'); d.setDate(d.getDate() - 1); if (dateOf(d) > now) out.push({ name: `A last check before ${clip(w.t, 40)} is due`, sp: w.sp, when: { date: dateOf(d), at: '17:00' }, steps: [{ ai: b, text: `Tomorrow I hand in "${w.t}". Find my conversation about it with search_work and read_work, and look at its files. List what is missing or weak, most important first.` }, { ai: a, text: 'Turn the list above into a plan for tonight, with a time for each part.' }] }); }
  if (code) out.push({ name: `Weekly look through ${code.name}`, sp: code.id, when: { days: ['fri'], at: '16:00' }, steps: [{ ai: a, text: 'Read the code in this folder that changed in the last week. Look for bugs, with file and line. Do not change anything.' }, { ai: b, text: 'Check each bug listed above in the code itself. Keep only the real ones and say how to fix each.' }] });
  if (sp) out.push({ name: `What to do in ${sp.name} this week`, sp: sp.id, when: { days: ['mon'], at: '09:00' }, steps: [{ ai: a, text: `Look at the files in this folder and at my earlier conversations about ${sp.name}. List what is unfinished and what to do first this week. Keep it under 150 words.` }] });
  out.push({ name: 'Morning news, summed up', sp: '', when: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: '08:00' }, steps: [{ ai: c, text: 'Find the five most important science and technology stories since yesterday. Give the link and date of each page you opened.' }, { ai: a, text: 'Sum up the stories above in plain words, two sentences each, and keep the links.' }] });
  return out.filter(x => !had.has(x.name)).slice(0, 3);
}
function autosPage(m, enter) {
  if (enter || !$('au')) { m.innerHTML = '<div class="page autos"><div id="au"></div></div>'; }
  const box = $('au'), d = byHand(), who = order().find(usable) || order()[0], w = works.get(making), q = S.asks.filter(x => x.work === making), L = S.autos, I3 = L.length < 3 ? ideas() : [];
  if (w?.made) making = '';
  sync(box, [`<div class="ph"><h1>Automations</h1></div><form class="ask1 ${who || ''}" data-make="1"><textarea id="aq" rows="1" maxlength="4000" aria-label="What should happen by itself?" placeholder="Every weekday at 8, let ${esc(AI[order().filter(usable)[1]] || AI[who] || 'an AI')} find the news and ${esc(AI[who] || 'an AI')} sum it up">${esc(typedA)}</textarea><button class="b go send" aria-label="Set it up">${ic('send')}</button></form><p class="why">Say it in your own words. You see it before anything runs.</p>`,
    w && !w.made ? (q.length ? q.map(askCard).join('') : S.busy.includes(w.id) ? `<p class="busy ${last(w)}"><span class="wait"></span>${AI[last(w)]} is setting it up</p>` : `<p class="note">${esc(w.error || (w.limit ? `${AI[w.limit.ai]} reached its limit.` : `${AI[last(w)]} answered in the chat.`))} <button class="lk" data-a="work" data-v="${esc(w.id)}">Open the chat</button></p>`) : '',
    who ? `<div class="sec">Or set it up by hand</div><section class="hand auto acc" aria-label="New automation"><div class="ah"><button class="an" data-a="aMenu" data-v="new" aria-haspopup="true">${esc(d.name || 'New automation')}${ic('chev', 'chev')}</button></div>${flow(d, 'new')}<p class="soft">Press any part of the line to change it.</p><div class="acts"><button class="b go" data-a="aKeep">Turn it on</button>${plan0 ? '<button class="b" data-a="aDrop0">Start over</button>' : ''}</div></section>` : '',
    ...L.map(block),
    I3.length ? `<div class="sec">${L.length ? 'Another idea' : 'Ideas to start from'}</div>${I3.slice(0, L.length ? 1 : 3).map((x, i) => `<button class="row" data-a="aIdea" data-v="${i}"><span><strong>${esc(x.name)}</strong><small>${esc(sayWhen(x.when))}, with ${[...new Set(x.steps.map(s => AI[s.ai]))].join(' and ')}</small></span>${cord({ segs: x.steps.map(s => ({ ai: s.ai, m: [] })) })}<span></span></button>`).join('')}` : '',
    L.length ? `<p class="soft foot">${S.settings.tray ? 'They also run when the window is closed, while Plait waits by the clock.' : 'They run while Plait is open.'} One that was missed runs once when Plait starts. If an AI is out, the next in your order does its part.${S.settings.startup ? '' : ' <button class="lk" data-a="aStart">Open Plait when Windows starts</button>'}</p>` : '']);
}

/* ---------- changing one ---------- */
async function keepAuto(id, x) {
  try { if (id === 'new') { plan0 = { ...byHand(), ...x, ...(x.when && { when: cleanWhen(x.when) }) }; draw(); } else await plait.saveAuto({ id, ...x }); return true; } catch (e) { oops(e); }
}
const anchor = (go, v) => document.querySelector(`[data-a="${go}"][data-v="${v}"]`);
function whenPop(id, el, time = '08:00') {
  const w = () => AUTO(id).when, mode = w().date ? 'once' : w().every_hours ? 'hours' : w().at ? 'days' : 'hand', all7 = () => w().days.length ? w().days : DAYS, tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return dateOf(d); };
  let month = w().date ? new Date(w().date + 'T00:00') : new Date(), timer; time = w().at || time;
  const html = () => `<div class="seg3" role="group" aria-label="How often">${[['days', 'Days'], ['hours', 'Hours'], ['once', 'Once'], ['hand', 'By hand']].map(([k, t]) => `<button class="b" data-p="m:${k}" aria-pressed="${k === mode}">${t}</button>`).join('')}</div>${mode === 'days' ? `<div class="days acc" role="group" aria-label="Days">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button data-p="d:${DAYS[i]}" aria-pressed="${all7().includes(DAYS[i])}" aria-label="${new Date(2024, 0, 7 + i).toLocaleDateString([], { weekday: 'long' })}">${new Date(2024, 0, 7 + i).toLocaleDateString([], { weekday: 'narrow' })}</button>`).join('')}</div>` : mode === 'once' ? calHtml(month, w().date, dateOf(new Date())) : ''}${mode === 'days' || mode === 'once' ? dialHtml() : mode === 'hours' ? `<label class="lbl" for="aev">Hours between runs</label><input class="fld" id="aev" maxlength="4" inputmode="decimal" value="${esc(w().every_hours || 2)}">` : '<p class="lbl">It runs only when you press Run.</p>'}`;
  const mine = () => pop.fn === picked && $('pop').classList.contains('open');
  // Redrawn in place, so that the popover stays where it is and the keyboard keeps its button.
  function show() { const k = document.activeElement?.dataset?.p; $('pop').innerHTML = html(); wire(); if (k) $('pop').querySelector(`[data-p="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  async function save(x) {
    clearTimeout(timer); const ok = await keepAuto(id, { when: x }), e = anchor('aWhen', id); if (!mine() || !e) return; pop.anchor = e;
    if (ok && (x.date ? 'once' : x.every_hours ? 'hours' : x.at ? 'days' : 'hand') !== mode) { shut(); return whenPop(id, e, time); }
    if (!ok) time = w().at || time; show();
  }
  function wire() {
    if ($('aat')) dial($('pop').querySelector('.dial'), time, t => {
      time = t; clearTimeout(timer); const go = async () => { const ok = await keepAuto(id, { when: { ...w(), at: t } }); if (!mine()) return; pop.anchor = anchor('aWhen', id) || pop.anchor; if (!ok) { time = w().at; show(); } };
      if (id === 'new') go(); else timer = setTimeout(go, 300); // turning the dial would otherwise save at every tick
    });
    if ($('aev')) $('aev').onchange = e => { const n = Number(e.target.value.replace(',', '.')); if (!(n >= .5 && n <= 168)) return toast('Choose between half an hour and 168 hours.'); keepAuto(id, { when: { every_hours: n } }); };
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
  pop(el, `<div class="seg3 wrapx" role="group" aria-label="Who does it">${[...new Set([...order(), s.ai])].filter(x => AI[x]).map(x => `<button class="b" data-p="ai:${x}" aria-pressed="${x === s.ai}">${nm(x)}</button>`).join('')}</div><label class="lbl" for="ast">What it should do</label><textarea class="fld tellx ${s.ai}" id="ast" maxlength="6000" placeholder="${i ? 'It sees the answers before it' : 'The result you want, and where to look'}">${esc(s.text)}</textarea>${a.steps.length < 6 ? op('add', ic('plus'), 'Add a step after this') : ''}${i ? op('up', ic('back'), 'Do this earlier') : ''}${a.steps.length > 1 ? op('del', ic('bin'), 'Remove this step') : ''}`, async v => {
    const L = typed();
    if (v.startsWith('ai:')) { L[i] = { ...L[i], ai: v.slice(3) }; if (id !== 'new' && L.some(x => !x.text)) return; await set(L); const e = anchor('aStep', `${id}|${i}`); shut(); if (e) stepPop(id, i, e); return; }
    shut(); if (v === 'add') return addStep(id, i, L); if (v === 'del') L.splice(i, 1); else L.splice(i - 1, 0, L.splice(i, 1)[0]); set(L);
  });
  const box = $('ast'); box.focus({ preventScroll: true }); box.onchange = () => { const L = typed(); if (L[i].text !== a.steps[i].text) set(L); };
}
// A new step needs its words first, so a saved automation is never left with an empty one.
function addStep(id, i, L) {
  const seen = L.map(s => s.ai), ai = order().filter(usable).find(x => !seen.includes(x)) || L[i].ai, e = anchor('aStep', `${id}|${i}`); if (!e) return; let who = ai, t = '';
  const show = () => { shut(); pop(anchor('aStep', `${id}|${i}`), `<div class="seg3 wrapx" role="group" aria-label="Who does it">${order().map(x => `<button class="b" data-p="ai:${x}" aria-pressed="${x === who}">${nm(x)}</button>`).join('')}</div><label class="lbl" for="ast">What it should do next</label><textarea class="fld tellx ${who}" id="ast" maxlength="6000" placeholder="It sees the answers before it">${esc(t)}</textarea><div class="acts"><button class="b go ${who}" data-p="ok">Add step</button></div>`, v => {
    if (v !== 'ok') { who = v.slice(3); t = $('ast').value; return show(); } const text = $('ast').value.trim(); if (!text) return $('ast').focus(); const N = [...L]; N.splice(i + 1, 0, { ai: who, text }); shut(); keepAuto(id, { steps: N });
  }); $('ast').focus({ preventScroll: true }); }; show();
}
function landPop(id, el) { const a = AUTO(id); pop(el, `<p class="lbl">Keep the answers in</p>${S.settings.spaces.map(s => op(s.id, spIcon(s), esc(s.name), '', s.id === a.sp)).join('')}${op('', spIcon(), 'Unfiled', '', !space(a.sp))}`, x => { shut(); keepAuto(id, { sp: x }); }); }
// Puts a ready-made one in the by-hand line, without losing what was there.
function fill0(x) { const was = plan0; plan0 = x; if (was) toast('What you had by hand was replaced.', () => { plan0 = was; draw(); }); }
const autoAct = {
  autos() { R = { v: 'autos' }; draw(1); }, aWhen: (v, el) => whenPop(v, el), aStep(v, el) { const [id, i] = v.split('|'); stepPop(id, +i, el); },
  aLand(v, el) { const w = works.get(AUTO(v).last?.work); w ? act.work(w.id) : landPop(v, el); },
  async aFlip(v, el) { const on = !AUTO(v).on; el.setAttribute('aria-checked', on); try { await plait.saveAuto({ id: v, on }); } catch (e) { oops(e); draw(); } },
  async aRun(v) { try { await plait.runAuto(v); toast('It is running.'); } catch (e) { oops(e); } },
  aMenu(v, el) {
    const a = AUTO(v), old = all().filter(w => w.auto === v); pop(el, `<label class="lbl" for="ant">Name</label><input class="fld" id="ant" maxlength="80" value="${esc(a.name)}" placeholder="What it does, in a few words">${v === 'new' ? '' : op('run', ic('send'), 'Run now')}${op('land', ic('tray'), 'Where answers go', esc(space(a.sp)?.name || 'Unfiled'))}${old.length > 1 ? op('old', ic('clock'), 'Earlier answers', `${old.length - 1} kept`) : ''}${a.always?.length ? op('ask', ic('shut'), 'Ask me again', 'Take back what you always allow here') : ''}${v === 'new' ? '' : op('del', ic('bin'), 'Delete', 'Its answers are kept')}`, async x => {
      if (x === 'land') { shut(); return landPop(v, el); }
      if (x === 'old') { shut(); return pop(el, old.slice(0, 30).map(w => op(esc(w.id), ic('file'), esc(clock(w.at)), esc(names(w)))).join(''), id => { shut(); act.work(id); }); }
      shut(); if (x === 'run') return act.aRun(v); if (x === 'ask') { await plait.forget(v); return toast('It asks you again from now on.'); }
      const kept = await plait.dropAuto(v); toast(`${kept.name} deleted.`, () => plait.saveAuto(kept).catch(oops));
    });
    $('ant').onchange = e => { const t = e.target.value.trim(); if (t) keepAuto(v, { name: t }); }; $('ant').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); shut(true); } };
  },
  aIdea(v) { fill0(structuredClone(ideas()[v])); draw(); $('main').scrollTo({ top: 0, behavior: 'smooth' }); }, aDrop0() { plan0 = null; draw(); },
  async aKeep() { const d = byHand(), i = d.steps.findIndex(s => !s.text); if (i >= 0) { toast('Say what this step should do.'); return anchor('aStep', `new|${i}`)?.click(); } try { await plait.saveAuto({ ...d, on: true }); plan0 = null; draw(); toast('It is on.'); } catch (e) { oops(e); } },
  aStart() { S.settings.startup = true; saveSettings(); draw(); toast('Plait opens with Windows from now on.'); },
  async aMake() { const t = $('aq').value.trim(), ai = order().find(usable); if (!t) return $('aq').focus(); if (!ai) return toast('Connect an AI in the sidebar first.'); try { making = await plait.send({ ai, text: '/automation ' + t }); typedA = ''; $('aq').value = ''; draw(); } catch (e) { oops(e); } },
  // The messages of a conversation become the steps, each with the AI that answered it.
  async repeat(v) { try { const [w] = await plait.whole({ id: v }), L = w.segs.flatMap(s => s.m.filter(m => m.r === 'you' && m.t.trim()).map(m => ({ ai: s.ai, text: m.t.trim().slice(0, 6000) }))).slice(0, 6); if (!L.length) return; fill0({ name: clip(w.t, 78), sp: works.get(v)?.sp || '', when: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], at: '08:00' }, steps: L }); act.autos(); } catch (e) { oops(e); } },
};
document.addEventListener('input', e => { if (e.target.id === 'aq') typedA = e.target.value; });
document.addEventListener('keydown', e => { if (e.target.id === 'aq' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); act.aMake(); } });
// Said once under the message box, when much the same was asked at least twice before.
const wordsOf = t => new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
function again(t) { const q = wordsOf(t); if (q.size < 4) return false; let n = 0; for (const w of all().slice(0, 300)) { if (w.auto || w.made) continue; const o = wordsOf(w.last || w.t); let k = 0; for (const x of q) if (o.has(x)) k++; if (k / Math.max(q.size, o.size) >= .7 && ++n > 1) return true; } return false; }
