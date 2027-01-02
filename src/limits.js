// When a plan is used up, every program says so in its own way: some with a code, some only in words, and Antigravity even as if it were the answer.
// spent(text): whether an error says that the plan, the quota or the credit is used up. A conversation that is too long is something else.
const OTHER = /context (?:window|length|limit)|too long|max(?:imum)?[_ ](?:output[_ ])?tokens|sub-?agent|recursion|file size/i;
const SPENT = new RegExp([
  /quota (?:(?:has been|is|was) )?(?:reached|exceeded|exhausted|used up)/, /(?:exceeded|used up|reached|exhausted) your (?:\w+ ){0,3}quota/, /insufficient[_ ](?:quota|credits?|funds|balance)/, /resource[_ ]?(?:has been )?exhausted/,
  /(?:usage|spend(?:ing)?|weekly|daily|monthly|session|hourly|5-hour|rate)[- _]limit (?:has been )?(?:reached|exceeded)/, /(?:hit|reached|exceeded) your (?:[\w-]+ ){0,3}limit/, /out of (?:extra usage|usage credits|credits)/, /credit balance is too low/, /too many requests/, /rate[-_ ]?limit(?:ed\b|[-_ ](?:error|exceeded|reached))/, /free (?:usage|tier)\b.{0,30}(?:limit|exceed)/, /\bHTTP 429\b/, /\b429\b.{0,20}(?:error|rate|limit)/,
].map(r => r.source).join('|'), 'i');
const spent = text => { const s = String(text || ''); return SPENT.test(s) && !OTHER.test(s); };

const UNIT = { d: 864e5, h: 36e5, m: 6e4, s: 1e3, ms: 1 };
// "Resets in 47m21s", "try again in 2 days 3 hours". The time it is free again, or null when it does not say.
function resetsAt(text, now = Date.now()) {
  const m = /(?:resets?|again|retry|refresh(?:es)?|renews?)\s+(?:in|after)\s+((?:\d+(?:\.\d+)?\s*(?:days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s|milliseconds?|ms)(?![a-z])[\s,]*(?:and\s+)?)+)/i.exec(String(text || ''));
  if (!m) return null; let ms = 0; for (const [, n, u] of m[1].matchAll(/(\d+(?:\.\d+)?)\s*(ms|milli|[a-z])[a-z]*/gi)) ms += n * UNIT[u.toLowerCase().replace('milli', 'ms')];
  return ms > 0 ? now + ms : null;
}

// A notice in the place of the answer: it begins with a warning sign, is short, and says nothing else.
const warns = text => /^\s*⚠/.test(text), MOST = 600;
const notice = text => warns(text) && text.length <= MOST && spent(text) ? text.replace(/^\s*⚠\uFE0F?\s*/, '').trim() : '';

module.exports = { spent, resetsAt, warns, notice, MOST };
