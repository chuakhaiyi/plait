// A debate: the sides are framed first, the debaters open without seeing each other, each answers once, and the AI of the chat judges without names.
// Why so: judges do best after one or two rounds and lean to long texts and to a place in the order (arxiv.org/abs/2402.06782),
// and debaters give up right answers to agree (arxiv.org/abs/2509.05396). So: one reply, a limit on length, given sides, a random order.
const { cut, MOST } = require('./lib');
// What the frame says, or null when it cannot be read. none: why there is nothing to debate. n: how many debaters the user asked for in words.
function frame(text) {
  const t = String(text || '').replace(/\*\*/g, ''), get = k => t.match(new RegExp(`^\\W*${k}\\s*[:：]\\s*(.+)$`, 'mi'))?.[1].trim() || '', none = get('NONE'), q = get('QUESTION'), sides = [];
  for (const k of 'ABCDEFGH') { const s = get(k); if (!s) break; sides.push(s); }
  const n = Math.min(MOST, +get('DEBATERS').match(/^\d+/)?.[0] || 0);
  if (q && sides.length > 1) return { q, sides, matters: get('MATTERS'), facts: /^(none|tiada|无|没有)\W*$/i.test(get('FACTS')) ? '' : get('FACTS'), ...(n > 1 && { n }) }; return none ? { none } : null;
}
// Which side each debater takes. More debaters than sides share them, and an AI that sits twice does not land on the same side each time.
const seat = (i, k) => (i + Math.floor(i / k)) % k;
const LONG = 2600; // about twice the limit in words, so that only a text that ignores it is shortened
const about = (f, side, mates) => [`Question: ${f.q}`, `Your side: ${f.sides[side]}`, ...f.sides.map((s, i) => i !== side && (f.sides.length > 2 ? `Another side: ${s}` : `The other side: ${s}`)), mates && 'Someone else argues your side too. You cannot see their text, so make the whole case yourself.', f.matters && `The judge looks at: ${f.matters}`, f.facts && `About the user: ${f.facts}`].filter(Boolean).join('\n');
const opening = (rules, f, side, mates, extra) => `${rules}\n\n${extra}\n\n${about(f, side, mates)}`;
// D: everyone who opened, me: the one who answers now. Those on the same side are not shown.
const reply = (rules, f, D, me, extra) => `${rules}\n\n${extra}\n\n${about(f, me.side)}\n\n<your_opening>\n${cut(me.open, LONG)}\n</your_opening>\n\n${D.filter(d => d.side !== me.side).map(d => `<other_side>\n${f.sides.length > 2 ? `(Argues for: ${f.sides[d.side]})\n` : ''}${cut(d.open, LONG)}\n</other_side>`).join('\n\n')}`;
// D: [{ side, open, reply }], already in the order the judge sees.
const judge = (rules, f, D) => [rules, `Question: ${f.q}${f.matters ? `\nJudge on: ${f.matters}` : ''}${f.facts ? `\nAbout the user: ${f.facts}` : ''}`,
  ...D.map((s, i) => `<debater number="${i + 1}" side="${f.sides[s.side].replace(/"/g, "'")}">\n${cut(s.open, LONG)}\n</debater>`), ...D.map((s, i) => `<reply number="${i + 1}">\n${s.reply ? cut(s.reply, LONG) : '(It could not answer. Do not count that against its side.)'}\n</reply>`)].join('\n\n');
module.exports = { frame, seat, opening, reply, judge };
