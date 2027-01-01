/* global rule, MARKS, join, PROG, modelName, kindOf, BUILT, HUE, sure, $, esc, S, plait, AI, I, ic, nm, info, tight, k, clip, connectText, skillList, saveSettings, todayTokens, outUntil, until, clock, draw, nav, toast, oops, reduced, applyLook, works, t, tMsg, locale, LANGS */
// The settings page. Every control is named by its place in S.settings, for example "load.claude".
const SECTIONS = [['ais', 'Your AIs'], ['together', 'Working together'], ['skills', 'Skills'], ['ask', 'Permissions'], ['write', 'Writing messages'], ['alerts', 'Notifications'], ['look', 'Look'], ['sync', 'Chat sync'], ['data', 'Your data'], ['keys', 'Shortcuts'], ['about', 'About']];
let spot = 'ais', openAi = '', facts = null;

const read = key => key.split('.').reduce((o, p) => o?.[p], S.settings);
const put = (key, v) => { const p = key.split('.'), l = p.pop(), o = p.reduce((o, x) => o[x] ||= {}, S.settings); if (v === '') delete o[l]; else o[l] = v; };
const seg = (key, L) => `<div class="seg3" role="group">${L.map(([v, label]) => `<button class="b" data-a="set" data-v="${key}=${v}" aria-pressed="${String(read(key) ?? '') === v}">${esc(label)}</button>`).join('')}</div>`;
const flip = (key, name) => `<button class="switch" role="switch" data-a="flip" data-v="${key}" aria-checked="${!!read(key)}" aria-label="${esc(name)}"><i></i></button>`;
const choice = (key, L, name) => `<select class="fld" data-set="${key}" aria-label="${esc(name)}"><button><selectedcontent></selectedcontent></button><div class="ops">${L.map(([v, label]) => `<option value="${esc(v)}" ${String(read(key) ?? '') === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}</div></select>`;
const usualHue = a => ({ claude: 355, chatgpt: 70, gemini: 195 })[a] ?? S.settings.custom.find(c => c.id === a)?.hue ?? 0;
const joined = a => AI[a] && !S.settings.off[a] && !['missing', 'signin'].includes(info(a).state);
const range = (key, name, other, ai) => `<input class="rng ${ai || ''}" type="range" min="0" max="359" data-range="${key}" value="${read(key) ?? other ?? 0}" aria-label="${esc(name)}" ${ai ? `style="--bead:var(--${ai})"` : key === 'tint' ? 'style="--bead:oklch(.7 .1 var(--th))"' : ''}>`;
const line = (name, about, control) => `<div class="set"><div><b>${name}</b>${about ? `<p>${about}</p>` : ''}</div><div class="ctl">${control}</div></div>`;

// Settings that belong together, under a small heading.
const group = (name, html) => `<div class="grp" role="group" aria-label="${name}"><h3>${name}</h3>${html}</div>`;
const keys = L => `<dl class="keys">${L.map(([a, b]) => `<div><dt>${esc(b)}</dt><dd>${a.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}</dd></div>`).join('')}</dl>`;

function aiState(a) {
  const x = info(a), l = outUntil(a), w = tight(a);
  if (S.settings.off[a]) return t('Turned off');
  return x.state === 'missing' ? t('Not installed') : x.state === 'signin' ? t('Signed out') : x.state === 'error' ? t('Has a problem') : l ? t('Out {until}', { until: until(l) }) : w ? (w.resets ? t('{left}% left, resets {time}', { left: w.left, time: clock(w.resets) }) : t('{left}% left, resets later', { left: w.left })) : x.state === 'checking' ? t('Checking') : x.local ? t('Connected, runs on this computer') : t('Connected');
}
// An AI at an address has no usual model, so Plait names the one it would take. The same list is in the message box.
function modelOps(a) {
  const x = info(a), own = S.settings.models[a] || '', at = S.settings.custom.some(c => c.id === a && !c.kind), no = x.refused || [], b = at && x.models.find(m => m.id === x.best && !no.includes(m.id));
  const L = [...(at || !x.models.length ? [{ id: '', name: at ? (b ? t('Auto · {model}', { model: b.name.split('/').pop() }) : t('Auto')) : t('Default') }] : []), ...x.models, ...(own && !x.models.some(m => m.id === own) ? [{ id: own, name: own }] : [])];
  return L.map(m => {
    const label = no.includes(m.id) ? (at ? t('{model} (cannot chat here)', { model: modelName(m) }) : t('{model} (not in your plan)', { model: modelName(m) })) : modelName(m);
    return `<option value="${esc(m.id)}" ${m.id === own ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
}
const effort = a => EFFORT[a] || (S.settings.custom.some(c => c.id === a && !c.kind) ? ['low', 'medium', 'high'] : null);
const EFFORT = { claude: ['low', 'medium', 'high', 'xhigh', 'max'], chatgpt: ['low', 'medium', 'high', 'xhigh'] };
const tier = (a, level, models) => choice(`tiers.${a}.${level}`, [['', t('Chosen by Plait')], ...models.filter(m => m.id).map(m => [m.id, modelName(m)])], level === 'light' ? t('{ai} small model', { ai: AI[a] }) : t('{ai} strong model', { ai: AI[a] }));
function aiCard(a, i) {
  const added = !BUILT.includes(a);
  const x = info(a), open = openAi === a, models = x.models.length ? x.models : [{ id: '', name: t('Default') }], own = read('models.' + a);
  return `<li class="${a} ${open ? 'open' : ''}" data-id="${a}"><div class="aih"><button class="b ico grip" data-grip="${a}" aria-label="${esc(t('{ai}, position {pos} of {total}. Use the arrow keys to move.', { ai: AI[a], pos: i + 1, total: S.settings.order.length }))}" title="${esc(t('Drag to reorder'))}">${ic('grip')}</button>
  <button class="ait" data-a="openai" data-v="${a}" aria-expanded="${open}"><span>${nm(a)}<small>${esc(aiState(a))}</small></span>${ic('chev', 'chev')}</button>
  <button class="switch" role="switch" data-a="offai" data-v="${a}" aria-checked="${!S.settings.off[a]}" aria-label="${esc(t('Use {ai}', { ai: AI[a] }))}"><i></i></button></div>
  <div class="aib"><div>${open ? `${connectText(a) ? `<p class="note">${connectText(a)}</p>` : ''}
  ${line(esc(t('Model')), esc(!BUILT.includes(a) && !S.settings.custom.find(c => c.id === a)?.kind ? t('Auto takes one that is good with tools. If you choose your own for real work, pick one that can use tools.') : x.refused?.length ? t('Models marked “not in your plan” were refused by the provider. Plait then uses one your plan includes.') : models.some(m => m.cost) ? t('A model that costs money is used only if you choose it.') : t('If your plan does not include it, Plait uses one that it does.')), `<select class="fld" data-set="models.${a}" aria-label="${esc(t('{ai} model', { ai: AI[a] }))}"><button><selectedcontent></selectedcontent></button><div class="ops">${modelOps(a)}<option value="+">${esc(t('Type a model name…'))}</option></div></select>`)}
  ${models.find(m => m.id === (own || ''))?.learns ? `<p class="note">${esc(t('This free model may keep what you send and learn from it. Do not use it for private files or work you want to keep to yourself.'))}</p>` : ''}
  ${effort(a) ? line(esc(t('Thinking')), esc(EFFORT[a] ? t('More thinking costs more tokens and time.') : t('More thinking costs more tokens and time. A model that has no such setting ignores it.')), choice('effort.' + a, [['', t('Default')], ...effort(a).map(e => [e, t({ low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Very high', max: 'Maximum' }[e])])], t('Thinking'))) : ''}
  ${line(esc(t('Small model')), esc(t('For simple parts when this AI works in a team.')), tier(a, 'light', models))}${line(esc(t('Strong model')), esc(t('For the hardest parts in a team.')), tier(a, 'heavy', models))}
  ${added ? '' : line(esc(t('Plugins and skills')), esc(t('Light leaves them out of plain messages, which uses far fewer tokens. Typing a / skill loads them for that work.')), seg('load.' + a, [['light', t('Light')], ['full', t('Full')]]))}
  <div class="acts">${joinBtn(a)}<button class="b up" data-a="refresh" data-v="${a}">${esc(t('Check connection'))}</button>${added ? `<button class="b" data-a="provider" data-v="${a}">${esc(t('Edit'))}</button><button class="b" data-a="dropai" data-v="${a}">${esc(t('Remove'))}</button>` : `<button class="b" data-a="toolsof" data-v="${a}">${esc(t('See its plugins and tools'))}</button>`}</div>` : ''}</div></div></li>`;
}
const updateText = () => {
  const u = S.update || {};
  return ({
    checking: () => esc(t('Looking for a new version.')),
    loading: () => esc(u.percent ? t('Downloading {version}, {percent}%.', { version: u.version || '', percent: u.percent }) : t('Downloading {version}.', { version: u.version || '' })),
    ready: () => esc(t('{version} is ready. It installs when you restart.', { version: u.version || '' })),
    latest: () => esc(t('You have the newest version.')),
    error: () => esc(tMsg(u.error || '')),
  })[u.state]?.() || '';
};
// Claude Code, Codex, Antigravity CLI, and any added CLI programs (such as OpenCode), with their versions.
const progList = () => {
  const seen = new Set();
  const rows = [
    ...BUILT.map(id => ({ id, key: id })),
    ...S.settings.custom.filter(c => !c.gone && c.kind).map(c => ({ id: c.id, key: c.kind })),
  ].filter(({ key }) => !seen.has(key) && (S.programs?.[key]?.version || S.programs?.[key]?.state) && seen.add(key));
  const any = rows.some(({ key }) => ['checking', 'updating'].includes(S.programs[key].state));
  const tell = p => ({
    checking: () => esc(t('Looking for a new version.')),
    updating: () => esc(p.latest ? t('Updating to {version}.', { version: p.latest }) : t('Updating.')),
    latest: () => esc(p.was ? t('Updated from {version}.', { version: p.was }) : t('Newest version.')),
    pinned: () => esc(t('Managed by Plait (pinned for compatibility).')),
    waiting: () => esc(p.latest ? t('{version} is out. It updates when the program is not in use.', { version: p.latest }) : t('Waiting to look. It updates when the program is not in use.')),
    held: () => esc(t('{version} is a big change. Plait waits until it works with it.', { version: p.latest || '' })),
    error: () => esc(p.error ? tMsg(p.error) : t('The update did not work.')),
  })[p.state]?.() || (p.at ? esc(t('Checked {time}.', { time: clock(p.at) })) : '');
  return line(
    rows.length ? rows.map(({ id, key }) => `<span class="progv">${nm(id)} <span class="soft">${esc(PROG[key] || key)}${S.programs[key].version ? ` ${esc(S.programs[key].version)}` : ''}. ${tell(S.programs[key])}</span></span>`).join('') : esc(t('Versions')),
    rows.length ? '' : esc(t('Look now to see which versions you have.')),
    `<button class="b up" data-a="checkPrograms" ${any ? 'disabled' : ''}>${esc(any ? t('Checking…') : t('Check for updates'))}</button>`,
  );
};
const CREDITS = [
  ['pstack', 'Ideas in Plait’s own skills. By Lauren Tan, open source under the MIT licence.', 'https://github.com/cursor/plugins/tree/main/pstack'],
  ['Advanced Delegation', 'Choosing the right AI and model for each thread. By Nous Research, open source under the MIT licence.', 'https://github.com/NousResearch/hermes-official-plugins/tree/main/advanced-delegation'],
  ['context-mode', 'What makes compacting good. By Mert Koseoglu.', 'https://github.com/mksglu/context-mode'],
  ['graphify', 'The idea of a memory for each space. By Safi Shamsi and contributors, open source under the Apache-2.0 licence.', 'https://github.com/Graphify-Labs/graphify'],
];
const PARTS = {
  ais: () => `<p class="lead">${esc(t('The first one answers new work. When it is out or turned off, the next one is offered. Drag to reorder.'))}</p><ul id="ais" class="sort">${S.settings.order.map(aiCard).join('')}</ul><button class="b up addai" data-a="provider">${ic('plus')}${esc(t('Add another AI'))}</button>${searchLine()}
    <div class="set tall"><div><b>${esc(t('What every AI should know about you'))}</b><p>${esc(t('Added to every AI’s instructions, so keep it short.'))}</p></div><textarea class="fld" data-text="about" rows="3" maxlength="2000" placeholder="${esc(t('For example: I study biology. Keep answers short and show your sources.'))}" aria-label="${esc(t('What every AI should know about you'))}">${esc(S.settings.about)}</textarea></div>`,
  together: () => line(esc(t('AIs asking each other')), esc(t('One AI can put a question to another. It uses both plans.')), seg('relay', [['ask', t('Ask me')], ['allow', t('Always allow')], ['off', t('Off')]]))
    + line(esc(t('How much the next AI gets')), esc(t('When you switch, it gets the newest messages whole and short notes on the older ones. It can look up the rest.')), seg('history', [['short', t('Short')], ['normal', t('Normal')], ['long', t('Long')]]))
    + line(esc(t('Open threads by itself')), esc(t('For finding sources, ideas, checks and big tasks, an AI splits the work over several helpers. Plait picks the AI and model for each part, and learns which do well. A later message about that work goes back to the same helper.')), seg('threads', [['off', t('Off')], ['auto', t('When it helps')], ['more', t('Often')]]))
    + line(esc(t('Small models read long files')), esc(S.settings.relay === 'allow' ? t('Long or many files and long web pages go to small models first. The AI of the chat gets notes with page numbers and opens the pages that matter, so your chat fills up more slowly. The text can go to any of your AIs.') : t('Long or many files and long web pages go to small models first. The AI of the chat gets notes with page numbers and opens the pages that matter, so your chat fills up more slowly. As AIs may not work together without asking, only a smaller model of the same AI reads.')), flip('readers', t('Small models read long files')))
    + line(esc(t('Big tasks as jobs')), esc(S.settings.relay === 'ask' ? t('Long work is split into steps. Each runs in its own chat, in order, and the reports come back to yours. As AIs have to ask you before they work together, these jobs use only the AI of the chat.') : t('Long work is split into steps. Each runs in its own chat, in order, and the reports come back to yours.')), seg('jobs', [['auto', t('Start by itself')], ['ask', t('Ask me first')], ['off', t('Off')]]))
    + line(esc(t('Review answers by itself')), esc(S.settings.relay === 'off' ? t('This needs AIs asking each other, which is turned off above.') : t('Two other AIs look for mistakes in an answer that changed files or made a page, or also in research with sources. What they find is checked before you see it. It uses their plans too and takes longer.')), seg('review', [['off', t('Off')], ['files', t('Changed files')], ['research', t('Files and research')]]))
    + line(esc(t('Compact long chats')), esc(t('When an AI holds a lot of a chat, it goes on from short notes. Answers stay quick and use less of your plan. The chat itself stays complete.')), `<button class="switch acc" role="switch" data-a="compactFlip" aria-checked="${S.settings.compact !== 'off'}" aria-label="${esc(t('Compact long chats'))}"><i></i></button>`),
  skills: () => `<p class="lead">${esc(t('Type / and the name in any message. A skill can stay with one AI, or let that AI lead the others.'))}</p>${line(esc(t('Use skills by itself')), esc(t('You need not know their names. When you write "test me on chapter 3", the AI sees that you mean the skill quiz and uses it.')), flip('skillself', t('Use skills by itself')))}${skillList()}`,
  ask: () => line(esc(t('Permission mode')), esc(t('How much an AI can do without asking first. It applies to every chat, and you can also switch it in the message box.')), seg('edits', [['ask', t('Ask me')], ['allow', t('Auto-edit')], ['full', t('No guardrails')]]))
    + line(esc(t('Commands and plugins')), esc(t('In Ask me and Auto-edit, Plait shows the exact command first. No guardrails runs them without asking.')), `<span class="soft">${esc(S.settings.edits === 'full' ? t('Runs without asking') : t('Always asks'))}</span>`)
    + line(esc(t('Opening web pages')), esc(t('AIs can open links and read pages by themselves. Addresses on your computer or home network ask first, except with No guardrails.')), seg('web', [['allow', t('Allow')], ['ask', t('Ask me')], ['off', t('Off')]]))
    + line(esc(t('Seeing your screen')), esc(t('An AI can ask for one picture of your main screen. You decide each time, except with No guardrails.')), flip('screen', t('Let AIs ask to see the screen')))
    + group(esc(t('Using the computer')), `<p class="soft lead">${esc(t('Off until you set it up, because a page or file could trick an AI into clicking. Choose what you need. It then works with every AI in Plait.'))}</p>${handsNote()}${handsList()}`),
  write: () => line(esc(t('Send with')), '', seg('enter', [['enter', 'Enter'], ['ctrl', 'Ctrl + Enter']]))
    + line(esc(t('Suggest a space while I type')), esc(t('Matches your words with work you already have. Runs on this computer.')), flip('suggest', t('Suggest a space'))),
  alerts: () => line(esc(t('Notifications')), esc(t('Tells you when an AI needs you, or finishes a chat you are not looking at.')), flip('notify', t('Notifications')))
    + (S.settings.notify ? line(esc(t('When a chat is done')), esc(t('Off: only when an AI has a question, needs permission or cannot go on.')), flip('notifyDone', t('Notify when a chat is done')))
    + line(esc(t('Windows banners')), esc(t('Shows them over your other apps too. Off: Plait only glows in the taskbar.')), flip('notifyWin', t('Windows banners')))
    + line(esc(t('Sound')), '', flip('notifySound', t('Notification sound')))
    + (S.settings.notifyWin ? line(esc(t('No banner, only a glow?')), esc(t('Then Windows is holding it back. Its “do not disturb” turns on by itself while a screen is duplicated or an app fills the screen.')), `<button class="b up" data-a="windowsAlerts">${esc(t('Windows settings'))}</button>`) : '') : ''),
  look: () => group(esc(t('Language')), line(esc(t('App language')), esc(t('Changes menus, labels and notifications right away.')), seg('lang', LANGS)))
    + group(esc(t('Colours')), line(esc(t('Theme')), '', seg('theme', [['system', 'Windows'], ['light', t('Light')], ['dark', t('Dark')]]))
    + line(esc(t('Background')), esc(t('Tints the whole app.')), range('tint', t('Background colour')))
    + line(esc(t('Tint strength')), '', seg('tintc', [['0', t('None')], ['1', t('Soft')], ['3', t('Strong')]]))
    + line(esc(t('Accent')), esc(t('Buttons, switches and marks that belong to Plait itself.')), range('accent', t('Accent colour')))
    + line(esc(t('Start over')), esc(t('Puts Plait’s own colours back, for the AIs below too.')), `<button class="b up" data-a="plainLook">${esc(t('Reset colours'))}</button>`))
    + group(esc(t('Your AIs')), (L => L.length ? `<p class="lead">${esc(t('Each AI you have connected. Click a symbol to change it, and drag the bead for its colour.'))}</p>${L.map(a => line(`<button class="b ico mark ${a}" data-a="mark" data-v="${a}" aria-label="${esc(t('Change the symbol of {ai}', { ai: AI[a] }))}" aria-haspopup="true" title="${esc(t('Change symbol'))}">${ic(a)}</button>${AI[a]}`, '', range('hues.' + a, t('{ai} colour', { ai: AI[a] }), usualHue(a), a))).join('')}` : `<p class="lead">${esc(t('No AI is connected yet. Add one under Your AIs.'))}</p>`)(S.settings.order.filter(joined)))
    + group(esc(t('Size and movement')), line(esc(t('Depth')), esc(t('How far things lift off the page.')), seg('depth', [['0', t('Flat')], ['1', t('Normal')], ['1.7', t('Deep')]]))
    + line(esc(t('Text size')), '', seg('zoom', [['0.9', t('Small')], ['1', t('Normal')], ['1.15', t('Large')], ['1.3', t('Larger')]]))
    + line(esc(t('Less motion')), esc(t('Turns off springs and sliding.')), flip('still', t('Less motion')))
    + line(esc(t('Narrow sidebar')), '', flip('slim', t('Narrow sidebar')))),
  sync: () => `<p class="lead">${esc(t('Chats you have in these programs appear in Plait while it is open, and you can continue them here.'))}</p>`
    + [['claude', 'Claude Code and the Code tab in the Claude app'], ['chatgpt', 'Codex app, terminal and editor'], ['gemini', 'Antigravity CLI, checked when you open Plait or return to it']].map(([a, desc]) => line(nm(a), esc(t(desc)), flip('sync.' + a, t('Sync {ai}', { ai: AI[a] })))).join('')
    + line(esc(t('Chats from claude.ai, chatgpt.com and gemini.google.com')), esc(t('These websites offer no way for an app to sync live. Plait shows you how to get your chats as a file, and brings them in.')), `<button class="b up" data-a="chats">${esc(t('Bring them in'))}</button>`),
  data: () => group(esc(t('Where it is kept')), line(esc(t('Folder for files')), `<span class="path">${esc(facts?.root || '')}</span>`, `<button class="b up" data-a="root">${esc(t('Change'))}</button>`)
    + line(esc(t('Your conversations')), esc(facts ? t('{count} saved on this computer only, {mb} MB. Plait has no server.', { count: works.size.toLocaleString(locale()), mb: facts.mb }) : t('{count} saved on this computer only. Plait has no server.', { count: works.size.toLocaleString(locale()) })), `<button class="b up" data-a="dataFolder">${esc(t('Show in folder'))}</button>`))
    + group(esc(t('Backup and deleting')), line(esc(t('Backup')), esc(t('One file with all conversations and settings.')), `<button class="b up" data-a="backup">${esc(t('Save backup'))}</button><button class="b" data-a="restoreBackup">${esc(t('Restore'))}</button>`)
    + line(esc(t('Delete all conversations')), esc(t('Also empties Deleted chats. Files in your folders are kept, and so are the AI programs’ own copies.')), `<button class="b" data-a="wipe">${esc(t('Delete…'))}</button>`)),
  keys: () => `<div class="two">${group(esc(t('Anywhere')), keys([['Ctrl N', t('New')], ['Ctrl K', t('Find')], ['Ctrl ,', t('Settings')], ['Esc', t('Close or stop')]]))}${group(esc(t('In a message')), keys([['/', t('Commands and skills')], ['@', t('Ask another AI')], ['/swarm', t('Start a team')], [S.settings.enter === 'ctrl' ? 'Ctrl Enter' : 'Enter', t('Send')]]))}</div>`,
  about: () => group(esc(t('Version')), line(`Plait ${esc(facts?.version || '')}`, updateText(), S.update?.state === 'ready' ? `<button class="b go acc" data-a="installUpdate">${esc(t('Restart and update'))}</button>` : `<button class="b up" data-a="checkUpdate" ${['checking', 'loading'].includes(S.update?.state) ? 'disabled' : ''}>${esc(t('Check for updates'))}</button>`)
    + line(esc(t('Update by itself')), esc(t('Looks when Plait opens, and once a day. It installs when you quit or restart Plait.')), flip('update', t('Update by itself'))))
    + group(esc(t('The AIs’ own programs')), `${progList()}${line(esc(t('Keep them up to date')), esc(S.settings.update ? t('Looks once a day and updates while no AI works. If a new version does not start, Plait puts it right.') : t('Off while “Update by itself” is off.')), flip('programs', t('Keep the AI programs up to date')))}`)
    + group(esc(t('On this computer')), line(esc(t('Keep running when I close the window')), esc(t('Plait stays by the clock, so answers and automations carry on. Right-click it there to quit.')), flip('tray', t('Keep running when I close the window')))
    + line(esc(t('Open Plait when Windows starts')), esc(S.settings.tray ? t('It waits by the clock, without opening the window.') : ''), flip('startup', t('Open when Windows starts')))
    + line(esc(t('Use less memory')), esc(t('Draws without the graphics card. Turn this off if scrolling is not smooth. Changes the next time you open Plait.')), flip('lean', t('Use less memory'))))
    + group(esc(t('Help and credits')), line(esc(t('Help')), esc(t('Independent app. Not made or endorsed by Anthropic, OpenAI or Google.')), `<button class="b up" data-a="copyInfo">${esc(t('Copy details for support'))}</button>`)
    + `<details class="creds" data-d="thanks"><summary data-f="thanks"><b>${esc(t('Thanks to'))}</b>${ic('chev', 'chev')}</summary><ul class="cred">${CREDITS.map(([n, desc, u]) => `<li class="set"><div><b>${n}</b><p>${esc(t(desc))}</p></div>${u ? `<div class="ctl"><a class="b up" href="${u}">${esc(t('See {name}', { name: n }))}</a></div>` : ''}</li>`).join('')}</ul></details>`),
};
function settingsPage(m) {
  m.innerHTML = `<div class="sets"><div class="rail" role="navigation" aria-label="${esc(t('Settings'))}"><h1>${esc(t('Settings'))}</h1><svg aria-hidden="true"><path/><path class="on"/></svg>${SECTIONS.map(([id, label]) => `<button data-a="jump" data-v="${id}" ${id === spot ? 'aria-current="true"' : ''}>${esc(t(label))}</button>`).join('')}</div><div class="setb">${SECTIONS.map(([id, label]) => `<section id="set-${id}"><h2>${esc(t(label))}${rule}</h2><div>${PARTS[id]()}</div></section>`).join('')}</div></div>`;
  thread2(); plait.facts().catch(() => null).then(f => { const first = !facts; facts = f || {}; if (first) part('data'), part('about'); });
}
// Redraw one section, so a change never moves the page or steals the focus.
function part(id) {
  const box = document.querySelector(`#set-${id}>div`); if (!box) return;
  const f = document.activeElement, key = box.contains(f) && ['data-v', 'data-set', 'data-grip', 'data-f', 'href', 'data-a'].map(n => [n, f.getAttribute(n)]).find(x => x[1]);
  if (box.contains(f) && f.tagName === 'TEXTAREA') return;
  const open = [...box.querySelectorAll('details[open][data-d]')].map(d => d.dataset.d);
  box.innerHTML = PARTS[id]();
  for (const k of open) { const d = box.querySelector(`details[data-d="${CSS.escape(k)}"]`); if (d) d.open = true; }
  if (key) box.querySelector(`[${key[0]}="${CSS.escape(key[1])}"]${key[0] === 'data-a' ? ':not([data-v])' : ''}`)?.focus({ preventScroll: true });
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
  saveSettings(); applyLook(); nav(); if (key === 'lang') return draw(); if (key === 'enter') part('keys');
  part(({ theme: 'look', zoom: 'look', still: 'look', slim: 'look', tintc: 'look', depth: 'look', relay: 'together', history: 'together', threads: 'together', readers: 'together', jobs: 'together', review: 'together', skillself: 'skills', edits: 'ask', web: 'ask', screen: 'ask', startup: 'about', tray: 'about', update: 'about', programs: 'about', lean: 'about' })[key] || (/^notify/.test(key) ? 'alerts' : /^(enter|suggest)/.test(key) ? 'write' : /^sync/.test(key) ? 'sync' : 'ais'));
}
const setAct = {
  async set(v) { const i = v.indexOf('='); if (v.startsWith('edits=') && !await allowAll(v.slice(i + 1))) return; put(v.slice(0, i), v.slice(i + 1)); changed(v.slice(0, i)); },
  flip(v) { put(v, !read(v)); changed(v); },
  offai(v) { S.settings.off[v] = !S.settings.off[v]; changed('order'); if (!S.settings.off[v]) plait.refresh(v); },
  openai(v) { openAi = openAi === v ? '' : v; part('ais'); },
  jump(v) { mark(v); spy.hold = Date.now() + 700; $('set-' + v).scrollIntoView({ behavior: reduced.matches || S.settings.still ? 'auto' : 'smooth', block: 'start' }); },
  windowsAlerts() { plait.windowsAlerts(); }, installUpdate() { plait.installUpdate(); }, checkUpdate() { plait.checkUpdate().catch(oops); },
  async dropai(v) { if (await sure(t('Remove {ai}?', { ai: AI[v] }), t('Its key is deleted. Your old conversations with it are kept.'), t('Remove'), true)) plait.dropProvider(v); },
  provider, searchWith,
  plainLook() { Object.assign(S.settings, { tint: 240, tintc: '1', accent: 195, depth: '1', hues: {} }); changed('theme'); },
  mark(a, el) {
    const now = Object.keys(MARKS).find(k => MARKS[k] === I[a]), by = k => S.settings.order.find(x => x !== a && AI[x] && I[x] === MARKS[k]), i = BUILT.includes(a) ? a : SPARE[S.settings.custom.findIndex(c => c.id === a) % SPARE.length];
    pop(el, `<p class="lbl">${esc(t('Symbol for {ai}', { ai: AI[a] }))}</p><div class="grid marks ${a}">${Object.entries(MARKS).map(([k, d]) => { const o = by(k), label = BUILT.includes(k) ? t('{ai}’s own', { ai: AI[k] }) : t(k[0].toUpperCase() + k.slice(1)), aria = o ? t('{name}, used by {ai}', { name: label, ai: AI[o] }) : label, tipTitle = o ? t('{name} · used by {ai}', { name: label, ai: AI[o] }) : label; return `<button class="b ico" data-p="${k}" aria-pressed="${k === now}" aria-label="${esc(aria)}" title="${esc(tipTitle)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`; }).join('')}</div>`, k => { S.settings.marks = { ...S.settings.marks, [a]: k }; if (k === i) delete S.settings.marks[a]; shut(); applyLook(); saveSettings(); draw(); document.querySelector(`[data-a="mark"][data-v="${a}"]`)?.focus({ preventScroll: true }); });
  },
  compactFlip() {
    if (S.settings.compact === 'off') S.settings.compact = 'auto';
    else {
      if (typeof S.settings.compact === 'number') {
        S.settings.compactOf ||= {};
        for (const a of S.settings.order) if (S.settings.compactOf[a] === undefined) S.settings.compactOf[a] = S.settings.compact;
      }
      S.settings.compact = 'off';
    }
    saveSettings(); part('together');
  },
  async checkPrograms() { try { S.programs = await plait.checkPrograms(); part('about'); } catch (e) { oops(e); } },
  async root() { const f = await plait.pickFolder(); if (!f) return; S.settings.root = f; await saveSettings(); facts = await plait.facts(); part('data'); toast(t('New spaces will use this folder. Existing files stay where they are.')); },
  dataFolder() { plait.dataFolder(); },
  async backup() { try { if (await plait.backup()) toast(t('Backup saved.')); } catch (e) { oops(e); } },
  async restoreBackup() { if (await sure(t('Restore a backup?'), t('It replaces the conversations and settings in Plait now. Plait saves a copy of the current ones first, then restarts.'), t('Choose backup'))) try { await plait.restoreBackup(); } catch (e) { oops(e); } },
  async wipe() {
    const n = works.size, b = (S.bin || []).length;
    const title = n && b
      ? (n === 1 && b === 1 ? t('Delete 1 conversation and 1 deleted chat?') : n === 1 ? t('Delete 1 conversation and {b} deleted chats?', { b }) : b === 1 ? t('Delete all {n} conversations and 1 deleted chat?', { n }) : t('Delete all {n} conversations and {b} deleted chats?', { n, b }))
      : b ? (b === 1 ? t('Delete 1 deleted chat?') : t('Delete all {b} deleted chats?', { b }))
      : n ? (n === 1 ? t('Delete 1 conversation?') : t('Delete all {n} conversations?', { n }))
      : t('Delete all conversations?');
    if (await sure(title, t('This also permanently empties Deleted chats and cannot be undone. Files in your folders are kept.'), t('Delete all'), true)) if (await plait.wipe()) { works.clear(); S.bin = []; nav(); part('data'); toast(t('All conversations deleted.')); }
  },
  async copyInfo() { await navigator.clipboard.writeText(await plait.report()); toast(t('Copied. It has no chat text and no account details.')); },
};
/* ---------- adding another AI ---------- */
// name, address, and for the free ones what you need for them
const PRESET = [['OpenCode', '', 'Free models such as DeepSeek and MiMo. Needs the OpenCode program, no key.'], ['OpenRouter', 'https://openrouter.ai/api/v1', 'Free and paid models. Needs a free account and its key.'], ['Ollama', 'http://127.0.0.1:11434/v1', 'Runs on this computer, so nothing leaves it.'], ['LM Studio', 'http://127.0.0.1:1234/v1', 'Runs on this computer, so nothing leaves it.'], ['DeepSeek', 'https://api.deepseek.com/v1'], ['Mistral', 'https://api.mistral.ai/v1'], ['Groq', 'https://api.groq.com/openai/v1'], ['Grok', 'https://api.x.ai/v1'], ['Perplexity', 'https://api.perplexity.ai'], ['Together', 'https://api.together.xyz/v1'], ['Cerebras', 'https://api.cerebras.ai/v1'], ['OpenAI API', 'https://api.openai.com/v1'], ['Claude API', 'https://api.anthropic.com/v1'], ['Gemini API', 'https://generativelanguage.googleapis.com/v1beta/openai'], ['Something else', '']];
const isLocal = u => /^http:/.test(u);
function provider(id) {
  const d = $('prov'), p = S.settings.custom.find(c => c.id === id) || { name: '', url: '', hue: HUE[S.settings.custom.length % HUE.length] }; let hue = S.settings.hues[id] ?? p.hue;
  const dots = () => HUE.map((h, j) => `<button type="button" class="b ico" data-h="${h}" aria-label="${esc(t('Colour {n}', { n: j + 1 }))}" aria-pressed="${h === hue}"><span class="dot" style="--h:${h}"></span></button>`).join('');
  const form = () => { d.innerHTML = `<form method="dialog"><h2>${esc(id ? t('Edit {name}', { name: p.name }) : p.name ? t('Add {name}', { name: p.name }) : t('Add an AI'))}</h2>
    <label class="lbl" for="pn">${esc(t('Name'))}</label><input class="fld" id="pn" maxlength="30" value="${esc(p.name)}" required>
    <label class="lbl" for="pu">${esc(t('Address'))}</label><input class="fld" id="pu" value="${esc(p.url)}" placeholder="https://…/v1" spellcheck="false" required><p class="soft hintx">${esc(t('Any service that uses the OpenAI chat format works.'))}</p>
    <label class="lbl" for="pk">${esc(t('Key'))}</label><input class="fld" id="pk" type="password" autocomplete="off" placeholder="${esc(id ? t('Leave empty to keep the current key') : isLocal(p.url) ? t('Not needed for most local programs') : t('Paste the key from its website'))}"><p class="soft hintx">${esc(t('Encrypted by Windows on this computer. It is sent only to the address above.'))}</p>${p.name === 'OpenRouter' && !id ? `<p class="soft hintx">${t('Make a free account and a key at {link}. Without credit you get 50 requests a day, and one answer can use several. A free model is used unless you choose another. It may learn from what you send.', { link: '<a href="https://openrouter.ai/keys">openrouter.ai</a>' })}</p>` : ''}
    <label class="lbl" for="pm">${esc(t('Model'))}</label><input class="fld" id="pm" value="${esc(S.settings.models[id] || '')}" placeholder="${esc(t('Leave empty to choose from its list later'))}" spellcheck="false">
    <div class="lbl">${esc(t('Colour'))}</div><div class="grid" id="ph">${dots()}</div><p class="note" id="pe" role="alert"></p>
    <div class="acts"><button class="b go acc" value="yes">${esc(id ? t('Save') : t('Add'))}</button>${id ? '' : `<button type="button" class="b" data-back>${esc(t('Back'))}</button>`}<button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div></form>`; (p.name ? $('pk') : $('pn')).focus(); };
  const own = () => { d.innerHTML = `<form method="dialog"><h2>${esc(id ? t('Edit {name}', { name: p.name }) : t('Add OpenCode'))}</h2>${id ? '' : `<p class="soft">${esc(t('Plait runs the OpenCode program on this computer. If it is not here yet, Plait gets it for you after you press Add. No account is needed.'))}</p>
    <p class="soft">${esc(t('It starts with a free model that, by OpenCode’s policy, is not trained on what you send. Other free models may be, and each one says so. A model that costs money is used only if you choose it. Free models can change or end at any time, and OpenCode’s do not answer side questions such as /btw.'))}</p>`}
    <label class="lbl" for="pn">${esc(t('Name'))}</label><input class="fld" id="pn" maxlength="30" value="${esc(p.name)}" required>
    <div class="lbl">${esc(t('Colour'))}</div><div class="grid" id="ph">${dots()}</div><p class="note" id="pe" role="alert"></p>
    <div class="acts"><button class="b go acc" value="yes">${esc(id ? t('Save') : t('Add'))}</button>${id ? '' : `<button type="button" class="b" data-back>${esc(t('Back'))}</button>`}<button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div></form>`; d.querySelector('.go').focus(); };
  const list = () => { const i = x => PRESET.indexOf(x); d.innerHTML = `<h2 class="threadh">${esc(t('Add another AI'))}${rule}</h2><div class="lbl">${esc(t('Free'))}</div><div class="frees">${PRESET.filter(x => x[2]).map(x => `<button type="button" class="op" data-pre="${i(x)}"><span>${esc(x[0])}<small>${esc(t(x[2]))}</small></span>${ic('chev', 'chev')}</button>`).join('')}</div><div class="lbl">${esc(t('With your own key'))}</div><div class="pre">${PRESET.filter(x => !x[2]).map(x => `<button type="button" class="b up" data-pre="${i(x)}">${esc(x[0] === 'Something else' ? t(x[0]) : x[0])}</button>`).join('')}</div><p class="soft hintx">${esc(t('These charge your account with them, separate from any chat subscription.'))}</p><div class="acts"><button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div>`; };
  d.onclick = e => {
    const b = e.target.closest('button'); if (e.target === d || b?.hasAttribute('data-close')) return d.close(); if (!b) return;
    if (b.dataset.pre) { const x = PRESET[b.dataset.pre]; p.name = x[0] === 'Something else' ? '' : x[0]; p.url = x[1]; p.kind = x[0] === 'OpenCode' ? 'opencode' : undefined; p.kind ? own() : form(); } else if (b.hasAttribute('data-back')) list(); else if (b.dataset.h) { hue = +b.dataset.h; $('ph').innerHTML = dots(); }
  };
  d.onsubmit = async e => {
    e.preventDefault(); e.stopPropagation();
    try { const n = await plait.addProvider({ id: id || undefined, name: $('pn').value, hue, ...(p.kind ? { kind: p.kind } : { url: $('pu').value, key: $('pk').value, model: $('pm').value }) }); d.close(); openAi = n; part('ais'); if (p.kind && !id) { await plait.refresh(n); if (info(n).state === 'missing') join(n, 'install'); } } catch (x) { $('pe').textContent = tMsg(String(x.message).replace(/^Error invoking remote method '\w+': (Error: )?/, '')); }
  };
  id ? p.kind ? own() : form() : list(); d.tabIndex = -1; d.showModal(); if (!id) d.focus();
}
/* ---------- searching the web, for AIs at an address ---------- */
// name, what it costs, where its key is made. Amounts checked on 31 December 2026.
const SEEK = { tavily: ['Tavily', '1,000 free searches a month. No card needed.', 'https://app.tavily.com'], brave: ['Brave Search', '$5 of free searches a month, about 1,000. Needs a card.', 'https://api-dashboard.search.brave.com/app/keys'], exa: ['Exa', '$10 of free searches a month. It may ask for a card.', 'https://dashboard.exa.ai/api-keys'], serper: ['Serper', 'Results from Google. 2,500 free searches, no card needed.', 'https://serper.dev/api-key'], own: ['Another service', 'Your own address, such as SearXNG or SerpApi.'] };
const SEEKMARK = { '': ['feather', 45], tavily: ['comet', 265], brave: ['flame', 30], exa: ['spiral', 235], serper: ['eye', 150], own: ['planet', 310] }; // a strand and a colour for each, as the AIs have
const seekTag = (k, name) => `<span class="ai sk" style="--h:${SEEKMARK[k][1]}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARKS[SEEKMARK[k][0]]}"/></svg><span class="w">${esc(name)}</span></span>`;
const seekName = s => !s ? 'DuckDuckGo' : s.kind === 'own' ? s.url.replace(/^https?:\/\//, '').split(/[/?]/)[0] : SEEK[s.kind][0];
const searchLine = () => { const s = S.settings.search; return `<div class="set"><div><b>${esc(t('Web search'))}</b><p>${esc(t('For AIs you add with an address or key. AIs connected through their own program (CLI) already have their own search.'))}</p>${s && S.search ? `<p class="seekbad" role="status">${ic('warn')}<span>${esc(tMsg(S.search))}${s.kind === 'own' ? '' : ' ' + esc(t('DuckDuckGo is used until it works again.'))}</span></p>` : ''}</div><div class="ctl"><span class="seekn" title="${esc(seekName(s))}">${seekTag(s?.kind || '', seekName(s))}</span><button class="b up" data-a="searchWith" aria-label="${esc(t('Change web search'))}">${esc(t('Change'))}</button></div></div>`; };
function searchWith() {
  const d = $('prov'), now = S.settings.search; let kind;
  const row = (k, name, about) => `<button type="button" class="op" data-seek="${k}"${(now?.kind || '') === k ? ' aria-current="true"' : ''}><span>${seekTag(k, name)}<small>${esc(about)}</small></span>${(now?.kind || '') === k ? `<b class="inuse">${ic('ok')}${esc(t('In use'))}</b>` : k ? ic('chev', 'chev') : ''}</button>`;
  const list = () => { d.innerHTML = `<h2 class="threadh">${esc(t('Web search'))}${rule}</h2><p class="soft">${esc(t('DuckDuckGo works without a key, but sometimes turns automatic searches away. A key of your own is steadier.'))}</p><div class="frees seeks">${row('', 'DuckDuckGo', t('No key needed'))}</div><div class="lbl">${esc(t('With your own key'))}</div><div class="frees seeks">${Object.entries(SEEK).map(([k, x]) => row(k, k === 'own' ? t(x[0]) : x[0], t(x[1]))).join('')}</div><p class="soft hintx">${esc(t('Each service sets its own free amounts and can change them.'))}</p><p class="note" id="pe" role="alert"></p><div class="acts"><button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div>`; };
  const form = () => { const x = SEEK[kind], own = kind === 'own', kept = now?.kind === kind; d.innerHTML = `<form method="dialog"><h2 class="threadh sk" style="--h:${SEEKMARK[kind][1]}">${seekTag(kind, own ? t(x[0]) : x[0])}${rule}</h2>${own ? `<label class="lbl" for="pu">${esc(t('Address'))}</label><input class="fld" id="pu" value="${esc(kept ? now.url : '')}" placeholder="http://localhost:8080/search?format=json&q={query}" spellcheck="false" required><p class="soft hintx">${esc(t('Put {query} where the words to search for go. If the key belongs in the address, put {key} there. The service must answer in JSON.'))}</p>` : ''}
    <label class="lbl" for="pk">${esc(own ? t('Key, if it needs one') : t('Key'))}</label><input class="fld" id="pk" type="password" autocomplete="off" placeholder="${esc(kept ? t('Leave empty to keep the current key') : own ? '' : t('Paste the key from its website'))}"><p class="soft hintx">${esc(own ? t('Encrypted by Windows on this computer. It is sent only to the address above.') : t('Encrypted by Windows on this computer. It is sent only to {name}.', { name: x[0] }))}</p>${x[2] ? `<p class="soft hintx">${esc(t(x[1]))} <a href="${x[2]}">${esc(t('Get a key'))}</a></p>` : ''}
    <p class="soft hintx">${esc(own ? t('Plait does one test search first. If this service fails later, Plait does not search elsewhere.') : t('Plait does one test search first. If this service fails later, DuckDuckGo steps in.'))}</p><p class="note" id="pe" role="alert"></p>
    <div class="acts"><button class="b go acc" value="yes">${esc(t('Test and save'))}</button><button type="button" class="b" data-back>${esc(t('Back'))}</button><button type="button" class="b" data-close>${esc(t('Cancel'))}</button></div></form>`; (own ? $('pu') : $('pk')).focus(); };
  const wrong = x => { if ($('pe')) $('pe').textContent = tMsg(String(x.message).replace(/^Error invoking remote method '\w+': (Error: )?/, '')); };
  d.onclick = async e => {
    const b = e.target.closest('button'); if (e.target === d || b?.hasAttribute('data-close')) return d.close(); if (!b) return; if (b.hasAttribute('data-back')) return list();
    if (b.dataset.seek) { kind = b.dataset.seek; form(); } else if (b.dataset.seek === '') try { if (now) await plait.dropSearch(); d.close(); } catch (x) { wrong(x); }
  };
  d.onsubmit = async e => {
    e.preventDefault(); e.stopPropagation(); const go = d.querySelector('.go'), f = go.form; if (go.disabled) return; go.disabled = true; go.textContent = t('Testing…'); $('pe').textContent = '';
    try { const n = await plait.saveSearch({ kind, url: $('pu')?.value, key: $('pk').value }); if (d.open && f.isConnected) d.close(); toast(n ? t('Web search now uses {name}.', { name: seekName(S.settings.search) }) : t('Saved, but the test search found nothing. Check the address if that keeps happening.')); }
    catch (x) { if (f.isConnected) { wrong(x); go.disabled = false; go.textContent = t('Test and save'); } }
  };
  list(); d.tabIndex = -1; d.showModal(); d.focus();
}
document.addEventListener('input', e => { const k = e.target.dataset.range; if (k) { put(k, +e.target.value); applyLook(); } });
document.addEventListener('change', e => {
  if (e.target.dataset.range) return saveSettings();
  const s = e.target.dataset.set, txt = e.target.dataset.text;
  if (txt) { put(txt, e.target.value.trim()); S.settings[txt] ??= ''; saveSettings(); }
  if (!s) return;
  if (e.target.value === '+') { const box = document.createElement('input'); box.className = 'fld'; box.dataset.set = s; box.placeholder = t('Model name'); box.setAttribute('aria-label', t('Model name')); e.target.replaceWith(box); return box.focus(); }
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
    const box = $('tip'), r = el.getBoundingClientRect(), key = el.dataset.key; box.innerHTML = `<span>${esc(el.dataset.tip)}</span>${key ? key.split(' ').map(x => `<kbd>${x}</kbd>`).join('') : ''}`;
    const w = box.offsetWidth, h = box.offsetHeight, side = el.closest('#nav') && S.settings.slim, up = r.bottom + h + 14 > innerHeight;
    const x = side ? r.right + 10 : Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)), y = side ? r.top + r.height / 2 - h / 2 : up ? r.top - h - 8 : r.bottom + 8;
    box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.transformOrigin = side ? '0 50%' : `${r.left + r.width / 2 - x}px ${up ? '100%' : '0'}`; box.classList.add('on');
  }, Date.now() - tip.last < 400 ? 0 : 420);
}
function unhint() { clearTimeout(tip.t); if ($('tip').classList.contains('on')) tip.last = Date.now(); $('tip').classList.remove('on'); tip.el = null; }
document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') hint(e.target.closest('[title],[data-tip]')); });
document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) hint(e.target.closest('[title],[data-tip]')); });
for (const n of ['pointerdown', 'focusout', 'wheel', 'keydown', 'blur']) addEventListener(n, unhint, { capture: true, passive: true });
document.documentElement.addEventListener('pointerleave', unhint);
