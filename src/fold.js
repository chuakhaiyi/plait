// When an AI's own copy of a chat should be put away, so that it goes on from short notes. The notes come from handoff.js, so this needs no AI and works the same for every one.
// Its own program would also shorten a chat by itself, but much later, and with a summary that nobody can look up.
const HOUR = 36e5;
const okMode = v => v === 'auto' || v === 'off' || (typeof v === 'number' && Number.isFinite(v) && v > 0);
// Effective compaction mode for one AI: turning the main switch off turns all AIs off without erasing their knots.
const modeOf = (settings, ai) => {
  const main = settings?.compact ?? 'auto';
  if (main === 'off') return 'off';
  const own = settings?.compactOf?.[ai];
  return okMode(own) ? own : okMode(main) ? main : 'auto';
};
const isClaude = ai => ai === 'claude' || ai === 'claude:light';
// Claude with a ~1M window compacts around 330k (staying under 90% of its own trigger when known); smaller windows and other AIs use half the window, at most 200k.
// After an hour's rest the provider cache is cold and every AI re-reads at full price, so all AIs compact sooner (35%, at most 100k).
function usual(size, rested = false, ai = '', own = 0) {
  if (rested) return Math.round(Math.min(size > 0 ? size * .35 : Infinity, 100000));
  if (isClaude(ai) && size >= 900000) return Math.round(Math.min(size * .5, own > 0 ? Math.min(330000, own * .9) : 330000));
  return Math.round(Math.min(size > 0 ? size * .5 : Infinity, 200000));
}
// Highest useful compaction point: 85% of the window, or just below (95%) the AI's own compaction trigger when known.
function ceiling({ size = 0, auto = 0, own = 0 } = {}) {
  const theirs = own || auto || 0, top = Math.min(size > 0 ? size * .85 : Infinity, theirs > 0 ? theirs * .95 : Infinity);
  return Number.isFinite(top) ? Math.round(top) : Infinity;
}
// base: its instructions and tools. Notes cannot get it below that, so near it there is nothing to gain.
function point(mode, c = {}, rested = false) {
  if (mode === 'off') return 0;
  const { size = 0, base = 0, ai = '', auto = 0, own = 0 } = c, top = ceiling(c), floor = Math.max(base * 1.6, base + 4000);
  const n = typeof mode === 'number' && mode > 0 ? mode : usual(size, rested, ai, own || auto || 0);
  return Math.round(Math.min(top, Math.max(n, floor)));
}
const due = (mode, c, now = Date.now()) => { if (!(c?.used > 0) || (mode === 'auto' && isClaude(c.ai) && !(c.size > 0))) return false; const n = point(mode, c, now - (c.at || now) > HOUR); return n > 0 && c.used >= n; };
// How long the notes may be, in characters: more than for a new AI, because this one was in the middle of the work. Never more than a fifth of what fits.
const room = (notes, size) => Math.round(Math.min(Math.max(notes * 1.5, 24000), size > 0 ? size * 3.5 * .2 : Infinity));
module.exports = { usual, ceiling, point, due, room, modeOf, okMode, HOUR };
