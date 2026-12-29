// Shared ACP v1 session core: views, permission gating, steering, and the unapproved edit/execute kill-switch.
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events');
const acp = require('../src/acp'), opencode = require('../src/opencode'), { nearby } = require('../src/ais');

function fake(cfg = {}, during = async () => {}) {
  const calls = [], child = Object.assign(new EventEmitter(), { errors: '', stderr: new EventEmitter() });
  let h, killed = 0;
  const conn = acp.acpSession({
    label: 'TestACP',
    spawn: () => child,
    kill: () => { killed++; },
    rpc: (_, x) => {
      h = x;
      return {
        call: async (m, p) => {
          calls.push([m, p]);
          if (m === 'session/new') return { sessionId: 's1' };
          if (m === 'session/resume') return { sessionId: p.sessionId };
          if (m === 'session/prompt') {
            await during(h, p);
            return { stopReason: 'end_turn', usage: { inputTokens: 10, cachedReadTokens: 4, outputTokens: 3 } };
          }
          return {};
        },
      };
    },
    sessionParams: () => ({ cwd: 'C:\\work', mcpServers: acp.acpMcp(cfg.hub) }),
    configure: async () => 'test-model',
    permit: async () => true,
    ...cfg,
  });
  return { conn, calls, child, killed: () => killed, handlers: () => h };
}

const up = (h, u) => h.note('session/update', { update: u });
const req = (h, toolCall, options = [{ optionId: 'once', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }]) =>
  h.request('session/request_permission', { toolCall, options });

test('src/opencode.js re-exports steps, view, and acpView from src/acp.js', () => {
  assert.equal(opencode.steps, acp.steps);
  assert.equal(opencode.view, acp.view);
  assert.equal(opencode.acpView, acp.acpView);
});

test('acpView separates thoughts across tool calls and parses valid plan steps', () => {
  const thoughts = [], plans = [];
  const show = acp.acpView({ think: t => thoughts.push(t), plan: p => plans.push(p) });
  show({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'First' } });
  show({ sessionUpdate: 'tool_call', toolCallId: 't1' });
  show({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'Second' } });
  show({ sessionUpdate: 'plan', entries: [{ content: 'Read', status: 'completed' }, { content: 'Write', status: 'in_progress' }, { content: '', status: 'pending' }] });
  assert.deepEqual(thoughts, ['First', '\n\nSecond']);
  assert.deepEqual(plans, [[{ t: 'Read', state: 'done' }, { t: 'Write', state: 'now' }]]);
  assert.deepEqual(acp.acpMcp({ url: 'http://127.0.0.1/mcp', token: 'tok' }), [{ type: 'http', name: 'plait', url: 'http://127.0.0.1/mcp', headers: [{ name: 'Authorization', value: 'Bearer tok' }] }]);
  assert.deepEqual(acp.acpMcp(null), []);
});

test('acpSession permission gating handles allow_once, reject_once, allow_always fallback, and cancellation', async () => {
  const outcomes = [];
  const strict = fake({ allowAlways: false, permit: async p => p.toolCall.toolCallId !== 'deny' }, async h => {
    outcomes.push((await req(h, { toolCallId: 'ok', kind: 'edit' })).outcome);
    outcomes.push((await req(h, { toolCallId: 'deny', kind: 'edit' })).outcome);
    outcomes.push((await req(h, { toolCallId: 'onlyAlways', kind: 'edit' }, [{ optionId: 'always', kind: 'allow_always' }])).outcome);
  });
  await strict.conn.turn('go', { text() {} });
  assert.deepEqual(outcomes, [
    { outcome: 'selected', optionId: 'once' },
    { outcome: 'selected', optionId: 'no' },
    { outcome: 'cancelled' },
  ]);

  let fallback;
  const loose = fake({ allowAlways: true, permit: async () => true }, async h => {
    fallback = (await req(h, { toolCallId: 'onlyAlways', kind: 'edit' }, [{ optionId: 'always', kind: 'allow_always' }])).outcome;
  });
  await loose.conn.turn('go', { text() {} });
  assert.deepEqual(fallback, { outcome: 'selected', optionId: 'always' });
});

test('acpSession strictGuard kills unapproved edit and execute completions, allows approved ones, and stays off when disabled', async () => {
  // Unapproved execute after in_progress -> killed
  const x = fake({ strictGuard: true }, async h => {
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e1', status: 'in_progress', kind: 'execute' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e1', status: 'completed' });
  });
  const rx = await x.conn.turn('hi', { text() {} });
  assert.equal(rx.ok, false);
  assert.match(rx.error, /without asking/);
  assert.equal(x.killed(), 1);

  // Unapproved edit sent straight as completed (no in_progress) -> still killed
  const y = fake({ strictGuard: true }, async h => {
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e2', status: 'completed', kind: 'edit' });
  });
  const ry = await y.conn.turn('hi', { text() {} });
  assert.equal(ry.ok, false);
  assert.match(ry.error, /without asking/);
  assert.equal(y.killed(), 1);

  // Approved edit -> succeeds
  const z = fake({ strictGuard: true, permit: async () => true }, async h => {
    await req(h, { toolCallId: 'e3', kind: 'edit' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e3', status: 'in_progress', kind: 'edit' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e3', status: 'completed' });
    up(h, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'ok' } });
  });
  const rz = await z.conn.turn('hi', { text() {} });
  assert.equal(rz.ok, true);
  assert.equal(z.killed(), 0);

  // strictGuard: false -> unapproved edit does not kill
  const off = fake({ strictGuard: false }, async h => {
    up(h, { sessionUpdate: 'tool_call', toolCallId: 'e4', kind: 'edit', title: 'edit' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e4', status: 'completed' });
  });
  const roff = await off.conn.turn('hi', { text() {} });
  assert.equal(roff.ok, true);
  assert.equal(off.killed(), 0);

  // Unapproved edit sent as completed tool_call directly -> killed
  const tc = fake({ strictGuard: true }, async h => {
    up(h, { sessionUpdate: 'tool_call', toolCallId: 'e5', status: 'completed', kind: 'edit' });
  });
  const rtc = await tc.conn.turn('hi', { text() {} });
  assert.equal(rtc.ok, false);
  assert.match(rtc.error, /without asking/);
  assert.equal(tc.killed(), 1);

  // Helper-tagged unapproved execute cannot bypass strictGuard -> killed
  const hk = fake({ strictGuard: true, helpers: () => ({ got() {}, mine: () => true, has: () => true, close() {} }) }, async h => {
    up(h, { sessionUpdate: 'tool_call', toolCallId: 'e6', status: 'in_progress', kind: 'execute', title: 'task' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'e6', status: 'completed' });
  });
  const rhk = await hk.conn.turn('hi', { text() {} });
  assert.equal(rhk.ok, false);
  assert.equal(hk.killed(), 1);

  // Approved read with same toolCallId cannot authorize edit; nor can prior-turn approval carry over
  const reuse = fake({ strictGuard: true, permit: async () => true }, async h => {
    await req(h, { toolCallId: 'same', kind: 'read' });
    up(h, { sessionUpdate: 'tool_call_update', toolCallId: 'same', status: 'completed', kind: 'edit' });
  });
  const rreuse = await reuse.conn.turn('hi', { text() {} });
  assert.equal(rreuse.ok, false);
  assert.equal(reuse.killed(), 1);

  let turnNo = 0;
  const across = fake({ strictGuard: true, permit: async () => true }, async h => {
    turnNo++;
    if (turnNo === 1) {
      await req(h, { toolCallId: 't1', kind: 'edit' });
      up(h, { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed', kind: 'edit' });
    } else {
      up(h, { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed', kind: 'edit' });
    }
  });
  assert.equal((await across.conn.turn('first', { text() {} })).ok, true);
  const r2 = await across.conn.turn('second', { text() {} });
  assert.equal(r2.ok, false);
  assert.equal(across.killed(), 1);
});

test('acpSession handles rejecting onError without hanging, and nearby blocks trailing-dot local hosts', async () => {
  const boom = fake({
    onError: async () => { throw new Error('usage check failed'); },
  }, async () => { throw new Error('quota exhausted'); });
  const r = await boom.conn.turn('hi', { text() {} });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'quota exhausted');
  assert.equal(boom.killed(), 1);

  for (const url of ['http://localhost./', 'http://printer.local./', 'http://127.0.0.1./', 'http://internal.lan./a']) {
    assert.equal(nearby({ url }), true, url);
  }
  for (const url of ['https://example.com/', 'https://example.com./docs']) {
    assert.equal(nearby({ url }), false, url);
  }
});

test('acpSession supports steering and accumulates tokens across concurrent prompts', async () => {
  const releases = [];
  let n = 0;
  const x = fake({ canSteer: true, hold: 6000, patient: true }, async () => {
    n++;
    await new Promise(r => releases.push(r));
  });
  assert.equal(x.conn.hold, 6000);
  assert.equal(x.conn.patient, true);
  const p = x.conn.turn('first', { text() {} });
  while (releases.length < 1) await new Promise(r => setTimeout(r, 5));
  let heard = false;
  assert.equal(await x.conn.steer('second', () => { heard = true; }), true);
  assert.equal(heard, true);
  while (releases.length < 2) await new Promise(r => setTimeout(r, 5));
  releases[0]();
  await new Promise(r => setTimeout(r, 10));
  releases[1]();
  const r = await p;
  assert.equal(r.ok, true);
  assert.equal(n, 2);
  assert.deepEqual(r.tokens, { in: 28, cached: 8, out: 6 });
});
