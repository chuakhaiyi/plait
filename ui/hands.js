/* global S, R, $, I, ic, esc, sec, item, sw, sure, toast, oops, plait, draw, part, act, dialog, foot, logo, appOn, joined1, info, toolUpFor, toolUpdating */
/* exported handsPart, handsList, handsAct */
// Using the computer: what can be added so that every AI can work in a browser or in Windows programs, in one press.
Object.assign(I, { window: 'M6 5h12A2 2 0 0 1 20 7v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7A2 2 0 0 1 6 5M4 9.500h16M7 7.300h.01', cursor: 'M5.500 4.500 18.500 10 13 12.500 10.500 18ZM13.500 13.500 18.500 18.500' });
const HAND = {
  browser: { icon: 'window', t: 'A browser window of its own', about: 'Opens a separate window, clicks, types and fills in forms there. You sign in there only if you want to. Runs in the background while you use other apps.', need: 'Node.js', by: 'Microsoft', ask: 'Open a browser window, find three recent articles on ', tip: 'Find three recent articles on sleep and memory' },
  mine: { icon: 'globe', t: 'Your own browser', about: 'Works in your Chromium browser (Chrome, Edge, Brave, Vivaldi, Opera, Helium, etc.), where you are already signed in, without stealing focus.', need: 'Node.js', by: 'Microsoft', ask: 'In my own browser, ', tip: 'Fill in this form from my notes', ext: 'https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm' },
  windows: { icon: 'cursor', t: 'Windows programs', about: 'Reads and operates programs on your PC (such as Excel or Notepad), in the background when supported so you can switch to other apps.', need: 'uv', by: 'CursorTouch, an open source project', ask: 'Use the programs on my screen to ', tip: 'Make a chart from this table in Excel' },
};
const settingUp = {};
function handRow(k) {
  const h = HAND[k], m = S.settings.mcp.find(x => x.hands === k), x = m && S.servers[m.id] || {}, u = m && toolUpFor(m.id), up = m && !!toolUpdating[m.id], busy = settingUp[k] || up || (m?.on && x.state === 'checking'), bad = m?.on && x.state === 'error', ok = m?.on && !busy && !bad;
  const say = up ? `Updating to v${esc(u?.latest || '')}. This can take a minute.` : busy ? 'Setting up. The first time can take a few minutes, because it is downloaded now.' : m && !m.on ? `Off${u?.hasUpdate ? ` · <span class="upnote">Update v${esc(u.current)} → v${esc(u.latest)}</span>` : ''}` : bad ? `<span class="warn">${esc(x.error)}</span>` : ok ? `${u?.hasUpdate ? `<span class="upnote">Update available: v${esc(u.current)} → v${esc(u.latest)}</span> · ` : ''}Ready. Every AI can use it. Try: “${esc(h.tip)}”${h.ext ? '. Your browser needs the Playwright Extension for this.' : ''}` : esc(h.about);
  const right = busy ? '' : m ? `<div class="hact">${u?.hasUpdate ? `<button class="b go acc" data-a="updateTool" data-v="${m.id}">Update</button>` : ''}${bad ? `<button class="b up" data-a="handsOn" data-v="${k}">Try again</button>` : ''}${ok && h.ext ? `<button class="b" data-a="handsExt" data-v="${k}">Get the extension</button>` : ''}${ok ? `<button class="b up" data-a="handsTry" data-v="${k}">Try it</button>` : ''}<button class="b" data-a="handsOff" data-v="${k}" aria-label="Remove ${esc(h.t)}">Remove</button>${sw('mcpFlip', m.id, m.on, h.t)}</div>` : `<button class="b up" data-a="handsOn" data-v="${k}" aria-label="Set up: ${esc(h.t)}">Set up</button>`;
  return `<li class="${busy ? 'busy' : ok ? 'on' : ''}"><i class="hdi">${ic(h.icon)}</i><span><b>${h.t}</b><small${busy ? ' role="status"' : ''}>${say}</small></span>${right}</li>`;
}
const handsList = (keys = Object.keys(HAND)) => `<ul class="skl hands">${keys.map(handRow).join('')}</ul>`;
const handsNote = () => S.settings.edits === 'full' ? '<p class="warn hdn">No guardrails is on, so an AI clicks and types without asking you. Choose Ask me in Settings, Permissions, to be asked first.</p>' : '';
function handsPart(q, hit) {
  const L = Object.keys(HAND).filter(k => hit(HAND[k].t, HAND[k].about, 'using control the computer desktop mouse keyboard click browser')); if (!L.length) return ''; const n = S.settings.mcp.filter(m => m.hands && m.on).length;
  return `<div id="hands">${sec('Using the computer', n ? `${n} set up` : '')}${q ? '' : '<p class="soft appsay">Let your AIs click and type for you. Set up only what you need. They ask before they start, and Stop ends it.</p>'}${handsNote()}${handsList(L)}</div>`;
}
const handsDraw = () => { if (R.v === 'settings') part('ask'); else if (R.v === 'tools') draw(); };
async function handsOn(k, install) {
  const h = HAND[k]; if (settingUp[k]) return; let again = false; settingUp[k] = true; handsDraw();
  try {
    const r = await plait.setHands(k, install === true);
    if (r.need) again = await sure(`Install ${h.need}?`, `This works through ${h.need}, a free program that is not on this computer yet. Plait can install it with Windows’ own installer. Windows may ask you to allow it.`, 'Install and set up'); else toast(`${h.t}: ready for every AI.`);
  } catch (e) { oops(e); } finally { delete settingUp[k]; handsDraw(); }
  return again ? handsOn(k, true) : S.settings.mcp.some(m => m.hands === k);
}
const handsAct = {
  async handsOn(k) {
    const h = HAND[k], had = S.settings.mcp.some(m => m.hands === k);
    if (!had && !await sure(`Set up: ${h.t}`, { browser: 'Plait downloads a tool by Microsoft and starts it when an AI needs it. A web page can hold text that tries to trick an AI, so read what it wants to do before you allow it, and do not leave it alone with payments or messages.', mine: 'Plait downloads a tool by Microsoft. You also add its extension to your Chromium browser (Chrome, Edge, Brave, Vivaldi, Opera, Helium, etc.), and its page opens when the tool is ready. The AI can then act as you on every site you are signed in to, so watch it, and close anything private first.', windows: 'Plait downloads Windows-MCP, a tool by CursorTouch, not by Plait. The AI prefers background UI Automation so you can keep using other apps, and only uses your mouse and keyboard when needed. Close anything private first, and use Stop on the floating bar at any time.' }[k], 'Set up')) return;
    if (await handsOn(k) && !had && h.ext) plait.openLink(h.ext);
  },
  handsExt(k) { plait.openLink(HAND[k].ext); },
  handsTry(k) { act.home(); const b = $('ask'); b.value = HAND[k].ask; b.focus(); b.setSelectionRange(b.value.length, b.value.length); b.dispatchEvent(new Event('input', { bubbles: true })); },
  async handsOff(k) { const m = S.settings.mcp.find(x => x.hands === k); if (m && await sure(`Remove “${HAND[k].t}”?`, `Your AIs can no longer use it. ${HAND[k].need} stays on this computer.`, 'Remove', true)) plait.dropServer(m.id).catch(oops); },
  /* an app for all AIs */
  appAdd() {
    const free = S.services.filter(s => !joined1(s.id) && !s.closed && !s.via), list = q => { const L = free.filter(s => `${s.name} ${s.about}`.toLowerCase().includes(q)); return L.length ? `<ul class="skl apps">${L.map(s => `<li>${logo(s.id)}<span><b>${esc(s.name)}</b><small>${esc(s.about)}</small></span><button type="button" class="b up" data-pick="${s.id}" aria-label="Connect ${esc(s.name)}">Connect</button></li>`).join('')}</ul>` : '<p class="soft">Not in the list. Add it below by its address.</p>'; };
    dialog(`<h2>Add an app for all AIs</h2><input class="fld" id="aq" placeholder="Search ${free.length} apps" aria-label="Search apps" autocomplete="off" spellcheck="false" autofocus><div class="found" id="af">${list('')}</div>
      <div class="lbl own">Another app</div><div class="two"><input class="fld" id="an" maxlength="30" placeholder="Name" aria-label="Name of the app" autocomplete="off" spellcheck="false"><input class="fld" id="au" placeholder="https://mcp.example.com/mcp" aria-label="Address for AIs" autocomplete="off" spellcheck="false"></div><p class="soft hintx">Many apps have an address for AIs. Look for “MCP” in the app’s help pages. You then sign in in your browser.</p>${foot('Add and sign in')}`,
    async () => { const name = $('an').value.trim(), url = $('au').value.trim(); if (!url) throw new Error('Choose an app above, or paste an address.'); if (!name) throw new Error('Give it a name.'); const s = await plait.addApp({ name, url }); S.services = [...S.services.filter(x => x.id !== s.id), s]; setTimeout(async () => { if (await appOn(s.id)) return; await plait.dropApp(s.id).catch(() => {}); S.services = S.services.filter(x => x.id !== s.id); if (R.v === 'tools') draw(); }, 0); },
    (b, d) => { if (b.dataset.pick) { d.close(); appOn(b.dataset.pick); } });
    $('aq').oninput = e => { $('af').innerHTML = list(e.target.value.trim().toLowerCase()); }; $('aq').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  },
};
