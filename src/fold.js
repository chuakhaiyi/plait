// When an AI's own copy of a chat should be put away, so that it goes on from short notes. The notes come from handoff.js, so this needs no AI and works the same for every one.
// Its own program would also shorten a chat by itself, but much later, and with a summary that nobody can look up.
const HOUR = 36e5;
// Half of what fits, and at most 200,000 tokens: long before an AI starts to overlook things, and before each step costs a lot. After an hour's rest the company has forgotten
// the chat too and reads all of it at full price, so then it pays much sooner.
const usual = (size, rested) => Math.round(Math.min(size > 0 ? size * (rested ? .35 : .5) : Infinity, rested ? 100000 : 200000));
// base: its instructions and tools. Notes cannot get it below that, so near it there is nothing to gain.
function point(mode, { size = 0, base = 0 }, rested = false) {
  if (mode === 'off') return 0; const top = size > 0 ? size * .85 : Infinity, floor = Math.max(base * 1.6, base + 4000);
  const n = typeof mode === 'number' && mode > 0 ? mode : usual(size, rested); return Math.round(Math.min(top, Math.max(n, floor)));
}
const due = (mode, c, now = Date.now()) => { if (!(c?.used > 0)) return false; const n = point(mode, c, now - (c.at || now) > HOUR); return n > 0 && c.used >= n; };
// How long the notes may be, in characters: more than for a new AI, because this one was in the middle of the work. Never more than a fifth of what fits.
const room = (notes, size) => Math.round(Math.min(Math.max(notes * 1.5, 24000), size > 0 ? size * 3.5 * .2 : Infinity));
module.exports = { usual, point, due, room, HOUR };
