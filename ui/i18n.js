/* Shared internationalization for Plait (browser UI + Electron main process).
 * English strings are the source keys. Missing keys fall back to English cleanly. */
(function (root) {
  const LANGS = [['en', 'English'], ['ms', 'Bahasa Melayu'], ['zh', '简体中文']];
  // English follows the computer: 20:00 and 30 Dec in Britain, 08:00 PM and Dec 30 in America.
  const here = (typeof navigator !== 'undefined' && navigator.language) || Intl.DateTimeFormat().resolvedOptions().locale;
  const LOCALES = { en: /^en\b/i.test(here) ? here : 'en', ms: 'ms-MY', zh: 'zh-CN' };
  const PACKS = { en: {} };
  if (typeof module !== 'undefined' && module.exports) {
    try { PACKS.ms = require('./lang/ms'); } catch { PACKS.ms = {}; }
    try { PACKS.zh = require('./lang/zh'); } catch { PACKS.zh = {}; }
  } else {
    PACKS.ms = root.PLAIT_LANGS?.ms || {};
    PACKS.zh = root.PLAIT_LANGS?.zh || {};
  }

  let lang = 'en';
  const valid = code => (Object.hasOwn(LOCALES, code) ? code : 'en');
  const currentLang = () => lang;
  const locale = forceLang => LOCALES[valid(forceLang || lang)];

  function interpolate(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
  }

  function t(key, vars, forceLang) {
    const code = valid(forceLang || lang);
    const raw = (code !== 'en' && Object.hasOwn(PACKS[code], key)) ? PACKS[code][key] : key;
    return interpolate(raw, vars);
  }

  // Translates dynamic strings emitted by backend modules (errors, rate windows, board statuses, built-in routes/skills).
  const PATTERNS = [
    [/^Run \/([\w-]+) with (.+)$/, m => t('Run /{skill} with {ais}', { skill: m[1], ais: m[2] })],
    [/^Waits for (.+)$/, m => t('Waits for {what}', { what: m[1] })],
    [/^Waiting on (.+)$/, m => t('Waiting on {what}', { what: m[1] })],
    [/^(\d+) hours?$/, m => t('{n} hours', { n: m[1] })],
    [/^(\d+) days?$/, m => t('{n} days', { n: m[1] })],
    [/^(.+) closed before it finished\.$/, m => t('{ai} closed before it finished.', { ai: m[1] })],
    [/^(.+) stopped with an error\.$/, m => t('{ai} stopped with an error.', { ai: m[1] })],
    [/^(.+) did not answer\.$/, m => t('{ai} did not answer.', { ai: m[1] })],
    [/^(.+) was interrupted\.$/, m => t('{ai} was interrupted.', { ai: m[1] })],
    [/^(.+) gave no sign for ten minutes\.$/, m => t('{ai} gave no sign for ten minutes.', { ai: m[1] })],
    [/^(.+) is not installed on this computer\.$/, m => t('{ai} is not installed on this computer.', { ai: m[1] })],
    [/^Your plan does not include (.+)\.$/, m => t('Your plan does not include {model}.', { model: m[1] })],
    [/^(.+) cannot be used for chat here, so another model answered\.$/, m => t('{model} cannot be used for chat here, so another model answered.', { model: m[1] })],
    [/^(.+) is not in the free plan of this key, so another model answered\.$/, m => t('{model} is not in the free plan of this key, so another model answered.', { model: m[1] })],
    [/^(.+) lets this key use none of its models for free\. Turn on billing there, or use another key\.$/, m => t('{ai} lets this key use none of its models for free. Turn on billing there, or use another key.', { ai: m[1] })],
    [/^(.+) offers no model that can chat\. Choose one in Settings, under Your AIs\.$/, m => t('{ai} offers no model that can chat. Choose one in Settings, under Your AIs.', { ai: m[1] })],
    [/^(.+) refused every model it offers\. Its plan may have ended\.$/, m => t('{ai} refused every model it offers. Its plan may have ended.', { ai: m[1] })],
    [/^Check failed: (.+)$/, m => t('Check failed: {what}', { what: m[1] })],
    [/^(\d+) files? changed$/, m => t(m[1] === '1' ? '1 file changed' : '{n} files changed', { n: m[1] })],
    [/^The user edited their last message, so the answer to its first version was removed from this chat\.(.*)$/, m => t('The user edited their last message, so the answer to its first version was removed from this chat.') + (m[1] ? ' ' + m[1].trim() : '')],
    [/^The user took back changes\.(.*)$/, m => t('The user took back changes.') + (m[1] ? ' ' + m[1].trim() : '')],
    [/^(\d+) findings?$/, m => t(m[1] === '1' ? '1 finding' : '{n} findings', { n: m[1] })],
    [/^Plait shows this type up to (.+)\. This file has (.+)\.$/, m => t('Plait shows this type up to {most}. This file has {size}.', { most: m[1], size: m[2] })],
    [/^(\d+) questions?, (.+)$/, m => t(m[1] === '1' ? '1 question, {ago}' : '{n} questions, {ago}', { n: m[1], ago: m[2] })],
    [/^(.+) was dropped, and this one needs it\.?$/, m => t('{id} was dropped, and this one needs it', { id: m[1] })],
    [/^No AI has enough of its plan left \(you keep (\d+)%\)$/, m => t('No AI has enough of its plan left (you keep {n}%)', { n: m[1] })],
    [/^(.+) has reached its limit\.$/, m => t('{ai} reached its limit.', { ai: m[1] })],
    [/^(.+) reached its limit\.$/, m => t('{ai} reached its limit.', { ai: m[1] })],
    [/^It changed (a file|files) it was not given: (.+)$/, m => t(m[1] === 'files' ? 'It changed files it was not given: {files}' : 'It changed a file it was not given: {files}', { files: m[2] })],
    [/^(\d+) requests were refused, so something may be missing$/, m => t('{n} requests were refused, so something may be missing', { n: m[1] })],
    [/^(.+) needs its key again\.$/, m => t('{ai} needs its key again.', { ai: m[1] })],
    [/^(.+) refused the key\. Check it, or make a new one\.$/, m => t('{ai} refused the key. Check it, or make a new one.', { ai: m[1] })],
    [/^(.+) could not be reached\.$/, m => t('{ai} could not be reached.', { ai: m[1] })],
    [/^(.+) has no searches left for now\.$/, m => t('{ai} has no searches left for now.', { ai: m[1] })],
    [/^(.+) is busy\. Try again in a minute\.$/, m => t('{ai} is busy. Try again in a minute.', { ai: m[1] })],
    [/^(.+) answered, but not with search results\.$/, m => t('{ai} answered, but not with search results.', { ai: m[1] })],
    [/^(.+) answered with error (\d+)\.$/, m => t('{ai} answered with error {n}.', { ai: m[1], n: m[2] })],
    [/^(.+) works on the same files$/, m => t('{id} works on the same files', { id: m[1] })],
  ];

  function tMsg(str, forceLang) {
    if (str == null || str === '') return '';
    const s = String(str), code = valid(forceLang || lang);
    if (code === 'en') return s;
    if (Object.hasOwn(PACKS[code], s)) return PACKS[code][s];
    const prev = lang;
    lang = code;
    try {
      for (const [re, fn] of PATTERNS) {
        const m = re.exec(s);
        if (m) return fn(m);
      }
    } finally { lang = prev; }
    return s;
  }

  function applyDomLang() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    const setAttr = (id, attr, key) => { const el = document.getElementById(id); if (el) el.setAttribute(attr, t(key)); };
    setAttr('prov', 'aria-label', 'Edit');
    setAttr('who', 'aria-label', 'Side panel');
    setAttr('slash', 'aria-label', 'Commands and skills');
    setAttr('pop', 'aria-label', 'Options');
    setAttr('find', 'aria-label', 'Find work');
    setAttr('q', 'aria-label', 'Find work');
    setAttr('q', 'placeholder', "A word you remember, or an AI's name");
    setAttr('notes', 'aria-label', 'Notifications');
    setAttr('x', 'aria-label', 'Close');
    const boot = document.querySelector('#main > p.boot');
    if (boot) boot.textContent = t('Opening Plait');
  }

  function setLang(code) {
    const next = valid(code);
    const changed = next !== lang;
    lang = next;
    applyDomLang();
    return changed;
  }

  const api = { LANGS, LOCALES, PACKS, t, tMsg, setLang, currentLang, locale, applyDomLang };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
