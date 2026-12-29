/* global BUILT, sure, sec, group, order, $, esc, S, plait, AI, ic, nm, info, clip, slug, connectText, saveSettings, toast, part, R, draw, stale, t, tMsg, locale */
// Skills, MCP servers and plugins: what your AIs can use, and how you add more.
let tab = 'all', filter = '', working = ''; const toolUpdating = {};
const toolUpFor = id => S.toolUpdates?.items?.[id];
const said = e => tMsg(String(e?.message || e).replace(/^Error invoking remote method '\w+': (Error: )?/, ''));
const bad = e => toast(said(e));
const sw = (a, v, on, name) => `<button class="switch acc" role="switch" data-a="${a}" data-v="${esc(v)}" aria-checked="${!!on}" aria-label="${esc(name)}" ${working ? 'disabled' : ''}><i></i></button>`;
const item = (name, about, right) => `<li><span><b>${esc(name)}</b>${about ? `<small>${about}</small>` : ''}</span>${right}</li>`;
// A plugin's commands are named plugin:command, so each plugin gets its own small heading.
const cmdList = c => {
  const m = new Map; for (const x of c.slice(0, 200)) { const i = x.name.indexOf(':'), g = i > 0 ? x.name.slice(0, i) : ''; m.set(g, [...(m.get(g) || []), x]); }
  const line = x => `<p class="cmd"><b>/${esc(x.name)}</b> <span class="soft">${esc(clip(tMsg(x.about || ''), 170))}</span></p>`;
  return [...m].sort((a, b) => !!a[0] - !!b[0]).map(([g, v]) => m.size > 1 ? group(g ? esc(g) : esc(t('Without a plugin')), v.map(line).join('')) : v.map(line).join('')).join('') + (c.length > 200 ? `<p class="soft">${esc(t('Search to see the rest.'))}</p>` : '');
};

function allSkills() { const own = S.settings.skills; return [...S.builtIn.map(b => { const k = own.find(s => s.name === b.name); return k ? { ...k, tag: 'Changed by you' } : { ...b, tag: 'Plait' }; }), ...own.filter(s => !S.builtIn.some(b => b.name === s.name)).map(s => ({ ...s, tag: 'Yours' }))]; }
const skillItems = (L, edit = true) => `<ul class="skl">${L.map(k => item('/' + k.name, esc(clip(tMsg(k.about), 170)), `<em>${esc(k.team ? t('Team') : t('One AI'))}${k.tag === 'Changed by you' ? `<br>${esc(t('Changed by you'))}` : ''}</em>${edit ? `<button class="b" data-a="skill" data-v="${esc(k.name)}" aria-label="${esc(t('Edit {name}', { name: k.name }))}">${esc(t('Edit'))}</button>` : ''}`)).join('')}</ul>`;
const skillGroups = edit => { const L = allSkills(), own = L.filter(k => k.tag === 'Yours'), theirs = L.filter(k => k.tag !== 'Yours'); return (own.length ? group(esc(t('Yours')), skillItems(own, edit)) : '') + group(esc(t('From Plait')), skillItems(theirs, edit)); };
const skillList = () => `${skillGroups()}
  <div class="acts"><button class="b up" data-a="skill" data-v="">${ic('plus')}${esc(t('Write a skill'))}</button><button class="b up" data-a="skillFolder">${esc(t('Add from a folder'))}</button><button class="b up" data-a="skillLink">${esc(t('Add from GitHub'))}</button></div>`;
function serverRow(s) {
  const x = S.servers[s.id] || {}, n = x.tools?.length || 0, u = toolUpFor(s.id), up = !!toolUpdating[s.id];
  const toolText = n ? (n === 1 ? t('1 tool: {list}', { list: clip(x.tools.join(', ').replace(/_/g, ' '), 90) }) : t('{n} tools: {list}', { n, list: clip(x.tools.join(', ').replace(/_/g, ' '), 90) })) : t('{n} tools', { n: 0 });
  const note = up ? esc(t('Updating to v{version}…', { version: u?.latest || '' })) : !s.on ? esc(t('Off')) : x.state === 'error' ? `<span class="warn">${esc(tMsg(x.error))}</span>` : x.state === 'checking' ? esc(t('Starting. The first time can take a minute.')) : `${esc(toolText)}${u?.hasUpdate ? ` · <span class="upnote">${esc(t('Update v{current} → v{latest}', { current: u.current, latest: u.latest }))}</span>` : ''}`;
  return item(s.name, note,
    `${u?.hasUpdate && !up ? `<button class="b go acc" data-a="updateTool" data-v="${esc(s.id)}">${esc(t('Update'))}</button>` : ''}${x.state === 'error' && s.on && !up ? `<button class="b" data-a="mcpTry" data-v="${s.id}">${esc(t('Try again'))}</button>` : ''}<button class="b" data-a="mcpEdit" data-v="${s.id}" aria-label="${esc(t('Edit {name}', { name: s.name }))}" ${up ? 'disabled' : ''}>${esc(t('Edit'))}</button>${sw('mcpFlip', s.id, s.on, s.name)}`);
}
// Every word typed has to be somewhere in what is searched.
const wanted = () => { const L = filter.toLowerCase().split(/\s+/).filter(Boolean); return (...parts) => { const x = parts.filter(Boolean).join(' ').toLowerCase(); return L.every(w => x.includes(w)); }; };
const toolTabs = () => ['all', ...BUILT, ...S.settings.custom.filter(p => !p.gone).map(p => p.id)]; // a removed AI is kept only for its name in old chats
function toolsPage(m) {
  if (!toolTabs().includes(tab)) tab = 'all'; const own = BUILT.includes(tab), u = S.toolUpdates || {}, checking = u.state === 'checking', upCount = u.count || 0;
  const right = own ? `<button class="b up" data-a="refresh" data-v="${tab}" ${working ? 'disabled' : ''}>${esc(t('Check again'))}</button>`
    : tab === 'all' ? `<button class="b up" data-a="checkToolUpdates" ${checking ? 'disabled' : ''}>${esc(checking ? t('Checking…') : t('Check for updates'))}</button>` : '';
  m.innerHTML = `<div class="page parts ${tab === 'all' ? '' : tab}"><div class="ph"><h1>${esc(t('Plugins and tools'))}</h1><div class="r">${right}</div></div>
  <label class="ask1 tfind">${ic('find')}<input class="bare" id="tf" placeholder="${esc(tab === 'all' ? t('Search apps, skills, plugins and servers') : t('Search what {ai} can use', { ai: AI[tab] }))}" value="${esc(filter)}" aria-label="${esc(t('Search plugins and tools'))}" spellcheck="false"><button class="b ico" data-a="tclear" aria-label="${esc(t('Clear the search'))}" title="${esc(t('Clear'))}" ${filter ? '' : 'hidden'}>${ic('shut')}</button></label>
  <div class="seg3" role="group" aria-label="${esc(t('For which AI'))}">${toolTabs().map(a => `<button class="b" data-a="tab" data-v="${a}" aria-pressed="${a === tab}">${a === 'all' ? `${esc(t('All AIs'))}${upCount ? `<em class="up" aria-label="${esc(t('Updates available'))}"></em>` : ''}` : nm(a)}</button>`).join('')}</div><div id="tc">${toolsFound()}</div></div>`;
}
// Typing changes only what is below the search field, so the caret stays where it is.
function toolsFind(v) { filter = v; $('tc').innerHTML = toolsFound(); const b = document.querySelector('.tfind button'); if (b) b.hidden = !v; }
function toolsFound() {
  const q = filter.trim(), hit = wanted(), html = tab === 'all' ? forAll(q, hit) : BUILT.includes(tab) ? forOwn(q, hit) : forAdded(q, hit);
  return html || `<p class="empty">${esc(t('Nothing here matches “{q}”.', { q }))}${tab === 'all' ? '' : ` <button class="b up" data-a="tab" data-v="all">${esc(t('Search all AIs'))}</button>`}</p>`;
}
const skillsLike = hit => allSkills().filter(k => hit('/' + k.name, k.about, tMsg(k.about))), serversLike = hit => S.settings.mcp.filter(s => !s.app && hit(s.name, s.url, ...(S.servers[s.id]?.tools || []).map(x => x.replace(/_/g, ' '))));
function forAll(q, hit) {
  const K = skillsLike(hit), M = serversLike(hit).filter(s => !s.hands), B = [[t('Open web pages'), t('Every AI can open links and see the page. Nobody is signed in there.'), 'ask'], [t('See your screen'), S.settings.screen ? t('Asks you each time.') : t('Off'), 'ask'], [t('Ask each other and work as a team'), t('See Working together in Settings.'), 'together']].filter(b => hit(b[0], b[1]));
  const builtIn = B.length ? `${sec(esc(t('Built in')))}<ul class="skl">${B.map(b => item(b[0], esc(b[1]), `<button class="b" data-a="toSet" data-v="${b[2]}">${esc(t('Change'))}</button>`)).join('')}</ul>` : '';
  const A = appsPart(q, hit);
  if (!q) return `<p class="soft lead">${esc(t('What you add here works with every AI in Plait, also those you connected yourself.'))}</p>
    ${A}
    ${handsPart(q, hit)}
    ${sec(esc(t('Skills')))}${skillList()}
    ${sec(esc(t('MCP servers')))}${M.length ? `<ul class="skl">${M.map(serverRow).join('')}</ul>` : `<p class="soft">${esc(t('Servers give your AIs new tools, such as a database or a program of your own.'))}</p>`}
    <div class="acts"><button class="b up" data-a="mcpEdit" data-v="">${ic('plus')}${esc(t('Add a server'))}</button></div>${builtIn}`;
  // What only one AI has is found as well, so nobody has to know where something was added.
  const theirs = BUILT.map(a => { const x = info(a), P = x.plugins.filter(p => hit(p.name, 'plugin', t('Plugin'))), V = x.mcp.filter(s => hit(s.name, 'server', t('MCP server'))), C = x.commands.filter(c => hit('/' + c.name, c.about, tMsg(c.about || ''))), n = P.length + V.length + C.length; if (!n) return '';
    return `<div class="${a}">${sec(esc(t('Only in {ai}', { ai: AI[a] })), n)}<ul class="skl">${P.map(p => item(p.name, esc(t('Plugin')), '')).join('')}${V.map(s => item(s.name, esc(t('MCP server')), '')).join('')}${C.slice(0, 6).map(c => item('/' + c.name, esc(clip(tMsg(c.about || ''), 150)), '')).join('')}</ul><div class="acts"><button class="b up" data-a="tabKeep" data-v="${a}">${esc(C.length > 6 ? t('Show all {n} in {ai}', { n, ai: AI[a] }) : t('Open {ai}', { ai: AI[a] }))}</button></div></div>`; }).join('');
  return A + handsPart(q, hit) + (K.length ? sec(esc(t('Skills')), K.length) + skillItems(K) : '') + (M.length ? `${sec(esc(t('MCP servers')), M.length)}<ul class="skl">${M.map(serverRow).join('')}</ul>` : '') + builtIn + theirs;
}
// An AI you added has no program of its own, so it uses what Plait gives every AI.
function forAdded(q, hit) {
  const on = serversLike(hit).filter(s => s.on), K = skillsLike(hit); if (q && !on.length && !K.length) return '';
  return `${q ? '' : `<p class="soft lead">${esc(t('{ai} has no plugins of its own. It works through Plait, with everything under All AIs.', { ai: AI[tab] }))}</p>${connectText(tab) ? `<p class="empty">${connectText(tab)}</p>` : ''}`}
    ${on.length ? `${sec(esc(t('MCP servers')), on.length)}<ul class="skl">${on.map(s => { const tn = S.servers[s.id]?.tools?.length || 0; return item(s.name, '', `<em>${esc(tn === 1 ? t('1 tool') : t('{n} tools', { n: tn }))}</em>`); }).join('')}</ul>` : q ? '' : `${sec(esc(t('MCP servers')))}<p class="soft">${esc(t('None yet.'))}</p>`}
    ${K.length ? sec(esc(t('Skills')), K.length) + (q ? skillItems(K, false) : skillGroups(false)) : ''}
    <div class="acts"><button class="b up" data-a="tab" data-v="all">${esc(t('Change under All AIs'))}</button></div>`;
}
function forOwn(q, hit) {
  const x = info(tab), cmds = x.commands.filter(c => hit('/' + c.name, c.about, tMsg(c.about || ''))), P = x.plugins.filter(p => hit(p.name)), V = x.mcp.filter(s => hit(s.name)), dis = working ? 'disabled' : ''; if (q && !cmds.length && !P.length && !V.length) return '';
  return `${q ? '' : `<p class="soft lead">${esc(t('Only {ai} uses these. Changes also apply in {program}.', { ai: AI[tab], program: ({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity' })[tab] }))}</p>`}
  ${working ? `<p class="note" role="status">${esc(working)}</p>` : ''}${x.state === 'signin' || x.state === 'missing' || x.state === 'error' ? `<div class="empty"><p>${connectText(tab)}</p>${joinBtn(tab)}</div>` : ''}${x.state === 'checking' && !x.commands.length ? `<p class="empty">${esc(t('Checking. This takes a few seconds.'))}</p>` : `
  ${P.length || !q ? sec(esc(t('Plugins')), P.length || '') : ''}${P.length ? `<ul class="skl">${P.map(p => item(p.name, '', `${p.options ? `<button class="b" data-a="plugSet" data-v="${esc(p.id)}" ${dis}>${esc(t('Options'))}</button>` : ''}<button class="b" data-a="plugDrop" data-v="${esc(p.id || p.name)}" aria-label="${esc(t('Remove {name}', { name: p.name }))}" ${dis}>${esc(t('Remove'))}</button>${tab === 'chatgpt' ? `<em>${esc(p.on ? t('On') : t('Off'))}</em>` : sw('plugFlip', p.id || p.name, p.on, p.name)}`)).join('')}</ul>` : q ? '' : `<p class="soft">${esc(t('None yet.'))}</p>`}
  ${q ? '' : `<div class="acts"><button class="b up" data-a="plugAdd" ${dis}>${ic('plus')}${esc(t('Add a plugin'))}</button></div>`}
  ${V.length || !q ? sec(esc(t('MCP servers')), V.length || '') : ''}${V.length ? `<ul class="skl">${V.map(s => item(s.name, s.on ? '' : esc(s.status ? tMsg(s.status) : t('off')), `${s.own ? `<button class="b" data-a="srvDrop" data-v="${esc(s.name)}" aria-label="${esc(t('Remove {name}', { name: s.name }))}" ${dis}>${esc(t('Remove'))}</button>` : `<em>${esc(/^plugin:/.test(s.name) || /^from /.test(s.status || '') ? t('From a plugin') : t('From your account'))}</em>`}${s.flips ? sw('srvFlip', s.name, s.on, s.name) : ''}`)).join('')}</ul>` : q ? '' : `<p class="soft">${esc(t('None yet.'))}</p>`}
  ${q ? '' : `<div class="acts"><button class="b up" data-a="srvAdd" ${dis}>${ic('plus')}${esc(t('Add a server'))}</button></div>
  <p class="soft note">${S.settings.load[tab] === 'full' ? '' : esc(t('Plain messages leave these out to save tokens. Typing one of {ai}’s / skills loads them, or choose Full in Settings.', { ai: AI[tab] }))}</p>`}
  ${cmds.length || !q ? sec(esc(t('Skills and commands')), cmds.length) + cmdList(cmds) : ''}`}`;
}
const redraw = () => { if (R.v === 'tools') document.activeElement?.id === 'tf' ? toolsFind(filter) : draw(); else if (R.v === 'settings') { part('skills'); part('ask'); } };
async function busy(text, fn, done) { if (working) return; working = text; redraw(); try { await fn(); if (done) toast(done); return true; } catch (e) { bad(e); } finally { working = ''; redraw(); } }

/* ---------- dialogs ---------- */
function dialog(html, onsubmit, onclick) {
  const d = $('prov'); d.innerHTML = `<form method="dialog">${html}</form>`;
  d.onclick = e => { const b = e.target.closest('button'); if (e.target === d || b?.hasAttribute('data-close')) return d.close(); if (b) onclick?.(b, d); };
  d.onsubmit = async e => { e.preventDefault(); e.stopPropagation(); const b = d.querySelector('.go'); if (b.disabled) return; b.disabled = true; $('pe').textContent = ''; try { await onsubmit(d); d.close(); } catch (x) { $('pe').textContent = said(x); } b.disabled = false; };
  if (!d.open) d.showModal(); d.querySelector('[autofocus],input,textarea')?.focus(); return d;
}
const foot = (go, more = '') => `<p class="note" id="pe" role="alert"></p><div class="acts"><button class="b go acc">${go}</button>${more}<button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div>`;
function skillForm(name, from) {
  const L = S.settings.skills, at = L.findIndex(s => s.name === name), base = S.builtIn.find(s => s.name === name), k = from || L[at] || base || { name: '', about: '', prompt: '', team: false }, isNew = !!from || !name;
  dialog(`<h2>${esc(from ? t('Add /{name}', { name: k.name }) : name ? t('Edit /{name}', { name }) : t('Write a skill'))}</h2>${from ? `<p class="soft hintx">${esc(t('Read the instructions before you add it. Your AIs will follow them.'))}</p>` : base && at < 0 ? `<p class="soft hintx">${esc(t('Your changes are kept as your own version. You can go back to Plait’s at any time.'))}</p>` : ''}
    <label class="lbl" for="kn">${esc(t('Name, typed after /'))}</label><input class="fld" id="kn" maxlength="40" value="${esc(k.name)}" placeholder="${esc(t('proofread'))}" spellcheck="false" required ${base ? 'readonly' : ''}>
    <label class="lbl" for="ka">${esc(t('What it does, and when to use it'))}</label><input class="fld" id="ka" maxlength="400" value="${esc(k.about)}" placeholder="${esc(t('Shown in the menu'))}"><label class="lbl" for="kp">${esc(t('Instructions for the AI'))}</label><textarea class="fld" id="kp" maxlength="60000" required placeholder="${esc(t('1. What the result should be\n2. The steps, in order\n3. What to check before finishing\n4. The shape of the answer'))}">${esc(k.prompt)}</textarea>
    <div class="lbl">${esc(t('Who works on it'))}</div><label class="op"><input type="radio" name="kt" value="" ${k.team ? '' : 'checked'}><span>${esc(t('One AI'))}<small>${esc(t('Best for most skills. Uses the least of your plan.'))}</small></span></label><label class="op"><input type="radio" name="kt" value="1" ${k.team ? 'checked' : ''}><span>${esc(t('One AI leads the others'))}<small>${esc(t('For big tasks with separate parts. You approve the team first.'))}</small></span></label>
    ${foot(esc(isNew ? t('Add') : t('Save')), at >= 0 && !from ? `<button type="button" class="b" data-del>${esc(base ? t('Use Plait’s version') : t('Delete'))}</button>` : '')}`,
  async d => {
    const n = slug($('kn').value.replace(/^\/+/, '')); if (!n) throw new Error(t('Use letters or numbers in the name.'));
    if (n === 'ask' || (n !== name && allSkills().some(s => s.name === n))) throw new Error(t('That name is already used. Choose another.'));
    const s = { ...(k.dir && { dir: k.dir }), name: n, about: $('ka').value.trim(), prompt: $('kp').value.trim(), team: !!d.querySelector('[name=kt]:checked').value };
    if (at >= 0 && !from) L[at] = s; else L.push(s); await saveSettings(); stale(); redraw();
  }, (b, d) => { if (!b.hasAttribute('data-del')) return; L.splice(at, 1); saveSettings(); d.close(); redraw(); toast(base ? t('/{name} is Plait’s version again.', { name: k.name }) : t('/{name} deleted.', { name: k.name }), () => { L.splice(at, 0, k); saveSettings(); redraw(); }); });
}
// ai: for one AI's own program. Otherwise the server belongs to Plait and serves every AI.
async function serverForm({ id, ai }) {
  const s = S.settings.mcp.find(x => x.id === id), line = s ? await plait.serverText(id) : '';
  dialog(`<h2>${esc(s ? t('Edit {name}', { name: s.name }) : ai ? t('Add a server to {ai}', { ai: AI[ai] }) : t('Add a server for all AIs'))}</h2>
    <label class="lbl" for="sn">${esc(t('Name'))}</label><input class="fld" id="sn" maxlength="30" value="${esc(s?.name || '')}" placeholder="notion" spellcheck="false">
    <label class="lbl" for="st">${esc(t('Address, command or JSON'))}</label><textarea class="fld short" id="st" spellcheck="false" required placeholder="${esc(t('https://mcp.example.com/mcp\nor: npx -y some-server\nor the JSON block from its instructions'))}">${esc(line)}</textarea>
    <label class="lbl" for="sk">${esc(t('Keys, if it needs any'))}</label><textarea class="fld short" id="sk" spellcheck="false" autocomplete="off" placeholder="${esc(s ? t('Leave empty to keep the saved keys') : t('API_KEY=…\nFor a web address: Authorization=Bearer …'))}"></textarea>
    <p class="soft hintx">${esc(ai ? t('Saved by {program} in its own settings. A command runs a program on this computer, so add only servers you trust.', { program: ({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity' })[ai] }) : t('Keys are encrypted by Windows and only given to this server. A command runs a program on this computer, so add only servers you trust.'))}</p>${foot(esc(s ? t('Save') : t('Add')), s ? `<button type="button" class="b" data-del>${esc(t('Remove'))}</button>` : '')}`,
  async () => { const x = { name: $('sn').value.trim(), text: $('st').value, keys: $('sk').value }; if (ai) { await plait.vendorServer(ai, 'add', x); toast(t('Added to {ai}.', { ai: AI[ai] })); } else if ((await plait.saveServer({ id, ...x }))?.showsKey) setTimeout(() => sure(t('This server shows a key'), t('The address or command seems to hold a key. Plait stores it as it is, and a backup would include it. If the server allows it, move the key to the Keys box, where it is encrypted.'), t('OK')), 50); },
  async (b, d) => { if (b.hasAttribute('data-del')) { d.close(); if (await sure(t('Remove {name}?', { name: s.name }), t('Its keys are deleted too.'), t('Remove'), true)) plait.dropServer(id).catch(bad); } });
}
const TRUST = 'A plugin can run programs on this computer and change what the AI does. Add only plugins from people you trust.';
function plugForm() {
  const ai = tab, shop = ai !== 'gemini'; let n = 0;
  const d = dialog(`<h2>${esc(t('Add a plugin to {ai}', { ai: AI[ai] }))}</h2><p class="soft hintx">${esc(t(TRUST))}</p>${shop ? `<input class="fld" id="pq" placeholder="${esc(t('Search'))}" aria-label="${esc(t('Search plugins'))}" autofocus><div class="found" id="pf" aria-live="polite"><p class="soft">${esc(t('Loading the list.'))}</p></div><label class="lbl" for="ps">${esc(t('Add another source'))}</label><input class="fld" id="ps" placeholder="${esc(t('owner/repository on GitHub'))}" spellcheck="false">` : `<label class="lbl" for="pn">${esc(t('Name or folder'))}</label><input class="fld" id="pn" placeholder="${esc(t('plugin@marketplace, or C:\\my-plugin'))}" spellcheck="false" required autofocus>`}${foot(esc(shop ? t('Add source') : t('Add')))}`,
  async () => { if (!shop) { await plait.plugin(ai, 'add', $('pn').value); toast(t('Plugin added.')); return; } if (!$('ps').value.trim()) throw new Error(t('Choose a plugin above, or type a source.')); await plait.plugin(ai, 'shop', $('ps').value); $('ps').value = ''; toast(t('Source added. Its plugins are in the list now.')); await look(); throw new Error(''); },
  async b => { if (!b.dataset.get) return; b.disabled = true; b.textContent = t('Adding'); try { await plait.plugin(ai, 'add', b.dataset.get); b.textContent = t('Added'); toast(t('Plugin added.')); } catch (e) { b.disabled = false; b.textContent = t('Add'); $('pe').textContent = said(e); } });
  async function look() { const mine = ++n; try { const r = await plait.catalog(ai, $('pq').value); if (mine !== n || !$('pf')) return; $('pf').innerHTML = r.list.length ? `<ul class="skl">${r.list.map(p => item(p.name, `${esc(clip(tMsg(p.about), 130))} <i>${esc(p.shop)}</i>`, `<button type="button" class="b up" data-get="${esc(p.id)}">${esc(t('Add'))}</button>`)).join('')}</ul>${r.total > r.list.length ? `<p class="soft">${esc(t('{n} found. Search to narrow them down.', { n: r.total.toLocaleString(locale()) }))}</p>` : ''}` : `<p class="soft">${esc(t('Nothing found.'))}</p>`; } catch (e) { if ($('pf')) $('pf').innerHTML = `<p class="soft">${esc(said(e))}</p>`; } }
  if (shop) { let timer; $('pq').oninput = () => { clearTimeout(timer); timer = setTimeout(look, 160); }; $('pq').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); }; look(); } return d;
}
async function plugOptions(name) {
  let o; try { o = await plait.pluginOptions(name); } catch (e) { return bad(e); }
  if (!o.length) return toast(t('This plugin has no options.'));
  dialog(`<h2>${esc(t('Options for {name}', { name: name.split('@')[0] }))}</h2>${o.map((x, i) => `<label class="lbl" for="o${i}">${esc(tMsg(x.title))}</label><input class="fld" id="o${i}" data-k="${esc(x.key)}" type="${x.secret ? 'password' : 'text'}" autocomplete="off" value="${esc(x.value)}" placeholder="${x.set ? esc(t('Saved. Leave empty to keep it')) : esc(tMsg(x.hint))}">${x.about ? `<p class="soft hintx">${esc(clip(tMsg(x.about), 220))}</p>` : ''}`).join('')}${foot(esc(t('Save')))}`,
    async d => { const v = Object.fromEntries([...d.querySelectorAll('[data-k]')].filter(i => i.value !== i.defaultValue).map(i => [i.dataset.k, i.value])); if (Object.keys(v).length) await plait.pluginConfigure(name, v); toast(t('Saved.')); });
}
const toolAct = {
  tab(v, b) { tab = v; if (!b?.closest('.empty')) filter = ''; draw(); }, tabKeep(v) { tab = v; draw(1); }, tclear() { filter = ''; draw(); $('tf').focus(); }, toSet(v) { setTimeout(() => document.querySelector(`.rail [data-v="${v}"]`)?.click(), 60); document.querySelector('[data-a="settings"]').click(); },
  skill: v => skillForm(v), mcpEdit: v => serverForm({ id: v }), srvAdd: () => serverForm({ ai: tab }), plugAdd: plugForm, plugSet: plugOptions,
  mcpFlip(v) { const s = S.settings.mcp.find(x => x.id === v); s.on = !s.on; saveSettings(); redraw(); if (s.on) plait.checkServer(v); }, mcpTry(v) { plait.checkServer(v); },
  async checkToolUpdates() {
    try {
      const r = await plait.checkToolUpdates(false);
      if (r.state === 'error') toast(r.error ? tMsg(r.error) : t('Could not check for tool updates.'));
      else if (r.count) toast(r.count === 1 ? t('1 tool update available.') : t('{n} tool updates available.', { n: r.count }));
      else toast(t('All external tools are up to date.'));
    } catch (e) { bad(e); }
  },
  async updateTool(id) {
    if (toolUpdating[id]) return;
    toolUpdating[id] = true; redraw();
    try { const r = await plait.updateTool(id); toast(t('Updated to v{version}.', { version: r.version })); }
    catch (e) { bad(e); } finally { delete toolUpdating[id]; redraw(); }
  },
  async skillFolder() { try { const s = await plait.skillFrom(); if (s) skillForm('', s); } catch (e) { bad(e); } },
  skillLink() { dialog(`<h2>${esc(t('Add a skill from GitHub'))}</h2><label class="lbl" for="gl">${esc(t('Link to the skill’s folder'))}</label><input class="fld" id="gl" placeholder="https://github.com/owner/repository/tree/main/skills/name" spellcheck="false" required><p class="soft hintx">${esc(t('The folder must hold a SKILL.md. You can read it before it is added.'))}</p>${foot(esc(t('Get it')))}`, async () => { const s = await plait.skillFrom($('gl').value); setTimeout(() => skillForm('', s), 0); }); },
  plugFlip(v) { const p = info(tab).plugins.find(x => (x.id || x.name) === v), ai = tab; busy(p.on ? t('Turning {name} off.', { name: p.name }) : t('Turning {name} on.', { name: p.name }), () => plait.plugin(ai, p.on ? 'off' : 'on', v)); },
  async plugDrop(v) { const ai = tab, pname = v.split('@')[0]; if (await sure(t('Remove {name}?', { name: pname }), t('It is removed from {program} as well.', { program: ({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity' })[ai] }), t('Remove'), true)) busy(t('Removing {name}.', { name: pname }), () => plait.plugin(ai, 'remove', v), t('Plugin removed.')); },
  srvFlip(v) { const s = info(tab).mcp.find(x => x.name === v), ai = tab; busy(t('Changing {name}.', { name: v }), () => plait.vendorServer(ai, s.on ? 'off' : 'on', v)); },
  async srvDrop(v) { const ai = tab; if (await sure(t('Remove {name}?', { name: v }), t('It is removed from {program} as well.', { program: ({ claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity' })[ai] }), t('Remove'), true)) busy(t('Removing {name}.', { name: v }), () => plait.vendorServer(ai, 'remove', v), t('Server removed.')); },
};
