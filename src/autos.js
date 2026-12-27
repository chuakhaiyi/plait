// Automations: work that Plait starts by itself. Each has a time and up to six steps, and every step has its own AI.
const { clip } = require('./lib'), { cleanWhen, nextRun, sayWhen } = require('../ui/when');
const MOST = 50, STEPS = 6;
const okId = x => typeof x === 'string' && /^\w[\w-]{0,60}$/.test(x);

// Checks what the page, an AI or a backup gives. Permissions are never taken from it.
function clean(x) {
  const steps = (Array.isArray(x.steps) ? x.steps : []).map(s => ({ ai: s?.ai, text: String(s?.text || '').trim().slice(0, 6000) }));
  if (!steps.length || steps.some(s => !s.text)) throw new Error('Say what each step should do.');
  if (steps.length > STEPS) throw new Error(`Use at most ${STEPS} steps.`);
  if (steps.some(s => !okId(s.ai))) throw new Error('Choose an AI for each step.');
  return { name: clip(String(x.name || '') || steps[0].text, 80).replace(/\.$/, ''), sp: typeof x.sp === 'string' ? x.sp : '', when: cleanWhen(x.when), steps };
}
// From a backup they come back turned off, because they act without being asked.
const fromBackup = L => (Array.isArray(L) ? L : []).slice(0, MOST).flatMap(a => { try { return okId(a.id) ? [{ id: a.id, ...clean(a), on: false, next: null }] : []; } catch { return []; } });
module.exports = { MOST, clean, okId, fromBackup, nextRun, sayWhen };
