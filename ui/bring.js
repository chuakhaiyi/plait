/* global R, $, esc, ic, nm, AI, BUILT, toast, oops, act, works, plait, S, bring, t, tMsg, locale */
/* exported webChats */
// Chats from claude.ai, chatgpt.com and gemini.google.com. Those websites offer no sync, so this guides you to their export file and brings it in.
const webChats = (() => {
  const DAYS = 14 * 864e5, GUIDE = {
    claude: { site: 'claude.ai', url: 'https://claude.ai/settings/data-privacy-controls', go: 'Open Claude’s privacy settings', time: 'The email comes after a short wait. Its link works for 24 hours.', note: 'Claude’s phone app cannot do this.',
      steps: ['On the page that opens, press <b>Export data</b>. It is in <b>Settings</b>, under <b>Privacy</b>.', 'Claude sends you an email with a link. Open the link in the browser where you are signed in to Claude.', 'Download the file and leave it in Downloads. You do not need to unpack it.'] },
    chatgpt: { site: 'chatgpt.com', url: 'https://chatgpt.com/#settings/DataControls', go: 'Open ChatGPT’s data controls', time: 'It can take up to 7 days. The link then works for 24 hours.', note: 'Not possible with ChatGPT Business or Enterprise.',
      steps: ['The page opens at <b>Data controls</b>. If you see the start page instead, choose <b>Profile</b>, <b>Settings</b>, <b>Data controls</b>.', 'Press <b>Export data</b>, then <b>Confirm export</b>.', 'You get a link when the file is ready. Download the file and leave it in Downloads. You do not need to unpack it.'] },
    gemini: { site: 'gemini.google.com', url: 'https://takeout.google.com/settings/takeout/custom/my_activity', go: 'Open Google Takeout', time: 'The file is mostly ready the same day.', note: 'HTML and JSON both work. The product called Gemini holds Gems, not chats. Chats made with activity switched off are missing.',
      steps: ['On the page that opens, press <b>All activity data included</b>, then <b>Deselect all</b>.', 'Tick <b>Gemini Apps</b> and press <b>OK</b>.', 'Press <b>Next step</b>, then <b>Create export</b>.', 'Download the file when Google says it is ready, and leave it in Downloads. You do not need to unpack it.'] },
  };
  // open: the guide on show. until: how long Plait looks in Downloads. asked: exports still to come. done: files brought in or put aside.
  const keep = { open: '', until: 0, asked: [], done: [] }; try { const k = JSON.parse(localStorage.bring || '{}') || {}; if (k.open === 'pick' || Object.hasOwn(GUIDE, k.open)) keep.open = k.open; keep.until = Number(k.until) || 0; for (const x of ['asked', 'done']) if (Array.isArray(k[x])) keep[x] = k[x].map(String); } catch { /* only a preference */ }
  const save = () => { try { localStorage.bring = JSON.stringify(keep); } catch { /* only a preference */ } };
  let news = [], busy = false, said = null, wrong = '', timer = 0;
  const keyOf = x => `${x.name}|${x.size}`, looking = () => keep.until > Date.now(), size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`;

  const newsCard = x => `<div class="brcard brnew ${x.ai}">${ic(x.ai)}<div><h2>${esc(t('Your {ai} export is here. Bring in its chats?', { ai: AI[x.ai] }))}</h2><p class="soft">${esc(x.name)}, ${size(x.size)}</p></div><button class="b go" data-a="brTake" data-v="${esc(keyOf(x))}"${busy ? ' disabled' : ''}>${esc(t('Bring them in'))}</button><button class="b ico" data-a="brSkip" data-v="${esc(keyOf(x))}" aria-label="${esc(t('Not now'))}" title="${esc(t('Not now'))}">${ic('shut')}</button></div>`;
  const sum = r => {
    const n = r.added + r.updated;
    if (!n) return t('These chats were already here. Nothing changed.');
    if (r.updated) return n === 1 ? t('1 chat came in: {added} new, {updated} updated.', { added: r.added, updated: r.updated }) : t('{n} chats came in: {added} new, {updated} updated.', { n, added: r.added, updated: r.updated });
    return n === 1 ? t('1 chat came in.') : t('{n} chats came in.', { n });
  };
  const result = r => `<div class="brsaid" role="status"><p>${ic('ok')}<b>${esc(sum(r))}</b></p><p class="brper">${BUILT.filter(a => r.ais?.[a]).map(a => `<span>${nm(a)} ${r.ais[a]}</span>`).join('')}</p>${r.skipped ? `<p class="soft">${esc(r.skipped === 1 ? t('1 entry held no chat and was left out.') : t('{n} entries held no chat and were left out.', { n: r.skipped }))}</p>` : ''}<button class="b ico" data-a="brOk" aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">${ic('shut')}</button></div>`;
  const looks = () => looking() ? `<p class="brlook soft">${ic('tray')}<span>${esc(t('Plait looks in Downloads for your export until {date}, and offers it here.', { date: new Date(keep.until).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) }))}</span><button class="b" data-a="brStop">${esc(t('Stop looking'))}</button></p>` : '';
  const honest = () => `<p class="soft brfoot">${esc(t('These websites offer no live sync. Chats made in Claude Code, Cowork, Codex or Antigravity do sync by themselves.'))}</p>`;
  const choose = n => `<div class="brcard">${n ? `<button class="b brback back" data-a="brBack">${ic('back')}${esc(t('Back'))}</button>` : ''}<h2>${esc(t('Bring in your chats from the web'))}</h2><p class="soft">${esc(t('Each website can give you a file with all your chats. Plait shows you where, and reads the file on this computer.'))}</p>
    <ul class="brw">${BUILT.map(a => `<li class="${a}"><button data-a="brGuide" data-v="${a}">${nm(a)}<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6C40 0 70 12 110 6S170 2 200 6"/></svg><small>${GUIDE[a].site}</small>${ic('chev', 'chev')}</button></li>`).join('')}</ul>
    <div class="acts"><button class="b" data-a="brFile"${busy ? ' disabled' : ''}>${ic('file')}${esc(t('I already have the file'))}</button></div>${looks()}${honest()}</div>`;
  const guide = a => { const g = GUIDE[a]; return `<div class="brcard ${a}"><button class="b brback back" data-a="brBack">${ic('back')}${esc(t('Back'))}</button><h2>${nm(a)}<span class="sr">, </span><span>${esc(t('How to get your chats'))}</span></h2>
    <ol class="brsteps">${g.steps.map(s => `<li>${t(s)}</li>`).join('')}</ol><p>${esc(t(g.time))} <span class="soft">${esc(t(g.note))}</span></p>
    <div class="acts"><button class="b go" data-a="brOpen" data-v="${a}">${esc(t(g.go))}</button></div>${looks() || `<p class="brlook soft">${esc(t('When you press this, Plait also starts to look in your Downloads folder for the export, for 14 days. It offers the chats here and brings in nothing by itself.'))}</p>`}
    <div class="brdrop">${ic('into')}<span>${esc(t('Have the file already? Drop it here.'))}</span><button class="b up" data-a="brFile"${busy ? ' disabled' : ''}>${esc(t('Choose file'))}</button></div>${honest()}</div>`; };
  function page() {
    const n = [...works.values()].filter(w => String(w.id).startsWith('web:')).length;
    return `<section id="brg" class="brg" aria-label="${esc(t('Chats from the web'))}">${news.map(newsCard).join('')}${busy ? `<p class="brbusy" role="status">${esc(t('Reading your chats. A large file takes a few seconds.'))}</p>` : ''}${wrong ? `<p class="warn brwrong" role="alert">${esc(tMsg(wrong))}</p>` : ''}${said ? result(said) : ''}${
      Object.hasOwn(GUIDE, keep.open) ? guide(keep.open) : keep.open === 'pick' || (!n && !BUILT.some(a => S.chats[a]?.length)) ? choose(n) : !n ? `<p class="brq"><span class="soft">${esc(t('Chats from claude.ai, chatgpt.com and gemini.google.com can come in too.'))}</span><button class="b" data-a="brMore">${esc(t('Bring them in'))}</button></p>${looks()}` : `<p class="brq"><span class="soft">${esc(n === 1 ? t('1 chat from the web is in Plait.') : t('{n} chats from the web are in Plait.', { n }))}</span><button class="b" data-a="brMore">${esc(t('Bring in more'))}</button></p>${looks()}`}</section>`;
  }
  // Only this part of the page is drawn again, so the list below stays where it is.
  function show(focus) { const el = R.v === 'chats' && $('brg'); if (!el) return; el.outerHTML = page(); if (focus) $('brg').querySelector(focus)?.focus({ preventScroll: true }); }
  function watch(on) {
    clearTimeout(timer); if (on) { if (!looking()) keep.until = Date.now() + DAYS; timer = setTimeout(() => { watch(false); show(); }, keep.until - Date.now()); } else { keep.until = 0; keep.asked = []; }
    save(); return plait.bringWatch(on).catch(oops);
  }
  const aside = key => { news = news.filter(x => keyOf(x) !== key); keep.done = [...keep.done.filter(k => k !== key), key].slice(-60); save(); };
  // Without paths Plait asks for the files. key: the export this came from, if Plait found it.
  async function take(paths, key) {
    if (busy) return; busy = true; said = null; wrong = ''; show();
    try {
      const r = await plait.importChats(paths);
      if (r) {
        said = r; if (key) aside(key); keep.open = ''; keep.asked = keep.asked.filter(a => !r.ais?.[a]); if (looking() && !keep.asked.length) watch(false); save();
        if (R.v === 'chats') toast(sum(r)); else toast(sum(r), () => act.chats(), t('See them'));
      }
    } catch (e) { wrong = String(e.message || e).replace(/^Error invoking remote method '\w+': (Error: )?/, ''); if (R.v !== 'chats') oops(e); } finally { busy = false; show(said ? '[data-a=brOk]' : '[data-a=brFile]'); }
  }
  const acts = {
    brGuide(v) { if (!Object.hasOwn(GUIDE, v)) return; keep.open = v; said = null; wrong = ''; save(); show('[data-a=brOpen]'); },
    brBack() { const v = keep.open; keep.open = Object.hasOwn(GUIDE, v) ? 'pick' : ''; wrong = ''; save(); show(keep.open ? `[data-a=brGuide][data-v=${v}]` : '[data-a=brMore],[data-a=brGuide]'); },
    brMore() { keep.open = 'pick'; said = null; save(); show('[data-a=brGuide]'); },
    brOpen(v) { if (!Object.hasOwn(GUIDE, v)) return; if (!keep.asked.includes(v)) keep.asked.push(v); keep.until = 0; watch(true); plait.openLink(GUIDE[v].url).catch(oops); show('[data-a=brOpen]'); },
    brStop() { watch(false); show('[data-a=brOpen],[data-a=brGuide],[data-a=brMore]'); },
    brFile() { take(); },
    brTake(v) { const x = news.find(n => keyOf(n) === v); if (x) take([x.file], v); },
    brSkip(v) { aside(v); show('[data-a=brOpen],[data-a=brGuide],[data-a=brMore]'); },
    brOk() { said = null; show('[data-a=brMore],[data-a=brGuide]'); },
  };
  // A file can be dropped anywhere on this page. The frame only shows where.
  const files = e => typeof R === 'object' && R.v === 'chats' && e.dataTransfer?.types.includes('Files'), over = on => document.querySelector('.brdrop')?.classList.toggle('over', on);
  document.addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); over(true); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) over(false); });
  document.addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); over(false); const L = [...e.dataTransfer.files].map(plait.pathOf).filter(Boolean); if (L.length) take(L); });
  return {
    page, act: acts,
    news(x) {
      if (!x || !Object.hasOwn(GUIDE, x.ai) || !x.file || keep.done.includes(keyOf(x))) return; const key = keyOf(x);
      news = [x, ...news.filter(n => keyOf(n) !== key)].slice(0, 5); if (R.v === 'chats') show(); else toast(t('Your {ai} export is here.', { ai: AI[x.ai] }), () => acts.brTake(key), t('Bring in its chats'));
    },
    // Exports can take days, so looking goes on after Plait was closed. It waits for the page, because earlier news would be lost.
    start() { if (!looking()) return; if (!S) return void setTimeout(webChats.start, 500); watch(true); },
  };
})();
// extras.js already has a function called bring, which scrolls to a place. A second global with that name would stop one of the two files, so these are added to it.
addEventListener('DOMContentLoaded', () => { Object.assign(act, webChats.act); if (typeof bring === 'function') Object.assign(bring, { page: webChats.page, news: webChats.news }); else window.bring = webChats; webChats.start(); });
