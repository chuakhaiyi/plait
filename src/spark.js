// Sees in a message that several heads would do better than one, and says so to the AI, for this message only. Most messages get nothing, so they cost nothing.
// This is a nudge, not an order: the AI knows the task better than a few patterns do.
const N = '[^.!?\\n]{0,60}', rx = s => new RegExp(s.replaceAll('~', N), 'i');
const SIGNS = [
  { id: 'find', r: rx('\\b(find|look (?:for|up|into)|search|gather|collect|get|give|list|need|cite|recommend)\\b~\\b(sources?|references?|citations?|papers?|articles?|studies|evidence|statistics|case studies|literature|datasets?)\\b|\\bliterature review\\b|\\b(do|some|deep|thorough|market|background) research\\b|\\bresearch (?:on|about|into|this|the|how|what|whether)\\b'),
    say: 'finding sources', how: 'each searching from its own angle (for example primary sources, newest work, and what speaks against it), kind "find". Open the links that matter yourself before you rely on them' },
  { id: 'ideas', r: rx('\\bbrainstorm|\\b(ideas?|suggestions|topics?|names?|titles?|slogans?|concepts?|angles?)\\b (?:for|about|on|to|of)\\b|\\b(come up with|think of|give me|suggest|need)\\b~\\b(ideas?|topics?|names?|titles?|ways|options|concepts?|designs?)\\b|\\bbe (?:very )?creative\\b'),
    say: 'coming up with ideas', how: 'each from a different starting point and without seeing the others, kind "ideas". Then choose, join the best and say why' },
  { id: 'check', r: rx('\\b(double|fact|cross)[- ]?check|\\bverify\\b|\\bis (?:this|that|it) (?:really |actually )?(?:true|right|correct|accurate)\\b|\\b(critique|proofread|peer review)\\b|\\b(find|spot|look for|any)\\b~\\b(mistakes|errors|flaws|weak(?:nesses| points)|holes|plagiarism)\\b|\\bfeedback on\\b|\\b(second|other) opinion\\b'),
    say: 'checking something', how: 'one or two that did not make it, told what to check and not what you think of it, kind "check". Settle what they disagree on with evidence' },
  { id: 'choose', r: rx('\\b(pros and cons|trade-?offs?|both sides|for and against|counter-?arguments?|debate)\\b|\\bcompare\\b~\\b(with|and|to|vs|versus)\\b|\\bwhich\\b~\\b(better|best|should)\\b~\\b(or|for)\\b|\\bshould (?:i|we)\\b~\\bor\\b'),
    say: 'a choice between things', how: 'one that makes the strongest case for each side, kind "ideas" or "find". Then weigh them yourself' },
  { id: 'wide', r: rx('\\b(whole|entire|all (?:of )?(?:the|my)|every)\\b~\\b(code ?base|project|repo(?:sitory)?|app|website|files|chapters|sections|documents|notes)\\b'),
    say: 'work across many files', how: 'each with its own files or part, kind "code", "check" or "bulk". Join and test the result yourself' },
];
const SMALL = /\b(just|quick(?:ly)?|briefly|in short|short answer|simple|simply|one (?:sentence|word|line)|only one|no need to)\b/i, NO = /\b(do it yourself|by yourself|alone|without (?:threads|agents|sub-?agents|helpers|other ais?))\b|\b(no|don['’]?t (?:use|open|start)) (?:any )?(?:threads|agents|sub-?agents|helpers)\b/i;
// Several requests in one message: numbered or listed, or long and made of parts that each ask for something.
function parts(t) { const listed = (t.match(/^\s*(?:\d+[.)]|[-*•])\s+\S/gm) || []).length, asks = t.split(/\n\s*\n/).filter(p => p.length > 60 && /\b(want|need|can you|could you|please|add|make|fix|change|write|create|find|look|also|implement|explain|should)\b/i.test(p)).length; return Math.max(listed >= 3 && t.length > 260 ? listed : 0, asks); }

// how: the setting, 'auto', 'more' or 'off'. Gives { id, text } or null.
function spark(text, how = 'auto') {
  const t = String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' ').trim(); if (how === 'off' || /^[/@]/.test(t) || NO.test(t)) return null;
  const n = parts(t), more = how === 'more', head = t.length > 1500 ? t.slice(0, 1000) + '\n' + t.slice(-500) : t;
  if (n >= 3) return { id: 'big', text: `(Plait: this message asks for about ${n} things. List them for yourself first. Those that do not need each other go to threads with run_agents at the same time, while you do the part that holds them together. Do small ones yourself. At the end, check each point against the message.)` };
  if (t.length < (more ? 16 : 28) || SMALL.test(t.slice(0, 200)) && !more) return null;
  const x = SIGNS.find(s => s.r.test(head)); if (!x) return null;
  return { id: x.id, text: `(Plait: this looks like ${x.say}, where several heads do better than one. Unless it is smaller than it looks, open ${x.id === 'check' ? '1 or 2' : '2 or 3'} threads with run_agents, ${x.how}. Give one answer in the end, not a list of reports.)` };
}
module.exports = { spark };
