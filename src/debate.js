// A debate: the sides are framed first, two AIs open without seeing each other, each answers once, and the AI of the chat judges without names.
// Why so: judges do best after one or two rounds and lean to long texts and to a place in the order (arxiv.org/abs/2402.06782),
// and debaters give up right answers to agree (arxiv.org/abs/2509.05396). So: one reply, a limit on length, given sides, a random order.
const { cut } = require('./lib');
// What the frame says, or null when it cannot be read. none: why there is nothing to debate.
function frame(text) {
  const t = String(text || '').replace(/\*\*/g, ''), get = k => t.match(new RegExp(`^\\W*${k}\\s*[:：]\\s*(.+)$`, 'mi'))?.[1].trim() || '', none = get('NONE'), q = get('QUESTION'), a = get('A'), b = get('B');
  if (q && a && b) return { q, a, b, matters: get('MATTERS'), facts: /^(none|tiada|无|没有)\W*$/i.test(get('FACTS')) ? '' : get('FACTS') }; return none ? { none } : null;
}
const LONG = 2600; // about twice the limit in words, so that only a text that ignores it is shortened
const about = (f, side) => [`Question: ${f.q}`, `Your side: ${side === 'a' ? f.a : f.b}`, `The other side: ${side === 'a' ? f.b : f.a}`, f.matters && `The judge looks at: ${f.matters}`, f.facts && `About the user: ${f.facts}`].filter(Boolean).join('\n');
const opening = (rules, f, side, extra) => `${rules}\n\n${extra}\n\n${about(f, side)}`;
const reply = (rules, f, side, mine, theirs, extra) => `${rules}\n\n${extra}\n\n${about(f, side)}\n\n<your_opening>\n${cut(mine, LONG)}\n</your_opening>\n\n<other_side>\n${cut(theirs, LONG)}\n</other_side>`;
// sides: [{ side, open, reply }], already in the order the judge sees.
const judge = (rules, f, sides) => [rules, `Question: ${f.q}${f.matters ? `\nJudge on: ${f.matters}` : ''}${f.facts ? `\nAbout the user: ${f.facts}` : ''}`,
  ...sides.map((s, i) => `<debater number="${i + 1}" side="${(s.side === 'a' ? f.a : f.b).replace(/"/g, "'")}">\n${cut(s.open, LONG)}\n</debater>`), ...sides.map((s, i) => `<reply number="${i + 1}">\n${s.reply ? cut(s.reply, LONG) : '(It could not answer. Do not count that against its side.)'}\n</reply>`)].join('\n\n');
module.exports = { frame, opening, reply, judge };
