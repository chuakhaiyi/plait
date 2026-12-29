// A used-up plan, said by each program in its own way, always ends as a limit, so that Plait can offer to go on with another AI.
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spent, resetsAt, notice } = require('../src/limits'), acp = require('../src/acp');
const QUOTA = 'Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 47m21s.';

test('the words for a used-up plan are known, and other errors are not taken for one', () => {
  for (const s of [QUOTA, 'RESOURCE_EXHAUSTED (code 429)', "You've hit your monthly spend limit", "You've hit your session limit", "You've hit your limit", "You're out of extra usage", 'Credit balance is too low', "You've hit your usage limit. Upgrade to Plus", 'You exceeded your current quota, please check your plan and billing details.', 'insufficient_quota', 'Insufficient credits', 'Usage limit reached', 'Rate limit exceeded', 'Too many requests']) assert.ok(spent(s), s);
  for (const s of ['', null, 'Context limit reached', 'This conversation is too long for x', 'Concurrent subagent limit reached', 'max_output_tokens limit exceeded', 'Antigravity did not answer.', "The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account.", 'fetch failed', 'limit']) assert.ok(!spent(s), String(s));
});
test('it reads when the plan is free again', () => {
  assert.equal(resetsAt(QUOTA, 0), (47 * 60 + 21) * 1000); assert.equal(resetsAt('Resets in 50m2s.', 0), 3002000); assert.equal(resetsAt('try again in 2 days and 3 hours', 0), 51 * 36e5); assert.equal(resetsAt('Please retry after 1h5m', 0), 65 * 6e4); assert.equal(resetsAt('Resets soon', 0), null); assert.equal(resetsAt('', 0), null);
  assert.equal(notice(`\n⚠ ${QUOTA}\n`), QUOTA); assert.equal(notice(QUOTA), ''); assert.equal(notice('⚠ Back up first.'), '');
});

const talk = async chunks => {
  const child = Object.assign(new EventEmitter(), { errors: '', stderr: new EventEmitter() }); let h, ended;
  const c = acp.acpSession({ label: 'Gemini', spawn: () => child, kill() {}, sessionParams: () => ({}), permit: async () => true, onTurnEnd: (_, out) => { ended = out; },
    rpc: (_, x) => { h = x; return { call: async m => { if (m === 'session/new') return { sessionId: 's' }; if (m === 'session/prompt') { for (const u of chunks) h.note('session/update', { update: typeof u === 'string' ? { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: u } } : u }); return { stopReason: 'end_turn', usage: { inputTokens: 9 } }; } return {}; } }; } });
  let said = ''; const r = await c.turn('hi', { text: t => { said += t; }, tool() {} }); await new Promise(go => setImmediate(go)); return { r, said, ended };
};
test('Gemini and OpenCode: a quota notice in the place of the answer is a limit, and what came before it stays', async () => {
  const a = await talk(['Half of it.', `\n⚠ ${QUOTA}\n`]); assert.equal(a.r.ok, false); assert.equal(a.r.error, QUOTA); assert.ok(Math.abs(a.r.limit.resets - Date.now() - 2841000) < 2000); assert.equal(a.said, 'Half of it.'); assert.equal(a.r.tokens.in, 9); assert.equal(a.ended, true);
  const b = await talk(['⚠ Individual quo', 'ta reached. Resets in 5m.']); assert.equal(b.said, ''); assert.ok(b.r.limit.resets);
});
test('a real answer with a warning sign is shown whole', async () => {
  for (const L of [['⚠ Back up first.', ' Then go on.'], [`⚠ ${QUOTA} `, 'That is what the message means. '.repeat(30)], ['⚠ Careful', { sessionUpdate: 'tool_call', toolCallId: '1', kind: 'read' }, ' done']]) { const { r, said } = await talk(L); assert.equal(r.ok, true); assert.equal(said, L.filter(x => typeof x === 'string').join('')); assert.ok(!r.limit); }
});

const { createStore } = require('../src/store'), { createEngine } = require('../src/engine');
async function engine(over, turn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-limit-')), store = createStore(path.join(dir, 'p.db')), full = { state: 'ready', windows: [{ name: 'Week', left: 50, resets: null }], commands: [], models: [], mcp: [], plugins: [] }, asked = { info: 0, usage: 0 };
  const e = createEngine({ store, root: dir, data: dir, emit() {}, keys: { get: () => '', set() {} }, custom: { isLocal: () => false }, createHub: () => ({ open: () => ({ url: '', token: '', close() {} }), close() {} }), ais: { info: async () => { asked.info++; return structuredClone(full); }, connect: () => ({ turn, close() {}, dead: false }), ...over(asked) } });
  return { e, asked, end() { e.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* still open */ } } };
}
test('every AI: an error that only says it in words becomes a limit, with the time from its plan', async () => {
  const at = Date.now() + 36e5;
  for (const ai of ['claude', 'chatgpt', 'gemini']) {
    const s = await engine(() => ({}), async (_, on) => { on.usage([{ name: 'Week', left: 0, resets: at }]); return { ok: false, error: "You've hit your monthly spend limit" }; });
    await s.e.refresh(); const id = await s.e.send({ ai, text: 'hi' }); for (let i = 0; i < 200 && s.e.state().busy.includes(id); i++) await new Promise(r => setTimeout(r, 10));
    const w = s.e.state().works.find(x => x.id === id); assert.deepEqual([w.limit?.ai, w.limit?.resets, w.error], [ai, at, undefined], ai); s.end();
  }
});
test('Check again reads only the plan, once at a time, and brings back an AI that has room', async () => {
  const s = await engine(asked => ({ usage: async () => { asked.usage++; await new Promise(r => setTimeout(r, 20)); return [{ name: 'Week', left: 80, resets: null }]; } }), async () => ({ ok: false, error: QUOTA }));
  await s.e.refresh(); const n = s.asked.info, id = await s.e.send({ ai: 'gemini', text: 'hi' }); for (let i = 0; i < 200 && s.e.state().busy.includes(id); i++) await new Promise(r => setTimeout(r, 10)); assert.ok(s.e.state().info.gemini.limit);
  await Promise.all([s.e.look('gemini'), s.e.look('gemini')]); const x = s.e.state().info.gemini; assert.deepEqual([s.asked.usage, s.asked.info, x.windows[0].left, x.limit], [1, n, 80, null]); s.end();
});
