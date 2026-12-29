// Sees in a message that several heads would do better than one, and says so to the AI, for this message only. Most messages get nothing, so they cost nothing.
// This is a nudge, not an order: the AI knows the task better than a few patterns do. English is read closely here, other languages with the lists in words.js.
const { says, all, start, size, english } = require('./words');
const N = '[^.!?\\n]{0,60}', rx = s => new RegExp(s.replaceAll('~', N), 'i');
const SIGNS = [
  { id: 'find', r: rx('\\b(find|look (?:for|up|into)|search|gather|collect|get|give|list|need|cite|recommend)\\b~\\b(sources?|references?|citations?|papers?|articles?|studies|evidence|statistics|case studies|literature|datasets?)\\b|\\bliterature review\\b|\\b(do|some|deep|thorough|market|background) research\\b|\\bresearch (?:on|about|into|this|the|how|what|whether)\\b'),
    say: 'finding sources', how: 'each searching from its own angle (for example primary sources, newest work, and what speaks against it), kind "find". Open the links that matter yourself before you rely on them' },
  { id: 'ideas', r: rx('\\bbrainstorm|(?<!\\bno\\s)\\b(ideas?|suggestions|topics?|names?|titles?|slogans?|concepts?|angles?)\\b (?:for|about|on|to|of)\\b|\\b(come up with|think of|give me|suggest|need)\\b~\\b(ideas?|topics?|names?|titles?|ways|options|concepts?|designs?)\\b|\\bbe (?:very )?creative\\b'),
    say: 'coming up with ideas', how: 'each from a different starting point and without seeing the others, kind "ideas". Then choose, join the best and say why' },
  { id: 'check', r: rx('\\b(double|fact|cross)[- ]?check|\\bverify\\b|\\bis (?:this|that|it) (?:really |actually )?(?:true|right|correct|accurate)\\b|\\b(critique|proofread|peer review)\\b|\\b(find|spot|look for|any)\\b~\\b(mistakes|errors|flaws|weak(?:nesses| points)|holes|plagiarism)\\b|\\bfeedback on\\b|\\b(second|other) opinion\\b'),
    say: 'checking something', how: 'one or two that did not make it, told what to check and not what you think of it, kind "check". Settle what they disagree on with evidence' },
  { id: 'choose', r: rx('\\b(pros and cons|trade-?offs?|both sides|for and against|counter-?arguments?|debate)\\b|\\bcompare\\b~\\b(with|and|to|vs|versus)\\b|\\bwhich\\b~\\b(better|best|should)\\b~\\b(or|for)\\b|\\bshould (?:i|we)\\b~\\bor\\b'),
    say: 'a choice between things', how: 'one that makes the strongest case for each side, kind "ideas" or "find". Then weigh them yourself' },
  { id: 'wide', r: rx('\\b(whole|entire|all (?:of )?(?:the|my)|every)\\b~\\b(code ?base|project|repo(?:sitory)?|app|website|files|chapters|sections|documents|notes)\\b'),
    say: 'work across many files', how: 'each with its own files or part, kind "code", "check" or "bulk". Join and test the result yourself' },
];
const SMALL = /\b(just|quick(?:ly)?|briefly|in short|short answer|simple|simply|one (?:sentence|word|line)|only one|no need to)\b/i, NO = /\b(do it yourself|by yourself|alone|without (?:threads|agents|sub-?agents|helpers|other ais?))\b|\b(no|don['’]?t (?:use|open|start)) (?:any )?(?:threads|agents|sub-?agents|helpers)\b/i;
const ASK = /\b(want|need|can you|could you|please|add|make|fix|change|write|create|find|look|also|implement|explain|should|update|extract|track|check|review|build|publish|refactor|remove|move|have|run|test)\b/i;
const LINE_ASK = /^(?:(?:also|and|then|next|finally|separately|after\b[^,\n]{0,30}),?\s+)?(?:add|make|fix|change|write|create|find|look|implement|extract|track|update|check|review|build|publish|refactor|remove|move|have|run|test|do|migrate|keep|show|display|support|can you|could you|please|i want|i need|let['’]?s|make sure|don['’]?t forget)\b/i;
// Several requests in one message: numbered or listed, single-newline task lines, or paragraphs / "Also, ..." clauses that each ask for something.
const ALSO = new RegExp(`(?<=[.!?。！？])\\s*(?=(?:also|additionally|on top of that|in addition|separately|and also)\\b|${start('also').source.slice(1)})`, 'iu');
function parts(t) {
  const far = !english(t), asks = x => ASK.test(x) || (far && says('ask', x)), first = x => LINE_ASK.test(x) || (far && says('ask', x));
  const items = t.match(/^\s*(?:\d+[.)]|[-*•])\s+.+$/gm) || [];
  const intro = t.slice(0, items.length ? t.indexOf(items[0]) : 0);
  const listed = items.length >= 2 && size(t) > 220 && (asks(intro) || items.filter(l => first(l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, ''))).length >= 2) ? items.length : 0;
  const chunks = t.split(/\n\s*\n/).flatMap(p => p.split(ALSO)).filter(p => size(p) > 50 && asks(p)).length;
  const lines = size(t) > 160 ? t.split(/\r?\n/).map(s => s.trim()).filter(l => size(l) > 40 && first(l)).length : 0;
  return Math.max(listed, chunks, lines);
}

const no = t => NO.test(t) || says('alone', t), small = t => english(t) ? SMALL.test(t.slice(0, 200)) : says('small', t.slice(0, 200)) || (t.length < 60 && SMALL.test(t));
// how: the setting, 'auto', 'more' or 'off'. Gives { id, text } or null.
function spark(text, how = 'auto') {
  const t = String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' ').trim(); if (how === 'off' || /^[/@]/.test(t) || no(t)) return null;
  const n = parts(t), more = how === 'more', head = t.length > 1500 ? t.slice(0, 1000) + '\n' + t.slice(-500) : t;
  if (n >= (more ? 2 : 3)) return { id: 'big', text: `(Plait: this message has about ${n} parts. Split them first and delegate the independent ones in parallel with run_agents before you start working through them yourself — do not do all ${n} parts one by one in this chat. Even when parts share a central file or test command, give each separate slice its own disjoint files (or read-only research or review) via run_agents, and keep only the shared glue, trivial edits, and test runs for yourself.${more ? ' The user set Threads to More, so delegate unless a part is truly trivial.' : ''} Check every part against the message before you finish.)` };
  if (size(t) < (more ? 16 : 28) || small(t) && !more) return null;
  const x = SIGNS.find(s => s.r.test(head)) || (!english(head) && ['choose', 'check', 'find', 'ideas', 'wide'].map(k => says(k, head) && SIGNS.find(s => s.id === k)).find(Boolean)); if (!x) return null;
  return { id: x.id, text: `(Plait: this looks like ${x.say}, where several heads do better than one. Open ${x.id === 'check' ? '1 or 2' : '2 or 3'} threads with run_agents first instead of doing it all here, ${x.how}.${more ? ' The user set Threads to More, so use threads unless this is clearly trivial.' : ''} Give one answer in the end, not a list of reports.)` };
}
// Work in steps that build on each other. Threads would all start at once, so jobs fit better when it is long.
const ORDER = /\b(?:first(?:ly)?|then|after(?:wards?| that| which)|next,|once (?:that|it|this|you)|finally|lastly|step \d|phase \d|in (?:order|stages|steps))\b/gi, HEAVY = /\b(essay|report|thesis|dissertation|paper|presentation|slides|project|app|website|feature|prototype|refactor|migrat\w+|research|chapter|assignment|coursework|codebase|build|implement|release)\b/i;
// A longer message in another language. The lists in words.js miss a good part of those, but the AI reads the language, so it is only told what there is to decide.
const EAST = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const longer = (t, far) => far && (size(t) > (EAST.test(t) ? 240 : 180) || (size(t) > 120 && new Set(all('order', t).map(x => x.toLowerCase())).size >= 2)) && /[.!?。！？।؟]\s*(?=\S)|\n/.test(t) && !/[?？؟][^?？؟.。]{0,20}$/.test(t) ? { id: 'chain', text: '(Plait: if this is long work in steps that build on each other, give the steps to the tool "board" as jobs. If it has independent parts, open threads with run_agents. Otherwise ignore this.)' } : null;
function chain(text, how = 'auto') {
  const t = String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' ').trim(); if (how === 'off' || size(t) < 90 || /^[/@]/.test(t) || no(t) || small(t)) return null;
  const far = !english(t); if (!HEAVY.test(t) && !(far && says('heavy', t))) return longer(t, far);
  const n = new Set([...(t.match(ORDER) || []), ...(far ? all('order', t) : [])].map(x => x.toLowerCase())).size; if (n < 2 && !(n && parts(t) >= 3)) return longer(t, far);
  return { id: 'chain', text: '(Plait: this looks like work in steps that build on each other. When three or more steps each give a result of their own, such as sources, an outline, a draft or a check, give them to the tool "board" as jobs (do "add") before you start any of it. Do it here only when all of it together is quick.)' };
}
module.exports = { spark, chain };
