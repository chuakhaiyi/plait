// Plait Delegation: the one place that decides who gets a piece of work, whatever sends it: threads, jobs, readers of long files, reviews, debates, a role that is taken over, automations.
// route.js holds the rules and knows nothing of the app. This part gives them what is true right now, and keeps what each piece of work taught.
// Four steps: go by the kind of work, start on the cheapest model that does such work well, learn from proof rather than claims, and go to a stronger model only when the model was the problem.
// What a user says or names comes before all of it, and so does the order of AIs in Settings when the AI of a chat itself has run out.
const route = require('./route');
const TRIES = 4; // for one piece of work, all AIs together
/* store: keeps the results. pool(ais): what route.pick needs to know of each. model(ai, level, kind): the id. ready(ai). open(): false once Plait closes. */
function createDelegation({ store, pool, model, ready, open = () => true }) {
  const rows = () => store.get('routes', []), known = k => route.KINDS[k] ? k : 'write'; // a job out of a backup may name a kind nobody knows
  // ais: who may do it. Whoever calls this has settled that the user agreed to them.
  const pick = ({ kind, level = '', ais, lead, taken }) => ais.length ? route.pick({ kind: known(kind), level, can: pool(ais), lead, taken, rows: rows() }) : null;
  const level = (kind, ai, asked = '') => route.levelFor(rows(), known(kind), ai, asked, l => model(ai, l, known(kind)) || '');
  // The best first. Those a kind of work does not suit come last, but stay.
  function rank(kind, ais, lead) { const left = [...ais], out = []; while (left.length) { const { ai } = pick({ kind, ais: left, lead }); out.push(ai); left.splice(left.indexOf(ai), 1); } return out; }
  // v: what route.verdict gives, or { ok, why } from better proof, such as a check, a review or quotes that were compared with the text.
  function learn({ kind, level: l, ai, use, tokens: t }, v) {
    if (!open() || !route.KINDS[kind] || !ai) return; l ||= 'standard';
    store.set('routes', [...rows(), { k: kind, l, a: ai, m: use || model(ai, l, kind) || '', at: Date.now(), ...(t && { t: (t.in || 0) - (t.cached || 0) * .9 + (t.out || 0) * 5 }), ...v }].slice(-route.MOST));
  }
  // Who goes on after a failure, or null. tries: [{ ai, limit, late }], oldest first. Another AI comes first. The same one gets a second try, on a stronger model if its model was the problem, which level() knows from what was learned.
  function next({ kind, asked = '', ais, tries, lead }) {
    if (tries.length >= TRIES) return null; const last = tries.at(-1), more = ais.filter(a => ready(a) && !tries.some(t => t.ai === a)); if (more.length) return pick({ kind, level: asked, ais: more, lead });
    const ai = tries[0].ai; return tries.length < 2 && !last.limit && !last.late && ready(ai) ? { ai, level: level(kind, ai, asked) } : null;
  }
  return { pick, level, rank, learn, next, verdict: route.verdict, kind: (k, text) => route.KINDS[k] ? k : route.guess(String(text || '').slice(0, 400)) };
}
module.exports = { createDelegation, TRIES };
