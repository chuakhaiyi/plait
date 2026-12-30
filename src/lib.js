// Pure logic: what an AI is told when it joins a piece of work, and how messages are read.
// Three built in, plus the ones the user added. Always read these lists, never assume three.
const BUILT_IN = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' };
const AIS = Object.keys(BUILT_IN), NAME = { ...BUILT_IN };
// A removed AI keeps its name, because old conversations still mention it.
function register(custom = []) {
  AIS.splice(0, AIS.length, ...Object.keys(BUILT_IN), ...custom.filter(c => !c.gone).map(c => c.id));
  for (const id in NAME) delete NAME[id];
  Object.assign(NAME, BUILT_IN, Object.fromEntries(custom.map(c => [c.id, c.name])));
}
const pages = require('./pages');
const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, '-').replace(/^-|-$/g, '');
const find = word => AIS.find(a => a === word.toLowerCase() || slug(NAME[a]) === slug(word));

const flat = w => w.segs.flatMap(s => s.m.map(m => ({ ...m, ai: m.ai || s.ai })));
// shortcut: 4 characters per token is only an estimate, use a real tokenizer if people budget by it
const estimate = text => Math.ceil(text.length / 4);

// Shortens from the middle: the start says what it is about, the end how it finished.
const cut = (t, n) => t.length <= n ? t : `${t.slice(0, Math.floor(n * .6))}\n\n[${t.length - n} characters left out here]\n\n${t.slice(-Math.floor(n * .4))}`;

// Fits [].map: the whole list tells which version of a page is the newest, and seen what the reader knows already.
function line(m, _, all = [m], seen = 0) {
  if (m.btw) return ''; // said on the side, not part of the work
  if (m.r === 'page') return pages.line(m, all, seen, m.by === 'you' ? 'The user' : NAME[m.by]);
  if (m.r === 'you') return `User: ${m.t}`;
  if (m.r === 'ai') return `${NAME[m.ai]}: ${m.t}${m.cut ? '\n(This answer stopped before it was finished.)' : ''}`;
  if (m.r === 'aside') return `${NAME[m.ai]} (asked on the side: ${m.q}): ${m.t}${(m.say || []).filter(x => x.t && !all.some(y => y.r === 'again' && y.pass && y.t && y.id === (x.of || x.id))).map(x => `\n${x.r === 'you' ? x.by ? `${NAME[x.by]}, with the next task` : 'User, to this thread' : NAME[m.ai]}: ${x.t}`).join('')}${m.stopped ? '\n(The user stopped it.)' : ''}${m.error ? `\n(It did not finish: ${m.error})` : ''}`;
  if (m.r === 'again') return m.pass && m.t ? `${NAME[m.ai]} (from the thread "${m.part}", answering the user): ${m.t}` : ''; // its place is here, not with the thread
  if (m.r === 'files') return m.undone ? '' : `(Files changed by ${NAME[m.ai]}: ${m.files.map(f => `${f.f}${f.how === 'new' ? ' (new)' : f.how === 'gone' ? ' (deleted)' : ''}${f.add !== undefined ? ` +${f.add} -${f.del}` : ''}`).join(', ')})`;
  if (m.r === 'check') return `(The check "${m.t}" ${m.ok ? 'passed' : `failed:\n${cut(m.out || '', 3000)}`})`;
  if (m.r === 'note') return `(${m.t})`;
  if (m.r === 'tool' && (m.ok === false || /^(Bash|PowerShell|Command)$/.test(m.name))) return `(${NAME[m.ai]} used ${m.name}: ${clip(m.t, 200)}${m.ok === false ? `. It failed: ${clip(m.out || '', 400)}` : ''})`;
  return ''; // other tool lines are noise for the next AI, the files themselves are in the folder
}

// A command must stay at the very start of the message, or the AI reads it as plain text.
const compose = (text, context) => !context ? text : text.startsWith('/') ? `${text}\n\n${context}` : `${context}\n\n${text}`;

const clip = (s, n) => (s = s.replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n - 1).replace(/[\ud800-\udbff]$/, '').trimEnd() + '…' : s;

const tail = s => (s = s.replace(/\s+/g, ' ').trim()).length > 400 ? '…' + s.slice(-400).replace(/^\S*\s/, '') : s;

// Built from the record, because an AI that has run out cannot write its own handover.
// say: puts Plait's own words of it in the language of the app.
function brief(w, say = s => s) {
  const you = flat(w).filter(m => m.r === 'you' && !m.btw), said = flat(w).filter(m => m.r === 'ai' && m.t);
  return [`${say('Goal:')} ${clip(you[0]?.t || w.t, 400)}`, w.due && `${say('Due:')} ${w.due}`,
    w.files?.length && `${say('Files:')} ${w.files.map(f => f.name).join(', ')}`,
    you.length > 1 && `${say('Last request:')} ${clip(you.at(-1).t, 400)}`,
    said.length && `${say('Stopped at:')} ${tail(said.at(-1).t)}`,
    say('Next: carry on from there. Check the files before changing them.')].filter(Boolean).join('\n');
}

// How many AIs are asked for: "3 AIs: ...", "3: ...", "3 @claude ..." or "... with 3 AIs". A bare "3 day weeks" is part of the question.
const MOST = 8, WORDS = 'one two three four five six seven eight nine ten|satu dua tiga empat lima enam tujuh lapan sembilan sepuluh|一 二 三 四 五 六 七 八 九 十'.split('|').map(l => l.split(' ')), NUM = '(?:\\d{1,2}|' + WORDS.flat().join('|') + '|两)';
const toNum = s => Math.max(0, Math.min(MOST, /^\d/.test(s) ? +s : s === '两' ? 2 : 1 + Math.max(...WORDS.map(l => l.indexOf(s.toLowerCase())))));
const KIND = '(?:(?:different|other|separate)\\s+)?(?:ais\\b|ai models\\b|models\\b|agents\\b|debaters\\b|reviewers\\b|ai(?=\\s*(?:[:：,，.。!！)]|$|(?:on|about|over|to|whether|tentang|mengenai|untuk|sama ada)\\b)))|个\\s*(?:不同的|其他)?\\s*(?:AI|模型)|(?:AI|模型)(?=[\\u4e00-\\u9fff])', WITH = '(?:with|use|using|by|between|among|let|dengan|guna|用|让)';
const FRONT = new RegExp('^(?:' + WITH + '\\s*)?(' + NUM + ')(?:\\s*(?:' + KIND + ')(?!\\s*(?:of|from|for|that|which|in)\\b)\\s*[:：,，]?|\\s*[:：,，](?!\\s*\\d)|\\s*$|\\s+(?=@))\\s*', 'i'), BACK = new RegExp('[\\s,，(（]+' + WITH + '\\s*(' + NUM + ')\\s*(?:' + KIND + ')[\\s.。!！)）]*$', 'i');
const SAID = new RegExp('(?<![\\w.])(' + NUM + ')\\s*(?:(?:different|other|separate|of my|of the)\\s+)?(?:(?:ais?|models|agents|assistants|claudes|chatgpts|geminis|debaters|reviewers|sides|answers|opinions)\\b|个?\\s*(?:不同的|其他)?\\s*(?:AI|模型))', 'i');
function howMany(text) {
  const own = text.match(new RegExp('^(' + NUM + ')\\s+([a-z][\\w-]*?)s?(?:\\s*[:,]\\s*|\\s+|$)', 'i')), a = own && find(own[2]); if (a) return { text: text.slice(own[0].length), only: Array(toNum(own[1])).fill(a) }; // "3 Claudes: ..."
  let m = text.match(FRONT); if (m && toNum(m[1])) return { n: toNum(m[1]), text: text.slice(m[0].length) }; m = text.match(BACK); return m && toNum(m[1]) ? { n: toNum(m[1]), text: text.slice(0, m.index) } : { text };
}
// The number of AIs in a message in plain words, or 0. Only a pointer for the AI, which reads the message.
const counted = text => { const m = String(text).match(SAID), n = m ? toNum(m[1]) : 0; return n > 1 ? n : 0; };

// Plait's own commands exist only for what a single AI cannot do alone.
function command(text) {
  const at = text.match(/^(?:@|\/ask\s+@?)([^\s,:]+)[\s,:]*([\s\S]*)/i), ai = at && find(at[1]);
  if (ai) return { cmd: 'ask', ai, text: at[2].trim() };
  const side = text.match(/^\/btw(?=\s|$)\s*(?:@([^\s,:]+)[\s,:]*)?([\s\S]*)/i);
  if (side) { const who = side[1] && find(side[1]); return { cmd: 'btw', ...(who && { ai: who }), text: `${side[1] && !who ? `@${side[1]} ` : ''}${side[2]}`.trim() }; }
  const c = text.match(/^\/(compare|debate|review|swarm)(?=\s|$)\s*([\s\S]*)/i);
  if (!c) return null;
  // "/compare @claude @mistral question" asks only those. Without names, everyone connected is asked. The same name twice is that AI twice.
  const { n, text: said, only = [] } = howMany(c[2]); let rest = said;
  for (let m; (m = rest.match(/^@([^\s,:]+)[\s,:]*/)) && find(m[1]);) { only.push(find(m[1])); rest = rest.slice(m[0].length); }
  return { cmd: c[1].toLowerCase(), text: rest.trim(), ...(only.length && { only: only.slice(0, MOST) }), ...(n && { n }) };
}

// "Team up with Gemini and ChatGPT to build this" and "talk to ChatGPT about this", said in plain words at the start of a message.
// Only a request counts. "Write an essay about ChatGPT" and a question about working with an AI do not.
const OTHERS = /^(?:(?:any|all|every|the)\b[^,]*\b(?:ais?|models?|assistants?|else)\b[^,]*|everyone|the others|others)$/i, BRANDS = /^(grok|deepseek|mistral|llama|qwen|copilot|perplexity|kimi|cohere|ollama|claude|chatgpt|gpt|gemini)(?: [\w.]+)?$/i;
const ALSO = { gpt: 'chatgpt', 'chat gpt': 'chatgpt', codex: 'chatgpt', openai: 'chatgpt', 'claude code': 'claude', antigravity: 'gemini', 'google gemini': 'gemini' };
function teamwork(text, self, can) {
  if (/^[/@]/.test(text)) return null;
  const m = text.slice(0, 500).match(/^(?:(?:hey|hi|ok|okay)[\s,]+)?(?:(?:please|can you|could you|would you|i want you to|i need you to|i(?:'|\u2019)d like you to|let(?:'|\u2019)?s|you should)[\s,]+)*(?:(team up|collaborate|join forces|work together|work|partner|pair up|swarm)(?: together)? with|(communicate|talk|speak|chat|consult|discuss(?: this| it)?|check|confer)(?: with| to)?|(ask|get|have|use))\s+([\s\S]+)/i); if (!m) return null;
  const said = m[4].replace(/[[\]]/g, '').split(/\s+(?:to|on|for|about|in|so|whether|if|and\s+(?!(?:any|all|every|the|\S+\s*(?:,|and\b|to\b|on\b|for\b|about\b))))\b|[.:;?!\n]/i)[0].split(/\s*(?:,|&|\/|\band\b|\bor\b)\s*/i).map(x => x.trim()).filter(Boolean);
  const only = []; let missing = '', other = false;
  for (const x of said) {
    const a = find(ALSO[x.toLowerCase()] || x); if (a === self) continue;
    if (a) can.includes(a) ? only.push(a) : missing ||= NAME[a]; else if (OTHERS.test(x)) only.push(...can); else if (BRANDS.test(x) && !/^(get|have|use)$/i.test(m[3] || '')) missing ||= x[0].toUpperCase() + x.slice(1); else other = true;
  }
  if (other || (!only.length && !missing)) return null; // "work with my notes" names no AI
  return { cmd: m[1] ? 'swarm' : 'talk', text, only: [...new Set(only)], ...(missing && { missing }) };
}

const title = text => clip(text.replace(/^[/@]\S+\s*/, '') || text, 52);

// How strong a model is, read from its name, so that this also works for models of AIs you add. Settings can say otherwise.
const LEVELS = ['light', 'standard', 'heavy'];
const LIGHT = /\b(haiku|luna|hydrogen|mini|flash|lite|nano|small|tiny|instant|fast|gemma|[1-9](\.\d+)?b|1\d?b)\b/i, HEAVY = /\b(opus|fable|pro|max|ultra|large|neon|reasoner|r\d|o\d|[67]\db|[1-9]\d\db)\b/i;
const levelOf = m => { const t = `${m.id} ${m.name || ''}`; return LIGHT.test(t) ? 'light' : HEAVY.test(t) ? 'heavy' : 'standard'; };
// The first fitting model in the provider's own order. Names that end in an effort, like "-low", are matched to the level too.
function pickModel(models, level, no = []) {
  const end = level === 'light' ? /-low$/ : level === 'heavy' ? /-high$/ : /-medium$/, fit = models.filter(m => m.id && !no.includes(m.id) && !/orchestrator|embed|whisper|tts|image|audio|moderation/i.test(m.id) && levelOf(m) === level);
  return (fit.find(m => end.test(m.id)) || fit[0])?.id;
}

module.exports = { LEVELS, levelOf, pickModel, AIS, NAME, register, slug, flat, estimate, cut, line, compose, brief, command, howMany, counted, MOST, teamwork, title, clip };
