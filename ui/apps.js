/* global S, R, $, esc, sec, group, logo, AI, BUILT, nm, ic, info, order, sure, toast, oops, plait, draw, redraw, serverRow, sw, clip, works, work, connectText, memory, kindOf, t, tMsg, locale */
/* exported appsPart, connectCard, joinBtn, joinNews, firstAIs, inFront, appAct */
// Apps a person can sign in to, the card that asks for one in a chat, and signing in to the AIs themselves.
const GROUPS = { study: ['Study and research', 'papers lectures school'], notes: ['Notes and files', 'documents storage cloud'], design: ['Design and websites', 'slides pictures presentation'], plan: ['Tasks and calendar', 'todo projects meetings'], code: ['Code', 'developer programming git deploy'], more: ['Everything else', ''], own: ['Added by you', ''] };
const FIRST = ['notion', 'canva', 'consensus', 'dropbox', 'todoist', 'gamma', 'github', 'zapier'];
let allApps = false;
const joined1 = id => S.settings.mcp.find(m => m.app === id), coder = () => S.settings.spaces.some(s => s.icon === 'code' || s.check);
// Some AIs bring apps from their own account. Those are only theirs, but it helps to know.
const theirs = s => BUILT.filter(a => info(a).mcp.some(m => m.name.toLowerCase().replace(/^.*[ :.]/, '') === s.name.toLowerCase() || m.name.toLowerCase().endsWith(s.name.toLowerCase())));
const joinNames = L => new Intl.ListFormat(locale(), { style: 'long', type: 'conjunction' }).format(L);
const doingApp = (id, card) => { const x = S.signing[id]; if (!x) return '';
  if (x.stage === 'code') return x.code ? t('Type this on GitHub’s page: {code}', { code: `<b class="ghc">${esc(x.code)}</b>` }) : esc(t('Asking GitHub for a code.'));
  return x.stage === 'install' ? esc(t('Installing GitHub’s program. Windows may ask you to allow it.')) : x.stage === 'look' ? esc(t('Looking for your GitHub sign-in.')) : esc(card ? t('Finish signing in in your browser. The answer goes on by itself.') : t('Finish signing in in your browser.')); };
const codeBtn = id => S.signing[id]?.code ? `<button class="b go acc" data-a="ghCode">${esc(t('Copy and open GitHub'))}</button>` : '';
function appRow(s) {
  const m = joined1(s.id), busy = S.signing[s.id], x = m && S.servers[m.id] || {}, n = x.tools?.length || 0, own = theirs(s), li = (about, right) => `<li class="${m ? 'on' : ''}">${logo(s.id)}<span><b>${esc(s.name)}</b><small>${about}</small></span>${right}</li>`;
  if (busy) return li(doingApp(s.id), `${codeBtn(s.id)}<button class="b" data-a="appStop" data-v="${s.id}">${esc(t('Stop'))}</button>`);
  if (m) return li(!m.on ? esc(t('Off')) : x.state === 'error' ? `<span class="warn">${esc(tMsg(x.error))}</span>` : x.state === 'checking' ? esc(t('Checking')) : esc(n === 1 ? t('Connected, 1 thing it can do') : t('Connected, {n} things it can do', { n })), `${m.on && x.state === 'error' ? `<button class="b up" data-a="appOn" data-v="${s.id}">${esc(t('Sign in again'))}</button>` : ''}<button class="b" data-a="appOff" data-v="${s.id}" aria-label="${esc(t('Disconnect {name}', { name: s.name }))}">${esc(t('Disconnect'))}</button>${sw('mcpFlip', m.id, m.on, s.name)}`);
  if (s.via) return li(esc(t('{about}, through Zapier', { about: tMsg(s.about) })), joined1(s.via) ? `<em>${esc(t('Add it in Zapier'))}</em>` : `<button class="b" data-a="appVia" data-v="${s.id}" aria-label="${esc(t('Connect {name} through Zapier', { name: s.name }))}">${esc(t('Connect'))}</button>`);
  if (s.closed) return li(own.length ? esc(t('Connected in {ais} only', { ais: joinNames(own.map(a => AI[a])) })) : esc(tMsg(s.closed)), '');
  const about = tMsg(s.about);
  return li(own.length ? esc(own.length > 1 ? t('{about}. {ais} already have it', { about, ais: joinNames(own.map(a => AI[a])) }) : t('{about}. {ai} already has it', { about, ai: AI[own[0]] })) : esc(about), `<button class="b" data-a="appOn" data-v="${s.id}" aria-label="${esc(t('Connect {name}', { name: s.name }))}">${esc(t('Connect'))}</button>`);
}
function appsPart(q, hit) {
  const L = S.services, on = L.filter(s => joined1(s.id)), rows = L => `<ul class="skl apps">${L.map(appRow).join('')}</ul>`;
  if (q) { const F = L.filter(s => hit(s.name, s.about, tMsg(s.about), ...GROUPS[s.group], t(GROUPS[s.group][0]), t('Apps'), 'app connect')); return F.length ? sec(esc(t('Apps')), F.length) + rows(F) : ''; }
  const off = L.filter(s => !on.includes(s)), first = (coder() ? ['github', ...FIRST.filter(x => x !== 'github')] : FIRST).map(id => off.find(s => s.id === id)).filter(Boolean), busy = off.filter(s => S.signing[s.id] && !first.includes(s));
  const keys = Object.keys(GROUPS).sort((a, b) => coder() ? (b === 'code') - (a === 'code') : 0);
  return `${sec(esc(t('Apps')), on.length ? esc(t('{n} connected', { n: on.length })) : '')}${on.length ? `<ul class="skl apps mine">${on.map(appRow).join('')}</ul>` : `<p class="soft appsay">${esc(t('Sign in once, and all your AIs can work with it. They ask before each use, unless you turned the guardrails off.'))}</p>`}
    ${allApps ? keys.map(g => { const G = off.filter(s => s.group === g); return G.length ? group(esc(t(GROUPS[g][0])), rows(G)) : ''; }).join('') : `${on.length ? `<p class="lbl2">${esc(t('You can also connect'))}</p>` : ''}${rows([...busy, ...first])}`}
    <div class="acts"><button class="b up" data-a="appAdd">${ic('plus')}${esc(t('Add an app'))}</button><button class="b up" data-a="appAll" aria-expanded="${allApps}">${esc(allApps ? t('Show fewer') : t('Show all {n} apps', { n: L.length }))}</button></div>`;
}
// In the chat: only when the work needs the app. The AI waits and goes on afterwards.
function connectCard(a) {
  const s = S.services.find(x => x.id === a.app), busy = a.wait;
  return `<section class="hand ${a.ai} needs" aria-label="${esc(t('Connect an app'))}">${logo(s.id)}<div><h2>${esc(a.again ? t('Sign in to {name} again', { name: s.name }) : t('This needs your {name}', { name: s.name }))}</h2><p class="soft" role="status">${busy ? doingApp(s.id, true) || esc(t('Checking what {name} offers.', { name: s.name })) : a.need ? esc(t('GitHub signs you in through its own small program, which is not on this computer yet. Plait can install it. Windows may ask you to allow it.')) : a.why ? `${esc(AI[a.ai])}: ${esc(tMsg(a.why))}` : esc(t('{ai} wants to work with it.', { ai: AI[a.ai] }))}</p>${a.error ? `<p class="warn">${esc(tMsg(a.error))}</p>` : ''}
    <div class="acts">${busy ? `${codeBtn(s.id)}<button class="b" data-a="no" data-v="${a.id}">${esc(t('Stop'))}</button>` : `<button class="b go" data-a="yes" data-v="${a.id}">${esc(a.need ? t('Install and connect') : a.error ? t('Try again') : t('Connect'))}</button><button class="b" data-a="no" data-v="${a.id}">${esc(t('Not now'))}</button>`}</div></div></section>`;
}

/* ---------- signing in to the AIs ---------- */
const joining = {}; // what each one is doing: { how, stage, url, code }
const putIn = a => BUILT.includes(a) || kindOf(a) === 'opencode', PROG = { claude: 'Claude Code', chatgpt: 'Codex', gemini: 'Antigravity CLI', opencode: 'OpenCode' }, prog = a => PROG[kindOf(a) || a] || 'OpenCode';
// What is going on, and what can be done about it. They stand apart where there is room for a line of text.
function joinSay(a) {
  const x = joining[a]; if (!x) return '';
  if (x.how === 'install') return x.stage === 'runtime' ? esc(t('Adding a part of Windows it needs. Windows may ask you to allow it.')) : esc(t('Getting {program} from its makers. This can take a few minutes.', { program: prog(a) }));
  return x.code ? t('Type this code on OpenAI’s page: {code}', { code: `<b class="ghc">${esc(x.code)}</b>` }) : esc(t('Finish signing in in your browser. This page notices when you are done.'));
}
function joinActs(a) {
  const s = info(a).state, x = joining[a]; if (!putIn(a)) return '';
  if (x) return `${x.code ? `<button class="b go ${a}" data-a="joinCode" data-v="${a}">${esc(t('Copy and open the page'))}</button>` : x.url ? `${a === 'chatgpt' ? `<button class="b" data-a="joinByCode" data-v="${a}" title="${esc(t('For when the browser says it cannot reach this computer'))}">${esc(t('Use a code'))}</button>` : ''}<button class="b up" data-a="joinPage" data-v="${a}" title="${esc(t('If the page did not open, or you closed it'))}">${esc(t('Open the page again'))}</button>` : ''}<button class="b" data-a="joinStop" data-v="${a}">${esc(t('Stop'))}</button>`;
  return s === 'missing' ? `<button class="b go ${a}" data-a="joinGet" data-v="${a}">${esc(t('Install'))}</button>` : s === 'signin' && BUILT.includes(a) ? `<button class="b go ${a}" data-a="signin" data-v="${a}">${esc(t('Sign in'))}</button>` : s === 'error' && /Press Repair/.test(info(a).error) ? `<button class="b go ${a}" data-a="joinFix" data-v="${a}" title="${esc(t('Gets {program} from its makers again. Your sign-in and chats stay.', { program: prog(a) }))}">${esc(t('Repair'))}</button>` : '';
}
const joinBtn = a => `${joining[a] ? `<span class="soft joinw">${joinSay(a)}</span>` : ''}${joinActs(a)}`;
// Until an AI is ready there is nothing else to do, so this comes first.
function firstAIs(some) {
  const L = BUILT.filter(a => !S.settings.off[a]), st = a => info(a).state, any = order().some(a => ['ready', 'checking'].includes(st(a))); if (any && (some || !L.some(a => ['missing', 'signin'].includes(st(a))))) return '';
  return `<div class="sec">${esc(t('Which AIs do you use?'))}</div><p class="soft">${esc(t('Sign in to one or more with the account you already have. You can add others later in Settings.'))}</p><ul class="skl firsts">${L.map(a => `<li class="${a}"><span>${nm(a)}<small>${st(a) === 'ready' ? esc(t('Connected')) : joining[a] ? joinSay(a) : st(a) === 'checking' ? esc(t('Checking')) : connectText(a)}</small></span>${st(a) === 'ready' ? ic('ok', 'ok') : `<span class="joina">${joinActs(a)}</span>`}</li>`).join('')}</ul>`;
}
const joinDraw = () => { if (R.v === 'settings') window.part?.('ais'); if (R.v === 'settings' || R.v === 'home' || R.v === 'tools') draw(); };
const joinNews = ({ ai, ...x }) => { const a = joining[ai] ? ai : Object.keys(joining).find(k => kindOf(k) === ai); if (a) { Object.assign(joining[a], x); joinDraw(); } };
async function join(a, how, extra) {
  if (joining[a]) return; const me = joining[a] = { how }; joinDraw(); let next = '';
  try {
    const s = await (how === 'install' ? plait.install(a, extra) : plait.login(a, extra));
    if (s === 'ready') toast(t('{ai} is connected.', { ai: AI[a] })); else if (how === 'install' && s === 'signin') next = 'login'; else if (how === 'login') toast(t('{ai} is not signed in yet. Try again.', { ai: AI[a] }));
  } catch (e) { if (!/Stopped\.$/.test(e.message)) oops(e); } finally { if (joining[a] === me) delete joining[a]; joinDraw(); }
  if (next) return join(a, next);
}
// Which space is in front, so that its memory can follow its files.
let wasFront = null; function inFront() { const sp = ['space', 'vault'].includes(R.v) ? R.id : R.v === 'work' ? work()?.sp || '' : ''; if (sp !== wasFront) plait.front(wasFront = sp); memory.look(); }

async function appOn(id, install) {
  try {
    const r = await plait.connectApp(id, install); if (r.ok) { toast(t('{name} is connected.', { name: S.services.find(s => s.id === id).name })); return true; }
    if (r.need && await sure(t('Install GitHub’s program?'), t('GitHub signs you in through its own small program, called GitHub CLI. Plait can install it with Windows’ own installer. Windows may ask you to allow it.'), t('Install and connect'))) return appOn(id, true);
  } catch (e) { oops(e); }
}
const appAct = {
  appOn: id => appOn(id), appStop: id => plait.cancelApp(id), appAll() { allApps = !allApps; draw(); },
  async appVia(id) { const s = S.services.find(x => x.id === id); if (await sure(t('Connect {name} through Zapier?', { name: s.name }), t('{name} does not let a new app like Plait sign in by itself. Zapier can reach it. You sign in to Zapier, a separate company with its own account and limits, and add {name} there.', { name: s.name }), t('Connect Zapier'))) appOn('zapier'); },
  async appOff(id) { const s = S.services.find(x => x.id === id); if (await sure(t('Disconnect {name}?', { name: s.name }), id === 'github' ? t('Your AIs in Plait stop using GitHub this way. GitHub’s own program on this computer stays signed in.') : t('Plait deletes the sign-in. You can connect it again at any time.'), t('Disconnect'), true)) plait.dropApp(id).catch(oops); },
  ghCode() { const c = Object.values(S.signing).find(x => x.code)?.code; if (!c) return; navigator.clipboard.writeText(c).catch(() => {}); plait.openLink('https://github.com/login/device'); toast(t('Code copied. Paste it on GitHub’s page.')); },
  signin: a => join(a, 'login'), joinGet: a => join(a, 'install'), joinFix: a => join(a, 'install', true), joinStop: a => plait.stopLogin(a),
  joinPage: a => { if (joining[a]?.url) plait.openLink(joining[a].url); }, async joinByCode(a) { await plait.stopLogin(a); delete joining[a]; join(a, 'login', 'code'); },
  joinCode(a) { const x = joining[a]; if (!x?.code) return; navigator.clipboard.writeText(x.code).catch(() => {}); plait.openLink(x.url); toast(t('Code copied. Paste it on OpenAI’s page.')); },
};
