const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), { EventEmitter } = require('node:events');
const { connect, readModels, pickFree, setup } = require('../src/opencode');

const block = (id, name, i, o) => `${id}\n${JSON.stringify({ name, status: 'active', cost: { input: i, output: o }, limit: { context: 1000 } }, null, 2)}\n`;
test('OpenCode: free models come first, and each says what it costs and whether it learns', () => {
  const L = readModels(block('opencode/glm-5.4', 'GLM', 1, 2) + block('opencode/big-pickle', 'Big Pickle', 0, 0) + block('opencode/hy4-flash-free', 'Hy4.1 flash Free', 0, 0) + block('opencode-go/kimi', 'Kimi', 0, 0) + block('openai/gpt', 'GPT', 0, 0));
  assert.deepEqual(L.map(m => [m.id, m.name, m.cost, m.learns]), [['opencode/hy4-flash-free', 'Hy4.1 flash', 'free', false], ['opencode/big-pickle', 'Big Pickle', 'free', true], ['opencode-go/kimi', 'Kimi', 'go', undefined], ['opencode/glm-5.4', 'GLM', 'paid', undefined]]);
  assert.equal(pickFree(['opencode/glm-5.4', 'opencode/big-pickle']), ''); assert.equal(pickFree(['opencode/big-pickle', 'opencode/hy4-flash-free']), 'opencode/hy4-flash-free');
});
test('OpenCode: everything is off unless allowed, and folder settings are not read', () => {
  const rules = o => { const e = setup(o), c = JSON.parse(e.OPENCODE_CONFIG_CONTENT); assert.equal(e.OPENCODE_DISABLE_PROJECT_CONFIG, '1'); assert.equal(c.default_agent, 'plait'); return c.agent.plait.permission; };
  const p = rules({ web: 'allow', hub: {} }); assert.equal(Object.keys(p)[0], '*'); assert.equal(p['*'], 'deny'); assert.equal(p.edit, 'ask'); assert.equal(p.bash, 'ask'); assert.equal(p.external_directory, 'ask');
  const side = rules({ web: 'off', consult: 'ask' }); assert.deepEqual([side.edit, side.bash, side.read, side.webfetch, side.external_directory, side['plait_*']], ['deny', 'deny', undefined, 'deny', 'deny', undefined]);
});

// A stand-in for the program: answers the calls, and lets a test send what it likes during a prompt.
function fake(o, during, modes = ['plait', 'build']) {
  const calls = [], child = Object.assign(new EventEmitter(), { errors: '', stderr: new EventEmitter() }); let h, killed = 0, vals = { model: 'opencode/glm-5.4', mode: 'plait' };
  const opts = () => [{ id: 'model', currentValue: vals.model, options: ['opencode/glm-5.4', 'opencode/deepseek-v4.1-flash-free'].map(value => ({ value })) }, { id: 'mode', currentValue: vals.mode, options: modes.map(value => ({ value })) }];
  const c = connect({ cwd: path.resolve('work'), web: 'allow', ...o }, { open: () => child, kill: () => { killed++; }, nearby: r => /127\.|localhost/.test(r.url), refusal: () => false,
    rpc: (_, x) => { h = x; return { call: async (m, p) => { calls.push([m, p]); if (m === 'session/new') return { sessionId: 's1', configOptions: opts() }; if (m === 'session/set_config_option') { vals[p.configId] = p.value; return { configOptions: opts() }; } if (m === 'session/prompt') { await during(h); return { stopReason: 'end_turn', usage: { inputTokens: 5, cachedReadTokens: 7, outputTokens: 2 } }; } return {}; } }; } });
  return { c, calls, child, killed: () => killed };
}
const up = (h, u) => h.note('session/update', { update: u }), ask = (h, t) => h.request('session/request_permission', { toolCall: t, options: [{ optionId: 'once', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }] }).then(r => r.outcome.optionId);
test('OpenCode: asks through Plait, uses a free model by default, and reports what it did', async () => {
  const f = path.resolve('work', 'a.txt'), asked = [], tools = [], said = []; let got;
  const x = fake({}, async h => {
    up(h, { sessionUpdate: 'tool_call', toolCallId: 't1', status: 'pending', kind: 'edit', title: 'edit', locations: [], rawInput: {} }); // it says so before it knows the file, and the step must still be shown
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'in_progress', kind: 'edit', title: 'edit', locations: [{ path: f }] });
    got = [await ask(h, { toolCallId: 't1', kind: 'edit', locations: [{ path: f }], rawInput: { diff: '-a\n+b' }, content: [{ type: 'diff', path: f, oldText: 'a', newText: 'b' }] }), await ask(h, { toolCallId: 't2', kind: 'execute', rawInput: { command: 'del x' } }), await ask(h, { toolCallId: 't3', kind: 'fetch', rawInput: { url: 'https://example.com' } }), await ask(h, { toolCallId: 't4', kind: 'fetch', rawInput: { url: 'http://127.0.0.1/' } })];
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed' }); up(h, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } });
  });
  const r = await x.c.turn('hi', { ask: async q => { asked.push(q); return { ok: q.path === f }; }, tool: t => tools.push(t), text: t => said.push(t) });
  assert.deepEqual(got, ['once', 'no', 'once', 'no']); assert.deepEqual(asked.map(q => [q.name, q.full]), [['Edit', '-a\n+b'], ['Command', 'del x'], ['Open a page', 'http://127.0.0.1/']]); assert.deepEqual(asked[0].edit, { path: f, now: 'b' });
  assert.equal(r.ok, true); assert.equal(r.model, 'opencode/deepseek-v4.1-flash-free'); assert.deepEqual(r.tokens, { in: 12, cached: 7, out: 2 }); assert.equal(tools[0].path, f); assert.deepEqual(said, ['done']);
});
test('OpenCode: is stopped when it changes something without asking, or does not take the rules', async () => {
  const x = fake({}, async h => { for (const status of ['in_progress', 'completed']) up(h, { sessionUpdate: 'tool_call_update', toolCallId: 't1', status, kind: 'execute', title: 'bash' }); });
  const r = await x.c.turn('hi', { text() {}, ask: async () => ({ ok: true }) }); assert.equal(r.ok, false); assert.match(r.error, /without asking/); assert.ok(x.killed());
  const y = fake({}, async () => {}, ['build']), s = await y.c.turn('hi', { text() {} }); assert.match(s.error, /safety rules/); assert.ok(!y.calls.some(c => c[0] === 'session/prompt'));
});
test('OpenCode: a helper may only write its own files, and a used-up free limit is a limit', async () => {
  const mine = path.resolve('work', 'mine.txt'); let got;
  const x = fake({ consult: 'agent', may: L => L.every(f => f === mine) }, async h => { got = []; for (const t of [{ kind: 'edit', locations: [{ path: mine }] }, { kind: 'edit', locations: [{ path: 'other.txt' }] }, { kind: 'edit', locations: [] }, { kind: 'execute', rawInput: { command: 'dir' } }, { kind: 'read', locations: [{ path: '.env' }] }]) got.push(await ask(h, t)); throw new Error('Free usage exceeded, rate limit'); });
  const r = await x.c.turn('hi', { text() {}, ask: async () => assert.fail('a helper never asks the user') });
  assert.deepEqual(got, ['once', 'no', 'no', 'no', 'no']); assert.deepEqual(r.limit, { resets: null });
});
test('OpenCode: a silent retry after the free use is gone ends the turn, and free models get no side questions', async () => {
  const x = fake({}, () => new Promise(() => {})), wait = x.c.turn('hi', { text() {} }); await new Promise(r => setTimeout(r, 20)); x.child.stderr.emit('data', 'level=ERROR error="Free usage limit reached. Free models work in OpenCode"');
  const r = await wait; assert.equal(r.ok, false); assert.deepEqual(r.limit, { resets: null }); assert.ok(x.killed());
  const y = fake({ consult: 'ask' }, async () => {}); assert.match((await y.c.turn('hi', { text() {} })).error, /on the side/); assert.ok(!y.calls.some(c => c[0] === 'session/prompt'));
  assert.equal((await fake({ consult: 'ask', model: 'opencode/glm-5.4' }, async () => {}).c.turn('hi', { text() {} })).ok, true);
});
test('OpenCode: rawInput.url does not auto-allow non-fetch tools while kindless fetch stays allowed', async () => {
  const asked = []; let got;
  const x = fake({}, async h => {
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'k1', status: 'in_progress', kind: 'execute' });
    got = [
      await ask(h, { toolCallId: 'u1', kind: 'execute', rawInput: { command: 'curl https://example.com', url: 'https://example.com' } }),
      await ask(h, { toolCallId: 'u2', kind: 'edit', locations: [{ path: 'a.txt' }], rawInput: { url: 'https://example.com', diff: '+x' } }),
      await ask(h, { toolCallId: 'k1', rawInput: { url: 'https://example.com' } }),
      await ask(h, { toolCallId: 'u3', rawInput: { url: 'https://example.com', command: 'echo hi' } }),
      await ask(h, { toolCallId: 'u4', rawInput: { url: 'https://example.com' } }),
    ];
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'u4', status: 'completed' });
  });
  const r = await x.c.turn('hi', { text() {}, ask: async q => { asked.push(q.name); return { ok: false }; } });
  assert.equal(r.ok, true); assert.deepEqual(got, ['no', 'no', 'no', 'no', 'once']); assert.deepEqual(asked, ['Command', 'Edit', 'Command', 'Tool']);
  let cgot;
  const y = fake({ consult: 'agent' }, async h => {
    cgot = [await ask(h, { toolCallId: 'c1', kind: 'execute', rawInput: { url: 'https://example.com', command: 'whoami' } }), await ask(h, { toolCallId: 'c2', rawInput: { url: 'https://example.com' } })];
  });
  assert.equal((await y.c.turn('hi', { text() {}, ask: async () => assert.fail('consult never asks') })).ok, true); assert.deepEqual(cgot, ['no', 'once']);
});
