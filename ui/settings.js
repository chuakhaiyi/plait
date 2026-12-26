/* global BUILT, HUE, sure, $, esc, S, plait, AI, I, ic, nm, info, tight, k, clip, connectText, saveSettings, todayTokens, outUntil, until, clock, draw, nav, toast, oops, reduced, applyLook, works */
// The settings page. Every control is named by its place in S.settings, for example "load.claude".
const SECTIONS = [['ais', 'Your AIs'], ['together', 'Working together'], ['skills', 'Skills'], ['ask', 'Permissions'], ['write', 'Writing'], ['look', 'Look'], ['sync', 'Chat sync'], ['data', 'Your data'], ['about', 'About']];
let spot = 'ais', openAi = '', facts = null;

const read = key => key.split('.').reduce((o, p) => o?.[p], S.settings);
const put = (key, v) => { const p = key.split('.'), l = p.pop(), o = p.reduce((o, x) => o[x] ||= {}, S.settings); if (v === '') delete o[l]; else o[l] = v; };
const seg = (key, L) => `<div class="seg3" role="group">${L.map(([v, t]) => `<button class="b" data-a="set" data-v="${key}=${v}" aria-pressed="${String(read(key) ?? '') === v}">${t}</button>`).join('')}</div>`;
const flip = (key, name) => `<button class="switch" role="switch" data-a="flip" data-v="${key}" aria-checked="${!!read(key)}" aria-label="${esc(name)}"><i></i></button>`;
const choice = (key, L, name) => `<select class="fld" data-set="${key}" aria-label="${esc(name)}"><button><selectedcontent></selectedcontent></button><div class="ops">${L.map(([v, t]) => `<option value="${esc(v)}" ${String(read(key) ?? '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</div></select>`;
const range = (key, name, other, ai) => `<input class="rng ${ai || ''}" type="range" min="0" max="359" data-range="${key}" value="${read(key) ?? other ?? 0}" aria-label="${esc(name)}" ${ai ? `style="--bead:var(--${ai})"` : key === 'tint' ? 'style="--bead:oklch(.7 .1 var(--th))"' : ''}>`;
const line = (name, about, control) => `<div class="set"><div><b>${name}</b>${about ? `<p>${about}</p>` : ''}</div><div class="ctl">${control}</div></div>`;

function aiState(a) {
  const x = info(a), l = outUntil(a), w = tight(a);
  if (S.settings.off[a]) return 'Turned off';
  return x.state === 'missing' ? 'Not installed' : x.state === 'signin' ? 'Signed out' : x.state === 'error' ? 'Has a problem' : l ? `Out ${until(l)}` : w ? `${w.left}% left, resets ${w.resets ? clock(w.resets) : 'later'}` : x.state === 'checking' ? 'Checking' : x.local ? 'Connected, runs on this computer' : 'Connected';
}
const EFFORT = { claude: ['low', 'medium', 'high', 'xhigh', 'max'], chatgpt: ['low', 'medium', 'high', 'xhigh'] };
function aiCard(a, i) {
  const added = !BUILT.includes(a);
  const x = info(a), open = openAi === a, models = x.models.length ? x.models : [{ id: '', name: 'Default' }], own = read('models.' + a);
  return `<li class="${a} ${open ? 'open' : ''}" data-id="${a}"><div class="aih"><button class="b ico grip" data-grip="${a}" aria-label="${AI[a]}, position ${i + 1} of ${S.settings.order.length}. Use the arrow keys to move." title="Drag to reorder">${ic('grip')}</button>
  <button class="ait" data-a="openai" data-v="${a}" aria-expanded="${open}"><span>${nm(a)}<small>${esc(aiState(a))}</small></span>${ic('chev', 'chev')}</button>
  <button class="switch" role="switch" data-a="offai" data-v="${a}" aria-checked="${!S.settings.off[a]}" aria-label="Use ${AI[a]}"><i></i></button></div>
  <div class="aib"><div>${open ? `${connectText(a) ? `<p class="note">${connectText(a)}</p>` : ''}
  ${line('Model', x.refused?.length ? 'Models marked “not in your plan” were refused by the provider. Plait then uses one your plan includes.' : 'If your plan does not include it, Plait uses one that it does.', `<select class="fld" data-set="models.${a}" aria-label="${AI[a]} model"><button><selectedcontent></selectedcontent></button><div class="ops">${[...models, ...(own && !models.some(m => m.id === own) ? [{ id: own, name: own }] : [])].map(m => `<option value="${esc(m.id)}" ${m.id === (own || '') ? 'selected' : ''}>${esc(m.name)}${(x.refused || []).includes(m.id) ? ' (not in your plan)' : ''}</option>`).join('')}<option value="+">Type a model name…</option></div></select>`)}
  ${EFFORT[a] ? line('Thinking', 'More thinking costs more tokens and time.', choice('effort.' + a, [['', 'Default'], ...EFFORT[a].map(e => [e, { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Very high', max: 'Maximum' }[e]])], 'Thinking')) : ''}
  ${added ? '' : line('Plugins and skills', 'Light leaves them out of plain messages, which uses far fewer tokens. Typing a / skill loads them for that work.', seg('load.' + a, [['light', 'Light'], ['full', 'Full']]))}
  <div class="acts">${x.state === 'signin' && a === 'chatgpt' ? '<button class="b go" data-a="signin">Sign in with ChatGPT</button>' : ''}<button class="b up" data-a="refresh" data-v="${a}">Check connection</button>${added ? `<button class="b" data-a="provider" data-v="${a}">Edit</button><button class="b" data-a="dropai" data-v="${a}">Remove</button>` : `<button class="b" data-a="toolsof" data-v="${a}">See its plugins and tools</button>`}</div>` : ''}</div></div></li>`;
}
const updateText = () => { const u = S.update || {}; return ({ checking: 'Looking for a new version.', loading: `Downloading ${esc(u.version || '')}${u.percent ? `, ${u.percent}%` : ''}.`, ready: `${esc(u.version || '')} is ready. It installs when you restart.`, latest: 'You have the newest version.', error: esc(u.error || '') })[u.state] || ''; };
const PARTS = {
  ais: () => `<p class="lead">The first one answers new work. When it is out or turned off, the next one is offered. Drag to reorder.</p><ul id="ais" class="sort">${S.settings.order.map(aiCard).join('')}</ul><button class="b up addai" data-a="provider">${ic('plus')}Add another AI</button>
    <div class="set tall"><div><b>What every AI should know about you</b><p>Added to every AI’s instructions, so keep it short.</p></div><textarea class="fld" data-text="about" rows="3" maxlength="2000" placeholder="For example: I study biology. Keep answers short and show your sources." aria-label="What every AI should know about you">${esc(S.settings.about)}</textarea></div>`,
  together: () => line('AIs asking each other', 'One AI can put a question to another. It uses both plans.', seg('relay', [['ask', 'Ask me'], ['allow', 'Always allow'], ['off', 'Off']]))
    + line('How much the next AI gets', 'When you switch, it receives the messages it has not seen, newest first.', seg('history', [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']])),
  skills: () => `<p class="lead">Type / and the name in any message. A skill can stay with one AI, or let that AI lead the others.</p><ul class="skl">${[['swarm', 'Your AIs split a big task and work at the same time'], ['compare', 'Every connected AI answers, then one weighs the answers'], ['review', 'Another AI checks the last answer']].map(([n, d]) => `<li><span><b>/${n}</b><small>${d}</small></span><em>Built in</em></li>`).join('')}${S.settings.skills.map((k, i) => `<li><span><b>/${esc(k.name)}</b><small>${esc(k.about)}</small></span><em>${k.team ? 'Team' : 'One AI'}</em><button class="b" data-a="skill" data-v="${i}">Edit</button></li>`).join('')}</ul><button class="b up" data-a="skill" data-v="">${ic('plus')}New skill</button>`,
  ask: () => line('Changing files in the space’s folder', 'Anything outside the folder always asks.', seg('edits', [['ask', 'Ask me'], ['allow', 'Allow']]))
    + line('Commands and plugins', 'Plait shows the exact command first. You can allow it for one piece of work.', '<span class="soft">Always asks</span>'),
  write: () => line('Send with', '', seg('enter', [['enter', 'Enter'], ['ctrl', 'Ctrl + Enter']]))
    + line('Suggest a space while I type', 'Matches your words with work you already have. Runs on this computer.', flip('suggest', 'Suggest a space'))
    + line('Tell me when an answer is ready', 'Only when Plait is not in front.', flip('notify', 'Notifications')),
  look: () => line('Theme', '', seg('theme', [['system', 'Windows'], ['light', 'Light'], ['dark', 'Dark']]))
    + line('Background', 'Tints the whole app.', range('tint', 'Background colour'))
    + line('Tint strength', '', seg('tintc', [['0', 'None'], ['1', 'Soft'], ['3', 'Strong']]))
    + line('Accent', 'Buttons, switches and marks that belong to Plait itself.', range('accent', 'Accent colour'))
    + S.settings.order.filter(a => BUILT.includes(a)).map(a => line(nm(a), '', range('hues.' + a, `${AI[a]} colour`, { claude: 355, chatgpt: 70, gemini: 195 }[a], a))).join('')
    + line('Depth', 'How far things lift off the page.', seg('depth', [['0', 'Flat'], ['1', 'Normal'], ['1.7', 'Deep']]))
    + line('Text size', '', seg('zoom', [['0.9', 'Small'], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger']]))
    + line('Less motion', 'Turns off springs and sliding.', flip('still', 'Less motion'))
    + line('Narrow sidebar', '', flip('slim', 'Narrow sidebar'))
    + line('Start over', 'Puts Plait’s own colours back.', '<button class="b up" data-a="plainLook">Reset colours</button>'),
  sync: () => `<p class="lead">Chats you have in these programs appear in Plait while it is open, and you can continue them here.</p>`
    + [['claude', 'Claude Code and the Code tab in the Claude app'], ['chatgpt', 'Codex app, terminal and editor'], ['gemini', 'Antigravity CLI, checked when you open Plait or return to it']].map(([a, t]) => line(nm(a), t, flip('sync.' + a, `Sync ${AI[a]}`))).join('')
    + line('Chats from claude.ai and chatgpt.com', 'These websites offer no way for an app to sync live. Ask them for your export file, then add it here. Adding a newer file updates the same chats.', '<button class="b up" data-a="import">Add export file</button>'),
  data: () => line('Folder for files', `<span class="path">${esc(facts?.root || '')}</span>`, '<button class="b up" data-a="root">Change</button>')
    + line('Your conversations', `${works.size.toLocaleString()} saved on this computer only${facts ? `, ${facts.mb} MB` : ''}. Plait has no server.`, '<button class="b up" data-a="dataFolder">Show in folder</button>')
    + line('Backup', 'One file with all conversations and settings.', '<button class="b up" data-a="backup">Save backup</button><button class="b" data-a="restoreBackup">Restore</button>')
    + line('Delete all conversations', 'Files in your folders are kept, and so are the AI programs’ own copies.', '<button class="b" data-a="wipe">Delete…</button>'),
  about: () => line('Open Plait when Windows starts', '', flip('startup', 'Open when Windows starts'))
    + line(`Plait ${esc(facts?.version || '')}`, updateText(), S.update?.state === 'ready' ? '<button class="b go acc" data-a="installUpdate">Restart and update</button>' : `<button class="b up" data-a="checkUpdate" ${['checking', 'loading'].includes(S.update?.state) ? 'disabled' : ''}>Check for updates</button>`)
    + line('Update by itself', 'Looks when Plait opens, and installs when you close it.', flip('update', 'Update by itself'))
    + line('Use less memory', 'Draws without the graphics card. Turn this off if scrolling is not smooth. Changes the next time you open Plait.', flip('lean', 'Use less memory'))
    + line('Help', 'Independent app. Not made or endorsed by Anthropic, OpenAI or Google.', '<button class="b up" data-a="copyInfo">Copy details for support</button>')
    + `<div class="set tall"><div><b>Shortcuts</b></div><dl class="keys">${[['Ctrl N', 'New'], ['Ctrl K', 'Find'], ['Ctrl ,', 'Settings'], ['/', 'Commands and skills'], ['@', 'Ask another AI'], ['/swarm', 'Start a team'], ['Esc', 'Close or stop']].map(([a, b]) => `<div><dt>${a.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}</dt><dd>${b}</dd></div>`).join('')}</dl></div>`,
};
function settingsPage(m) {
  m.innerHTML = `<div class="sets"><div class="rail" role="navigation" aria-label="Settings"><h1>Settings</h1><svg aria-hidden="true"><path/><path class="on"/></svg>${SECTIONS.map(([id, t]) => `<button data-a="jump" data-v="${id}" ${id === spot ? 'aria-current="true"' : ''}>${t}</button>`).join('')}</div><div class="setb">${SECTIONS.map(([id, t]) => `<section id="set-${id}"><h2>${t}</h2><div>${PARTS[id]()}</div></section>`).join('')}</div></div>`;
  thread2(); plait.facts().catch(() => null).then(f => { const first = !facts; facts = f || {}; if (first) part('data'), part('about'); });
}
// Redraw one section, so a change never moves the page or steals the focus.
function part(id) {
  const box = document.querySelector(`#set-${id}>div`); if (!box) return;
  const f = document.activeElement, key = box.contains(f) && ['data-v', 'data-set', 'data-grip'].map(n => [n, f.getAttribute(n)]).find(x => x[1]);
  if (box.contains(f) && f.tagName === 'TEXTAREA') return;
  box.innerHTML = PARTS[id](); if (key) box.querySelector(`[${key[0]}="${CSS.escape(key[1])}"]`)?.focus({ preventScroll: true });
}
// The rail is one cord. The strand for the section you are reading slides along it.
function thread2() {
  const rail = document.querySelector('.rail'), on = rail?.querySelector('[aria-current]'); if (!on) return;
  const B = [...rail.querySelectorAll('button')], top = B[0].offsetTop, end = B.at(-1).offsetTop + B.at(-1).offsetHeight, [a, b] = rail.querySelectorAll('path');
  a.setAttribute('d', `M8 ${top + 8}V${end - 8}`); b.setAttribute('d', `M8 0V${on.offsetHeight - 16}`); b.style.transform = `translateY(${on.offsetTop + 8}px)`;
}
function spy() {
  if (spy.hold > Date.now()) return;
  const m = $('main'), L = SECTIONS.map(s => s[0]), at = m.scrollTop + m.clientHeight >= m.scrollHeight - 4 ? L.at(-1) : L.findLast(id => $('set-' + id)?.getBoundingClientRect().top < m.getBoundingClientRect().top + 130) || L[0];
  if (at !== spot) mark(at);
}
function mark(id) { spot = id; document.querySelectorAll('.rail button').forEach(b => b.dataset.v === id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); thread2(); }
function changed(key) {
  saveSettings(); applyLook(); nav();
  part(({ theme: 'look', zoom: 'look', still: 'look', slim: 'look', tintc: 'look', depth: 'look', relay: 'together', history: 'together', edits: 'ask', startup: 'about', update: 'about', lean: 'about' })[key] || (/^(enter|suggest|notify)/.test(key) ? 'write' : /^sync/.test(key) ? 'sync' : 'ais'));
}
const setAct = {
  set(v) { const i = v.indexOf('='); put(v.slice(0, i), v.slice(i + 1)); changed(v.slice(0, i)); },
  flip(v) { put(v, !read(v)); changed(v); },
  offai(v) { S.settings.off[v] = !S.settings.off[v]; changed('order'); if (!S.settings.off[v]) plait.refresh(v); },
  openai(v) { openAi = openAi === v ? '' : v; part('ais'); },
  jump(v) { mark(v); spy.hold = Date.now() + 700; $('set-' + v).scrollIntoView({ behavior: reduced.matches || S.settings.still ? 'auto' : 'smooth', block: 'start' }); },
  installUpdate() { plait.installUpdate(); }, checkUpdate() { plait.checkUpdate().catch(oops); },
  async dropai(v) { if (await sure(`Remove ${AI[v]}?`, 'Its key is deleted. Your old conversations with it are kept.', 'Remove', true)) plait.dropProvider(v); },
  provider, skill: skillForm,
  plainLook() { Object.assign(S.settings, { tint: 240, tintc: '1', accent: 195, depth: '1', hues: {} }); changed('theme'); },
  async signin() { toast('Finish signing in in your browser.'); try { await plait.login(); toast('ChatGPT is connected.'); } catch (e) { oops(e); } },
  async import() { try { const r = await plait.importChats(); if (r) toast(`${r.added} chats added, ${r.updated} updated.`); } catch (e) { oops(e); } },
  async root() { const f = await plait.pickFolder(); if (!f) return; S.settings.root = f; await saveSettings(); facts = await plait.facts(); part('data'); toast('New spaces will use this folder. Existing files stay where they are.'); },
  dataFolder() { plait.dataFolder(); },
  async backup() { try { if (await plait.backup()) toast('Backup saved.'); } catch (e) { oops(e); } },
  async restoreBackup() { if (await sure('Restore a backup?', 'It replaces the conversations and settings in Plait now. Plait saves a copy of the current ones first, then restarts.', 'Choose backup')) try { await plait.restoreBackup(); } catch (e) { oops(e); } },
  async wipe() { if (await sure(`Delete all ${works.size} conversations?`, 'This cannot be undone. Files in your folders are kept.', 'Delete all', true)) if (await plait.wipe()) { works.clear(); nav(); part('data'); toast('All conversations deleted.'); } },
  async copyInfo() { await navigator.clipboard.writeText(await plait.report()); toast('Copied. It has no chat text and no account details.'); },
};
/* ---------- adding another AI ---------- */
const PRESET = [['Ollama', 'http://127.0.0.1:11434/v1', 1], ['LM Studio', 'http://127.0.0.1:1234/v1', 1], ['OpenRouter', 'https://openrouter.ai/api/v1'], ['DeepSeek', 'https://api.deepseek.com/v1'], ['Mistral', 'https://api.mistral.ai/v1'], ['Groq', 'https://api.groq.com/openai/v1'], ['Grok', 'https://api.x.ai/v1'], ['Perplexity', 'https://api.perplexity.ai'], ['Together', 'https://api.together.xyz/v1'], ['Cerebras', 'https://api.cerebras.ai/v1'], ['OpenAI API', 'https://api.openai.com/v1'], ['Claude API', 'https://api.anthropic.com/v1'], ['Gemini API', 'https://generativelanguage.googleapis.com/v1beta/openai'], ['Something else', '']];
const isLocal = u => /^http:/.test(u);
function provider(id) {
  const d = $('prov'), p = S.settings.custom.find(c => c.id === id) || { name: '', url: '', hue: HUE[S.settings.custom.length % HUE.length] }; let hue = p.hue;
  const dots = () => HUE.map((h, j) => `<button type="button" class="b ico" data-h="${h}" aria-label="Colour ${j + 1}" aria-pressed="${h === hue}"><span class="dot" style="--h:${h}"></span></button>`).join('');
  const form = () => { d.innerHTML = `<form method="dialog"><h2>${id ? `Edit ${esc(p.name)}` : p.name ? `Add ${esc(p.name)}` : 'Add an AI'}</h2>
    <label class="lbl" for="pn">Name</label><input class="fld" id="pn" maxlength="30" value="${esc(p.name)}" required>
    <label class="lbl" for="pu">Address</label><input class="fld" id="pu" value="${esc(p.url)}" placeholder="https://…/v1" spellcheck="false" required><p class="soft hintx">Any service that uses the OpenAI chat format works.</p>
    <label class="lbl" for="pk">Key</label><input class="fld" id="pk" type="password" autocomplete="off" placeholder="${id ? 'Leave empty to keep the current key' : isLocal(p.url) ? 'Not needed for most local programs' : 'Paste the key from its website'}"><p class="soft hintx">Encrypted by Windows on this computer. It is sent only to the address above.</p>
    <label class="lbl" for="pm">Model</label><input class="fld" id="pm" value="${esc(S.settings.models[id] || '')}" placeholder="Leave empty to choose from its list later" spellcheck="false">
    <div class="lbl">Colour</div><div class="grid" id="ph">${dots()}</div><p class="note" id="pe" role="alert"></p>
    <div class="acts"><button class="b go acc" value="yes">${id ? 'Save' : 'Add'}</button>${id ? '' : '<button type="button" class="b" data-back>Back</button>'}<button type="button" class="b" data-close>Cancel</button></div></form>`; (p.name ? $('pk') : $('pn')).focus(); };
  const list = () => { const group = (t, L) => `<div class="lbl">${t}</div><div class="pre">${L.map(x => `<button type="button" class="b up" data-pre="${PRESET.indexOf(x)}">${esc(x[0])}</button>`).join('')}</div>`; d.innerHTML = `<h2>Add another AI</h2>${group('On this computer, free and private', PRESET.filter(x => x[2]))}${group('Online, with your own key', PRESET.filter(x => !x[2]))}<p class="soft hintx">Online services charge your account with them, separate from any chat subscription.</p><div class="acts"><button type="button" class="b" data-close>Cancel</button></div>`; };
  d.onclick = e => {
    const b = e.target.closest('button'); if (e.target === d || b?.hasAttribute('data-close')) return d.close(); if (!b) return;
    if (b.dataset.pre) { const x = PRESET[b.dataset.pre]; p.name = x[1] ? x[0] : ''; p.url = x[1]; form(); } else if (b.hasAttribute('data-back')) list(); else if (b.dataset.h) { hue = +b.dataset.h; $('ph').innerHTML = dots(); }
  };
  d.onsubmit = async e => {
    e.preventDefault(); e.stopPropagation();
    try { const n = await plait.addProvider({ id: id || undefined, name: $('pn').value, url: $('pu').value, key: $('pk').value, model: $('pm').value, hue }); d.close(); openAi = n; part('ais'); } catch (x) { $('pe').textContent = String(x.message).replace(/^Error invoking remote method '\w+': (Error: )?/, ''); }
  };
  id ? form() : list(); d.showModal();
}
function skillForm(v) {
  const d = $('prov'), L = S.settings.skills, k = L[v] || { name: '', about: '', prompt: '', team: false };
  d.innerHTML = `<form method="dialog"><h2>${v === '' ? 'New skill' : `Edit /${esc(k.name)}`}</h2><label class="lbl" for="kn">Name, typed after /</label><input class="fld" id="kn" maxlength="24" value="${esc(k.name)}" placeholder="proofread" spellcheck="false" required>
    <label class="lbl" for="ka">What it does</label><input class="fld" id="ka" maxlength="90" value="${esc(k.about)}" placeholder="Shown in the menu"><label class="lbl" for="kp">Instructions for the AI</label><textarea class="fld" id="kp" maxlength="6000" required placeholder="For example: Check my grammar. List each change and why. Do not rewrite my ideas.">${esc(k.prompt)}</textarea>
    <div class="lbl">Who works on it</div><label class="op"><input type="radio" name="kt" value="" ${k.team ? '' : 'checked'}><span>One AI<small>Best for most skills. Uses the least of your plan.</small></span></label><label class="op"><input type="radio" name="kt" value="1" ${k.team ? 'checked' : ''}><span>One AI leads the others<small>For big tasks with separate parts. You approve the team first.</small></span></label>
    <p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">Save</button>${v === '' ? '' : '<button type="button" class="b" data-del>Delete</button>'}<button type="button" class="b" data-close>Cancel</button></div></form>`;
  d.onclick = e => { const b = e.target.closest('button'); if (e.target === d || b?.hasAttribute('data-close')) d.close(); if (b?.hasAttribute('data-del')) { L.splice(v, 1); saveSettings(); d.close(); part('skills'); toast(`/${k.name} deleted.`, () => { L.splice(v, 0, k); saveSettings(); part('skills'); }); } };
  d.onsubmit = e => {
    e.preventDefault(); e.stopPropagation(); const name = slug($('kn').value.replace(/^\/+/, ''));
    if (!name || ['swarm', 'compare', 'review', 'ask'].includes(name) || L.some((x, i) => x.name === name && String(i) !== v)) { $('pe').textContent = name ? 'That name is already used.' : 'Use letters or numbers in the name.'; return; }
    L[v === '' ? L.length : v] = { name, about: $('ka').value.trim(), prompt: $('kp').value.trim(), team: !!d.querySelector('[name=kt]:checked').value }; saveSettings(); d.close(); part('skills');
  };
  d.showModal(); $('kn').focus();
}
document.addEventListener('input', e => { const k = e.target.dataset.range; if (k) { put(k, +e.target.value); applyLook(); } });
document.addEventListener('change', e => {
  if (e.target.dataset.range) return saveSettings();
  const s = e.target.dataset.set, t = e.target.dataset.text;
  if (t) { put(t, e.target.value.trim()); S.settings[t] ??= ''; saveSettings(); }
  if (!s) return;
  if (e.target.value === '+') { const box = document.createElement('input'); box.className = 'fld'; box.dataset.set = s; box.placeholder = 'Model name'; box.setAttribute('aria-label', 'Model name'); e.target.replaceWith(box); return box.focus(); }
  put(s, e.target.value.trim()); changed(s);
});
document.addEventListener('keydown', e => {
  const g = e.target.dataset?.grip; if (!g || !['ArrowUp', 'ArrowDown'].includes(e.key)) return; e.preventDefault();
  const L = S.settings.order, i = L.indexOf(g), j = i + (e.key === 'ArrowUp' ? -1 : 1); if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; changed('order');
});

/* ---------- hints ---------- */
// Titles become our own hint box. The browser's box cannot be styled.
const tip = { el: null, t: 0, last: 0 };
function hint(el) {
  if (el === tip.el) return; unhint(); if (!el) return;
  if (el.title) { el.dataset.tip = el.title; if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); }
  tip.el = el; tip.t = setTimeout(() => {
    if (!el.isConnected || $('pop').classList.contains('open') && pop.anchor === el) return;
    const t = $('tip'), r = el.getBoundingClientRect(), key = el.dataset.key; t.innerHTML = `<span>${esc(el.dataset.tip)}</span>${key ? key.split(' ').map(x => `<kbd>${x}</kbd>`).join('') : ''}`;
    const w = t.offsetWidth, h = t.offsetHeight, side = el.closest('#nav') && S.settings.slim, up = r.bottom + h + 14 > innerHeight;
    const x = side ? r.right + 10 : Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)), y = side ? r.top + r.height / 2 - h / 2 : up ? r.top - h - 8 : r.bottom + 8;
    t.style.left = x + 'px'; t.style.top = y + 'px'; t.style.transformOrigin = side ? '0 50%' : `${r.left + r.width / 2 - x}px ${up ? '100%' : '0'}`; t.classList.add('on');
  }, Date.now() - tip.last < 400 ? 0 : 420);
}
function unhint() { clearTimeout(tip.t); if ($('tip').classList.contains('on')) tip.last = Date.now(); $('tip').classList.remove('on'); tip.el = null; }
document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') hint(e.target.closest('[title],[data-tip]')); });
document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) hint(e.target.closest('[title],[data-tip]')); });
for (const n of ['pointerdown', 'focusout', 'wheel', 'keydown', 'blur']) addEventListener(n, unhint, { capture: true, passive: true });
document.documentElement.addEventListener('pointerleave', unhint);
