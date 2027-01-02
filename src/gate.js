// The tools of the browser, of Windows programs and of servers the user added are many and seldom needed. Their descriptions wait until an AI asks for them.
// Claude and Gemini have a search for tools of their own. Every other AI gets one small tool instead, through which it looks and then uses.
// ChatGPT has a search too, but the first tool it uses brings in all tools of Plait at once (13,800 tokens instead of 7,500, measured 2027-01-02).
const NATIVE = ['claude', 'gemini'], SMALL = 4000; // characters: a few small tools cost less than the way around them
const names = L => [...new Set(L.map(x => x.from))];
const first = (d, n) => { d = String(d || '').replace(/\s+/g, ' ').trim(); return d.length <= n ? d : d.match(new RegExp(`^.{30,${n}}?[.](?= )`))?.[0] || d.slice(0, n) + '…'; };
const kind = s => s?.enum ? s.enum.join('|') : s?.type === 'array' ? `${kind(s.items)}[]` : [s?.type || s?.anyOf?.map(x => x.type).filter(x => x && x !== 'null')].flat().filter(Boolean).join('|') || 'any';
const line = t => { const s = t.inputSchema || {}, must = new Set(s.required || []); return `- ${t.name}(${Object.entries(s.properties || {}).map(([k, v]) => `${k}${must.has(k) ? '' : '?'}: ${kind(v)}`).join(', ')}): ${first(t.description, 160)}`; };
const TOOL = L => ({ name: 'more_tools', description: 'Tools for a browser, Windows programs or other programs the user added. First "look" with from, then "use" one. Never say that you cannot do such work before you have looked.',
  inputSchema: { type: 'object', properties: { do: { type: 'string', enum: ['look', 'use'] }, from: { type: 'string', enum: names(L), description: 'For look: which program' }, tool: { type: 'string', description: 'For use: its name as look gave it. For look: only this one, in full' }, input: { type: 'object', description: 'For use: what that tool needs' } }, required: ['do'] } });

// L: [{ from, name, description, inputSchema }]. Gives what to put in the list of tools.
function gate(ai, L) {
  const bare = L.map(({ from, ...t }) => t);
  return !L.length || NATIVE.includes(ai) || JSON.stringify(bare).length < SMALL ? bare : [TOOL(L)];
}
const gated = (ai, L) => gate(ai, L)[0]?.name === 'more_tools';
// Claude is told which tools it must always see. The rest it finds by itself.
const marked = (ai, all, L) => { if (ai !== 'claude') return all; const late = new Set(L.map(t => t.name)); return all.map(t => late.has(t.name) ? t : { ...t, _meta: { ...t._meta, 'anthropic/alwaysLoad': true } }); };

const low = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
function find(L, name) {
  const q = low(name), hit = q && (L.find(t => t.name === name) || L.find(t => low(t.name) === q)); if (hit) return hit;
  const ends = q ? L.filter(t => low(t.name.split('__').at(-1)) === q) : []; if (ends.length === 1) return ends[0]; // the same name in two programs is not guessed
  throw new Error(ends.length ? `More than one program has "${name}": ${ends.map(t => t.name).join(', ')}.` : `There is no tool "${name || ''}". Use "look" with from: ${names(L).join(', ')}.`);
}
// The text for "look", or { name, input } for "use".
function ask(L, a) {
  if (a.do === 'use') {
    let input = a.input ?? {}; if (typeof input === 'string') try { input = JSON.parse(input || '{}'); } catch { throw new Error('input must be an object.'); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('input must be an object.');
    const t = find(L, a.tool), gap = (t.inputSchema?.required || []).filter(k => input[k] === undefined);
    if (gap.length) throw new Error(`${t.name} also needs ${gap.join(', ')} in input. ${line(t)}`);
    return { name: t.name, input };
  }
  if (a.tool) { const t = find(L, a.tool); return `${t.name}: ${t.description || ''}\n${JSON.stringify(t.inputSchema || {})}`; }
  const from = names(L).find(n => low(n) === low(a.from)); if (!from) return `Say from which program: ${names(L).join(', ')}.`;
  return `Tools of ${from}. A ? means that it may be left out. Run one with do "use", tool and input.\n${L.filter(t => t.from === from).map(line).join('\n')}`;
}
module.exports = { gate, gated, marked, ask };
