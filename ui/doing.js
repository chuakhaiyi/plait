/* exported doing, toolKind */
// What an AI does, in words anyone understands. Every program names its tools in its own way, so the name decides the kind and the kind the words.
const _sayDoing = s => typeof t === 'function' ? t(s) : s;
const DOING = {
  apps: ['Using your apps', 'Used your apps', 'globe'],
  read: ['Reading', 'Read', 'file'], find: ['Searching the files for', 'Searched the files for', 'find'], list: ['Looking through the folder', 'Looked through the folder', 'tray'], write: ['Writing', 'Changed', 'pen'], run: ['Running', 'Ran', 'code'], web: ['Searching the web for', 'Searched the web for', 'globe'], open: ['Opening', 'Opened', 'globe'],
  look: ['Looking at', 'Looked at', 'eye'], draw: ['Making a picture', 'Made a picture', 'eye'], recall: ['Looking in the memory', 'Looked in the memory', 'book'], remember: ['Keeping a note', 'Kept a note', 'book'], page: ['Writing a page', 'Wrote a page', 'pen'], ask_ai: ['Asking another AI', 'Asked another AI', 'who'], board: ['Looking after the jobs', 'Looked after the jobs', 'coord'], run_agents: ['Opening threads', 'Opened threads', 'who'], pass_on: ['Passing it to a thread', 'Passed it to a thread', 'who'], ask_user: ['Asking you', 'Asked you', 'who'],
  read_files: ['Going through the files', 'Went through the files', 'book'], search_work: ['Searching your work', 'Searched your work', 'find'], read_work: ['Reading your work', 'Read your work', 'book'], run_check: ['Running the check', 'Ran the check', 'ok'], see_screen: ['Looking at your screen', 'Looked at your screen', 'compass'], automation: ['Setting up an automation', 'Set up an automation', 'clock'], read_skill_file: ['Reading the skill', 'Read the skill', 'book'], plan: ['Planning the steps', 'Planned the steps', 'compass'], skill: ['Using the skill', 'Used the skill', 'slash'], other: ['Using', 'Used', 'plug'],
};
const ALONE = new Set(['apps', 'list', 'recall', 'remember', 'page', 'ask_ai', 'run_agents', 'pass_on', 'ask_user', 'read_files', 'search_work', 'read_work', 'run_check', 'see_screen', 'automation', 'read_skill_file', 'plan', 'draw']); // these say it all without a name behind them
function toolKind(name) {
  const own = /^(?:mcp__plait__|plait[:.\/]\s*)([\w ]+)$/i.exec(name)?.[1].trim().toLowerCase().replace(/ /g, '_'); if (own) return own === 'open_page' ? 'open' : own === 'use_skill' ? 'skill' : DOING[own] ? own : 'other';
  const n = String(name).toLowerCase().replace(/[_-]/g, ' ');
  return /^(todo ?write|update plan|plan|exit ?plan ?mode|task(create|update|list|get))/.test(n) ? 'plan' : /^ask ?(user ?)?question/.test(n) ? 'ask_user' : /^(bash|powershell|command|execute|run|shell|terminal)/.test(n) ? 'run' : /web ?search|search web|google/.test(n) ? 'web' : /^(open a page|web ?fetch|fetch|browse|read url)/.test(n) ? 'open' : /^(read|view file|cat)/.test(n) ? 'read' : /^(grep|search|find)/.test(n) ? 'find' : /^(glob|list|ls)/.test(n) ? 'list' : /^(write|edit|multi ?edit|notebook ?edit|create|replace|change|delete|move|apply)/.test(n) ? 'write' : /^view/.test(n) ? 'look' : /^(make a picture|generate image|image gen)/.test(n) ? 'draw' : /^skill/.test(n) ? 'skill' : 'other';
}
// step: { name, t }. Returns { now, did, icon, what }: "Reading", "Read", an icon of ui/shared.js and the thing it is about, all plain text.
function doing(step) {
  const kind = toolKind(step.name), [now, did, icon] = DOING[kind]; let what = String(step.t || '').replace(/^"?(?:[^"\n]*[\\/])?(?:powershell|pwsh|bash|cmd|sh)(?:\.exe)?"?\s+(?:-(?!c)\w+\s+(?:\w+\s+)?)*(?:-Command|-lc|-c|\/c)\s+/i, '').replace(/\s+/g, ' ').trim();
  if (kind === 'other') what = what ? `${step.name}: ${what}` : step.name; else if (ALONE.has(kind)) what = ''; else if (kind === 'read' || kind === 'write' || kind === 'look') what = what.split(/[\\/]/).pop() || _sayDoing('a file'); else if (kind === 'open') { try { what = new URL(what).hostname.replace(/^www\./, ''); } catch { what ||= _sayDoing('a web page'); } } else if (!what) what = { run: _sayDoing('a command'), find: _sayDoing('a word'), web: _sayDoing('an answer'), skill: '' }[kind] || '';
  return { kind, now: _sayDoing(now), did: _sayDoing(did), icon, what };
}
if (typeof module === 'object') module.exports = { doing, toolKind };
