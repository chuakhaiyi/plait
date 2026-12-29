// Sees in a message that several heads would do better than one, and says so to the AI, for this message only. Most messages get nothing, so they cost nothing.
// This is a nudge, not an order: the AI knows the task better than a few patterns do.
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
function parts(t) {
  const items = t.match(/^\s*(?:\d+[.)]|[-*•])\s+.+$/gm) || [];
  const intro = t.slice(0, items.length ? t.indexOf(items[0]) : 0);
  const listed = items.length >= 2 && t.length > 220 && (ASK.test(intro) || items.filter(l => LINE_ASK.test(l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, ''))).length >= 2) ? items.length : 0;
  const chunks = t.split(/\n\s*\n/).flatMap(p => p.split(/(?<=[.!?])\s+(?=(?:also|additionally|on top of that|in addition|separately|and also)\b)/i)).filter(p => p.length > 50 && ASK.test(p)).length;
  const lines = t.length > 160 ? t.split(/\r?\n/).map(s => s.trim()).filter(l => l.length > 40 && LINE_ASK.test(l)).length : 0;
  return Math.max(listed, chunks, lines);
}

// how: the setting, 'auto', 'more' or 'off'. Gives { id, text } or null.
function spark(text, how = 'auto') {
  const t = String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' ').trim(); if (how === 'off' || /^[/@]/.test(t) || NO.test(t)) return null;
  const n = parts(t), more = how === 'more', head = t.length > 1500 ? t.slice(0, 1000) + '\n' + t.slice(-500) : t;
  if (n >= (more ? 2 : 3)) return { id: 'big', text: `(Plait: this message has about ${n} parts. Split them first and delegate the independent ones in parallel with run_agents before you start working through them yourself — do not do all ${n} parts one by one in this chat. Even when parts share a central file or test command, give each separate slice its own disjoint files (or read-only research or review) via run_agents, and keep only the shared glue, trivial edits, and test runs for yourself.${more ? ' The user set Threads to More, so delegate unless a part is truly trivial.' : ''} Check every part against the message before you finish.)` };
  if (t.length < (more ? 16 : 28) || SMALL.test(t.slice(0, 200)) && !more) return null;
  const x = SIGNS.find(s => s.r.test(head)); if (!x) return null;
  return { id: x.id, text: `(Plait: this looks like ${x.say}, where several heads do better than one. Open ${x.id === 'check' ? '1 or 2' : '2 or 3'} threads with run_agents first instead of doing it all here, ${x.how}.${more ? ' The user set Threads to More, so use threads unless this is clearly trivial.' : ''} Give one answer in the end, not a list of reports.)` };
}
module.exports = { spark };
