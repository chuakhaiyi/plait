// Threads stay on after their report. This finds the one whose work a new message or task belongs to, so that it goes back there instead of to a new helper.
// It only points. The AI that leads knows the talk, so it decides.
const path = require('node:path'), { terms, STOP, ASK } = require('./vault-read'), { NAME, clip } = require('./lib');
const bag = t => new Set((String(t || '').match(/[\p{L}\p{N}_-]{2,}/gu) || []).filter(x => !STOP.has(x.toLowerCase()) && !ASK.has(x.toLowerCase())).flatMap(terms).filter(x => !STOP.has(x) && !ASK.has(x)));
// What was done says little about what it was done to.
const DOING = new Set('fix review find fault bug build check make add change update write test work code complete new improve'.split(' ').flatMap(terms));
// Finished ones that can go on. A helper the AI's own program started belongs to that program. Threads you put away count too: that only tidies your list, or the AI would open a new one for the same work each time.
const able = w => w.segs.flatMap(s => s.m).filter(m => m.th && m.ref && m.kind !== 'read' && !m.own && !m.live && !m.wait && !m.stopped && !m.error && m.t);
const files = m => [...(m.files || []), ...(m.wrote || [])].map(f => path.basename(String(f))).join(' ');

// Which threads a text is about, best first. A word counts more in a title or file name, and less when the whole chat uses it.
// Long reports share common words with almost any message, so the text must also name what the thread was for: a good part of its title, or one of its files. Checks and ideas want fresh eyes, so they must be named more clearly.
function match(text, L, said = []) {
  const want = bag(String(text).slice(0, 3000)); if (!L.length || want.size < 2) return [];
  const own = L.map(m => ({ m, top: bag(`${m.part} ${files(m)}`), task: bag(String(m.q).slice(0, 6000)), rest: bag(`${String(m.t).slice(0, 12000)} ${(m.say || []).map(x => x.t).join(' ').slice(-6000)}`) })), docs = [...own.map(o => new Set([...o.top, ...o.task, ...o.rest])), ...said.slice(-40).map(bag)];
  const rare = x => Math.log(1 + docs.length / (docs.filter(d => d.has(x)).length || 1)), all = [...want].reduce((n, x) => n + rare(x), 0);
  // A word you use all the time in this chat names nothing.
  const low = String(text).toLowerCase(), talk = docs.slice(own.length), worn = x => { const n = talk.filter(d => d.has(x)).length; return n > 3 && n > talk.length * .12; };
  return own.map(o => { let v = 0, hits = 0, names = 0, named = files(o.m).split(' ').some(f => f.length > 4 && low.includes(f.toLowerCase())) ? 1 : 0; const title = new Set([...bag(o.m.part)].filter(x => !DOING.has(x))), whole = [...title].reduce((n, x) => n + rare(x), 0) || 1; for (const x of want) { const k = o.top.has(x) ? 1 : o.task.has(x) ? .5 : o.rest.has(x) ? .3 : 0; if (!k) continue; hits++; if (title.has(x) && !worn(x)) { named += rare(x) / whole; names++; } v += k * rare(x); } return { m: o.m, v: v / all, hits, names, named }; })
    .filter(x => x.hits >= 2 && x.named >= .33 && (x.names > 1 || !['check', 'ideas'].includes(x.m.kind)) && x.v >= .16).sort((a, b) => b.v - a.v).filter((x, i, S) => x.v >= S[0].v * .8).slice(0, 2).map(x => x.m);
}
// The same task under the same name, or the same files. Fresh eyes are the point of a check or of ideas, so those never go back by themselves.
function same(t, L) {
  if (['check', 'ideas'].includes(t.kind)) return null; const a = bag(t.title), low = f => String(f).toLowerCase().replaceAll('\\', '/');
  return L.findLast(m => { if (m.kind !== t.kind) return false; const b = bag(m.part), both = [...a].filter(x => b.has(x)).length; return (both >= 2 && both / Math.max(a.size, b.size) >= .8) || (t.files.length > 0 && m.files?.length > 0 && t.files.every(f => m.files.some(x => low(x) === low(f)))); }) || null;
}
// New parts that look like work a thread did before. The lead is asked once to think of those first. Not for checks and ideas, which want fresh eyes.
const before = (tasks, L) => tasks.filter(t => !t.thread && !['check', 'ideas'].includes(t.kind)).map(t => ({ t, m: match(`${t.title}\n${t.brief}`, L.filter(m => !['check', 'ideas'].includes(m.kind)))[0] })).filter(x => x.m);
// What the lead adds, or nothing when it only says the message again.
const adds = (more, text) => { const a = [...bag(more)], b = bag(text); return a.length && a.filter(x => b.has(x)).length / a.length < .55 ? String(more).trim() : ''; };
const note = L => L.length ? `(Plait: ${L.map(m => `the thread "${clip(m.part || '', 70)}" (id ${m.ref}, ${NAME[m.ai]})`).join(' and ')} did work this seems to be about. If the message belongs to that work, the user wants that thread to answer, also when you know the answer: call pass_on with its id as your first step and write nothing. Use run_agents with its id instead when you need the result for something larger. Do not open a new thread for it. If the message is about something else, ignore this.)` : '';
module.exports = { able, match, same, before, adds, note, bag };
