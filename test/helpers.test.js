// Helpers that an AI program starts by itself. The events have the shape of real recordings, shortened.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const H = require('../src/helpers');
const book = () => { const L = []; return { L, on: { helper: (id, x) => L.push([id, Object.keys(x)[0], Object.values(x)[0]]) }, kinds: () => L.map(x => `${x[0]}:${x[1]}`), of: k => L.filter(x => x[1] === k).map(x => x[2]) }; };
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'plait-helpers-')), line = (name, i) => ({ name, detail: i.file_path || i.command || '', path: name === 'Write' ? i.file_path : undefined });
const use = (id, name, input, up) => ({ type: 'assistant', parent_tool_use_id: up || null, message: { content: [{ type: 'tool_use', id, name, input }] } }), back = (id, r, x = {}) => ({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok', ...x }] }, tool_use_result: r });

test('Claude: a helper opens, works and reports', () => {
  const b = book(), c = H.claudeHelpers(line); c.turn(b.on);
  c.got(use('a', 'Agent', { description: 'Count files', prompt: 'Count them.' })); c.got({ type: 'system', subtype: 'task_started', task_id: 't1', tool_use_id: 'a', description: 'Count files', task_type: 'local_agent', is_backgrounded: false });
  assert.equal(c.task('a'), 't1'); assert.equal(c.out(), 1);
  c.got(use('x', 'Bash', { command: 'ls' }, 'a')); c.got(use('y', 'Write', { file_path: 'out.md' }, 'a')); c.got(back('a', { status: 'completed', content: [{ type: 'text', text: 'Four files.' }] }));
  assert.deepEqual(b.kinds(), ['a:open', 'a:tool', 'a:tool', 'a:end']); assert.equal(b.of('open')[0].title, 'Count files'); assert.equal(b.of('open')[0].stop, true); assert.equal(b.of('tool')[1].path, 'out.md'); assert.deepEqual(b.of('end')[0], { ok: true, report: 'Four files.', error: '' }); assert.equal(c.out(), 0);
});
test('Claude: one in the background outlives its call, and can be stopped', () => {
  const b = book(), c = H.claudeHelpers(line); c.turn(b.on);
  for (const id of ['a', 'b']) { c.got(use(id, 'Agent', { description: id, prompt: 'x' })); c.got({ type: 'system', subtype: 'task_started', task_id: 't' + id, tool_use_id: id, description: id, task_type: 'local_agent', is_backgrounded: true }); c.got(back(id, { isAsync: true, status: 'async_launched' })); }
  assert.equal(c.out(), 2, 'its call has returned, but it works on');
  c.got({ type: 'system', subtype: 'task_notification', task_id: 'ta', tool_use_id: 'a', status: 'completed', summary: 'Done a.' }); c.got({ type: 'system', subtype: 'task_notification', task_id: 'tb', tool_use_id: 'b', status: 'stopped', summary: 'x' });
  assert.deepEqual(b.of('end'), [{ ok: true, report: 'Done a.', error: '' }, { ok: false, report: '', error: 'Stopped.' }]); assert.equal(c.out(), 0);
});
test('Claude: other tools, strange events and unknown helpers are left alone', () => {
  const b = book(), c = H.claudeHelpers(line); c.turn(b.on);
  for (const j of [use('r', 'Read', { file_path: 'a' }), back('zz', null), { type: 'assistant' }, { type: 'user', message: {} }, { type: 'system', subtype: 'task_started', tool_use_id: 'k', task_type: 'local_bash' }, use('q', 'Bash', {}, 'nobody')]) c.got(j);
  assert.deepEqual(b.L, []);
});
test('ChatGPT: a helper is its own thread, and its end is not the end of the answer', () => {
  const b = book(), c = H.codexHelpers(b.on);
  c.got('item/started', { threadId: 'main', item: { type: 'subAgentActivity', kind: 'started', agentThreadId: 'k1', agentPath: '/root/count_files', model: 'gpt-x' } }); assert.ok(c.has('k1')); assert.ok(!c.has('main'));
  c.got('turn/started', { threadId: 'k1', turn: { id: 'u1' } }); assert.equal(c.turn('k1'), 'u1');
  c.got('item/started', { threadId: 'k1', item: { type: 'commandExecution', command: 'dir' } }); c.got('item/started', { threadId: 'main', item: { type: 'commandExecution', command: 'mine' } });
  c.got('item/completed', { threadId: 'k1', item: { type: 'agentMessage', text: 'Four.' } }); c.got('turn/completed', { threadId: 'k1', turn: { status: 'completed' } });
  assert.deepEqual(b.kinds(), ['k1:open', 'k1:tool', 'k1:say', 'k1:end']); assert.equal(b.of('open')[0].title, 'count files'); assert.equal(b.of('end')[0].report, 'Four.');
  c.got('turn/started', { threadId: 'k1', turn: { id: 'u2' } }); c.got('item/started', { threadId: 'k1', item: { type: 'commandExecution', command: 'again' } }); assert.deepEqual(b.kinds().slice(-2), ['k1:again', 'k1:tool'], 'it was given more to do');
});
test('Gemini: the steps come from the record Antigravity keeps', async () => {
  const brain = temp(), b = book(), put = (id, sub, f, t) => { const d = path.join(brain, id, '.system_generated', sub); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, f), t); }, step = x => JSON.stringify({ source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', ...x }) + '\n';
  put('s', 'subagents', 'old.json', JSON.stringify({ subagentDescriptor: { role: 'Counter' } })); put('old', 'logs', 'transcript_full.jsonl', step({ content: 'From an earlier answer.' }));
  const g = H.geminiHelpers(b.on, brain, () => 's', 20); g.got({ sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'invoke_subagent', rawInput: { Role: 'Counter', Prompt: 'Count the files.' } });
  put('s', 'subagents', 'k1.json', JSON.stringify({ subagentDescriptor: { role: 'Counter' } })); put('k1', 'logs', 'transcript_full.jsonl', step({ tool_calls: [{ name: 'list_dir', args: { DirectoryPath: '"C:\\\\x"' } }] }));
  await new Promise(r => setTimeout(r, 90)); assert.equal(g.out(), 1); put('k1', 'logs', 'transcript_full.jsonl', step({ content: 'Four files.' })); await new Promise(r => setTimeout(r, 90)); g.close(true);
  assert.deepEqual(b.kinds(), ['c1:open', 'c1:tool', 'c1:say', 'c1:end']); assert.equal(b.of('open')[0].task, 'Count the files.'); assert.deepEqual(b.of('tool')[0], { name: 'list dir', detail: 'C:\\x' }); assert.equal(b.of('end')[0].report, 'Four files.'); fs.rmSync(brain, { recursive: true, force: true });
});
test('OpenCode: the start and report come by the connection, the steps from its database', () => {
  const d = temp(), file = path.join(d, 'o.db'), b = book(), { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(file);
  db.exec('create table session (id text, parent_id text, title text, time_created integer); create table part (id text, session_id text, time_created integer, data text)');
  const o = H.openCodeHelpers(b.on, () => 'main', file, 1e6); o.got({ sessionUpdate: 'tool_call', toolCallId: 'c', title: 'task', rawInput: { description: 'Count files', prompt: 'Count.', subagent_type: 'plait-helper' } });
  db.prepare('insert into session values (?,?,?,?)').run('kid', 'main', 'Count files (@plait-helper subagent)', Date.now()); db.prepare('insert into part values (?,?,?,?)').run('p1', 'kid', 1, JSON.stringify({ type: 'tool', tool: 'glob', state: { status: 'completed', input: { pattern: '*' } } })); db.close();
  o.got({ sessionUpdate: 'tool_call_update', toolCallId: 'c', status: 'completed', rawOutput: { output: 'task_id: kid\n<task_result>\nFour files.\n</task_result>' } }); o.close(true);
  assert.deepEqual(b.kinds(), ['c:open', 'c:tool', 'c:end']); assert.equal(b.of('tool')[0].detail, '*'); assert.equal(b.of('end')[0].report, 'Four files.'); fs.rmSync(d, { recursive: true, force: true });
});
test('a helper that never reported ends with the answer', () => {
  for (const [ok, error] of [[true, ''], [false, 'Ended with the answer.']]) { const b = book(), c = H.codexHelpers(b.on); c.got('item/started', { threadId: 'm', item: { type: 'subAgentActivity', kind: 'started', agentThreadId: 'k', agentPath: 'x' } }); c.close(ok); assert.deepEqual(b.of('end')[0], { ok, report: '', error }); }
});
