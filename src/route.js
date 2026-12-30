// The rules of Plait Delegation, see delegate.js. Which AI, and how strong a model, does a part of a task. The idea of going by the kind of work, starting on the cheapest that passes and learning from results
// comes from Advanced Delegation for Hermes Agent by Nous Research (MIT licence). Here the choice is also between companies, and between plans that run out.
const LEVELS = ['light', 'standard', 'heavy'];
// what: what the lead is told. level: where such work starts. mix: other heads are the point, so the parts go to different AIs. top: the strongest it may go up to. web: it must be able to search. middle: when the usual model is a company's strongest, the one below it does.
const KINDS = {
  find: { what: 'sources, facts, looking things up', level: 'standard', web: true, mix: true, middle: true },
  ideas: { what: 'ideas, options, names, plans', level: 'standard', mix: true, middle: true },
  check: { what: 'reviewing, fact-checking, finding faults', level: 'standard', mix: true },
  write: { what: 'texts', level: 'standard', middle: true },
  read: { what: 'going through long or many files or pages, when their facts are enough', level: 'light', top: 'standard', mix: true, middle: true },
  code: { what: 'code and fixes', level: 'standard' },
  hard: { what: 'design, hard bugs, subtle reasoning', level: 'heavy' },
  bulk: { what: 'many small steps, sorting, formatting', level: 'light' },
};
const MOST = 400, up = l => LEVELS[Math.min(2, LEVELS.indexOf(l) + 1)], down = l => LEVELS[Math.max(0, LEVELS.indexOf(l) - 1)];

/* rows: what happened before, oldest first: { k: kind, l: level, a: AI, m: model, ok, why, t: tokens }. why, when it failed: 'model' (it was not up to it), 'brief', or 'env' (a limit, the network, stopped).
   Only 'model' says anything about the model. The others would make Plait pay more for nothing. */
function levelFor(rows, kind, ai, asked, model = () => '') {
  let l = LEVELS.includes(asked) ? asked : KINDS[kind].level; const top = LEVELS.indexOf(KINDS[kind].top || 'heavy'), mine = rows.filter(r => r.k === kind && r.a === ai);
  // One failure does not count for ever: after eight good ones on stronger models, the smaller one gets another chance.
  const old = r => !r.ok && mine.slice(mine.indexOf(r) + 1).filter(q => q.ok && LEVELS.indexOf(q.l) > LEVELS.indexOf(r.l)).length >= 8;
  const of = x => mine.filter(r => r.l === x && r.why !== 'env' && r.why !== 'brief' && (r.ok || r.m === model(x, kind)) && !old(r)).slice(-10);
  // Four good ones in a row, and nothing against the smaller model: then that is tried. Never for work that starts on the strongest.
  if (!asked && l === 'standard' && KINDS[kind].level !== 'heavy') { const L = of(l), low = of(down(l)); if (L.length >= 4 && L.slice(-4).every(r => r.ok) && !low.some(r => !r.ok)) l = down(l); }
  // Failed there last time: one step up, until it has passed there again.
  for (let n = 0; n < 2; n++) { const last = of(l).at(-1); if (last && !last.ok && LEVELS.indexOf(l) < top) l = up(l); }
  return l;
}
/* can: the AIs there are: { ai, left: percent of the plan or undefined, web, pays: it costs money per use, model(level) }. lead: who asks. taken: how many parts each already got in this batch. */
function pick({ kind, level, can, lead, taken = {}, rows = [] }) {
  const K = KINDS[kind], fit = can.filter(c => !K.web || c.web), L = fit.length ? fit : can, per = a => { const x = rows.filter(r => r.k === kind && r.a === a && r.ok && r.t).slice(-12); return x.length ? x.reduce((n, r) => n + r.t, 0) / x.length : 0; }, usual = L.map(c => per(c.ai)).filter(Boolean).sort((a, b) => a - b)[0];
  const score = c => {
    const had = rows.filter(r => r.k === kind && r.a === c.ai && r.why !== 'env' && r.why !== 'brief').slice(-12), good = (had.filter(r => r.ok).length + 3) / (had.length + 3.6), n = taken[c.ai] || 0, cost = per(c.ai);
    const plan = c.left === undefined ? 1 : c.left < 5 ? .15 : c.left < 15 ? .5 : .85 + c.left / 667;
    return good * plan * (c.pays ? .5 : 1) * (K.mix ? .5 : .82) ** n * (K.mix && c.ai === lead && L.length > 1 ? .8 : c.ai === lead ? 1.12 : 1) * (usual && cost ? (usual / cost) ** .2 : 1);
  };
  const best = L.map((c, i) => ({ c, i, v: score(c) })).sort((a, b) => b.v - a.v || a.i - b.i)[0].c; return { ai: best.ai, level: levelFor(rows, kind, best.ai, level, best.model) };
}
// What a finished part tells about the one who did it.
function verdict({ report = '', error = '', limit, stopped }) {
  if (stopped || limit) return { ok: false, why: 'env' }; if (error) return { ok: false, why: /without a report|empty|refused every model|too long for/i.test(error) ? 'model' : 'env' };
  const end = report.trim().split('\n').slice(-6).join('\n'); return /\bBLOCKED\b/.test(end) ? { ok: false, why: 'brief' } : { ok: true };
}
const { says, english } = require('./words');
const guess = t => guess1(t) || (!english(t) && ['find', 'check', 'ideas', 'code'].find(k => says(k, t))) || 'write';
const guess1 = t => /\b(sources?|papers?|research|look up|find out|facts?|literature|search)\b/i.test(t) ? 'find' : /\b(ideas?|brainstorm|options|names?|concepts?)\b/i.test(t) ? 'ideas' : /\b(review|check|verify|critique|audit|proofread)\b/i.test(t) ? 'check' : /\b(code|bug|function|implement|refactor|tests?|\w+\.(js|ts|py|css|html))\b/i.test(t) ? 'code' : '';
module.exports = { KINDS, LEVELS, MOST, pick, levelFor, verdict, guess, up };
