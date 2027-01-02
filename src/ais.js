// The three AIs. Each one is the vendor's own program, unmodified, signed in by the user.
// Plait never sees or stores a password or login token.
const { spawn, execFile } = require('node:child_process'), { step } = require('./stall');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { find, PROGRAM } = require('./find'), { near } = require('./address'), { inside } = require('./disk'), { kill } = require('./proc'), opencode = require('./opencode'), { secret } = require('./secrets'), limits = require('./limits'), { steps, view, acpView, acpMcp, acpInit, acpSession } = require('./acp'), { claudeHelpers, codexHelpers, geminiHelpers } = require('./helpers'), { pictures } = require('./shots');

const home = os.homedir();
const live = new Set();
function open(ai, args, opts = {}) {
  const cmd = find(PROGRAM[ai]);
  if (!cmd) throw Object.assign(new Error(`${PROGRAM[ai]} is not installed on this computer.`), { missing: true });
  const env = { ...(opts.env || process.env) }; for (const k in env) if (/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SSE_PORT|SESSION\w*))$/.test(k)) delete env[k]; // Plait may itself be started from Claude Code
  const child = step('start ' + PROGRAM[ai], () => spawn(cmd[0], [...cmd.slice(1), ...args], { windowsHide: true, ...opts, env }));
  live.add(child); opts.born?.(child);
  child.errors = '';
  child.stderr.setEncoding('utf8').on('data', d => { child.errors = (child.errors + d).slice(-2000); });
  child.stdin.on('error', () => {}); // the program may exit while we are still writing
  child.on('close', () => live.delete(child));
  return child;
}
const killAll = () => live.forEach(kill);

function eachLine(child, fn) {
  let buf = '';
  child.stdout.setEncoding('utf8').on('data', d => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0;) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!l) continue;
      let j; try { j = JSON.parse(l); } catch { continue; } if (!j || typeof j !== 'object') continue; // programs print stray notices
      fn(j);
    }
  });
}
const exited = c => !!(c && (c.exitCode != null || c.signalCode != null));
const closedError = (c, fallback) => (c?.errors || '').trim().split('\n').at(-1) || fallback;
function rpc(child, { request = async () => { throw new Error('Not supported'); }, note = () => {} } = {}) {
  let id = 0, dead = exited(child) ? new Error(closedError(child, 'The program closed unexpectedly.')) : null;
  const wait = new Map(), send = o => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
  const fail = e => { dead ||= e; for (const w of wait.values()) w.reject(dead); wait.clear(); };
  child.on('error', fail).on('close', () => fail(new Error(closedError(child, 'The program closed unexpectedly.'))));
  eachLine(child, async j => {
    if (j.method && j.id !== undefined) {
      try { send({ id: j.id, result: await request(j.method, j.params) }); } catch (e) { try { send({ id: j.id, error: { code: -32601, message: e.message } }); } catch {} }
    } else if (j.method) note(j.method, j.params || {});
    else if (wait.has(j.id)) {
      const w = wait.get(j.id); wait.delete(j.id);
      j.error ? w.reject(Object.assign(new Error(j.error.message), { data: j.error.data, code: j.error.code })) : w.resolve(j.result);
    }
  });
  return {
    call: (method, params) => new Promise((resolve, reject) => {
      if (dead || exited(child)) return reject(dead || new Error(closedError(child, 'The program closed unexpectedly.')));
      const n = ++id; wait.set(n, { resolve, reject });
      try { send({ id: n, method, params }); } catch (e) { wait.delete(n); reject(e); }
    }),
    tell: (method, params) => { if (!dead && !exited(child)) send({ method, params }); },
  };
}
const text = (ai, args) => new Promise(done => {
  const cmd = find(PROGRAM[ai]);
  if (!cmd) return done('');
  execFile(cmd[0], [...cmd.slice(1), ...args], { windowsHide: true, timeout: 45000, maxBuffer: 2e7 }, (e, out) => done(out || '')).stdin?.end();
});
const json = async (ai, args) => { try { return JSON.parse(await text(ai, args)); } catch { return null; } };
const within = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(r, ms); t.unref?.(); })]).finally(() => clearTimeout(t)); };
const timed = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); t.unref?.(); })]).finally(() => clearTimeout(t)); };

/* One open program for one conversation. It stays open between turns, which is what makes the next answer fast.
   connect(ai, o) gives { turn(text, on, pics), close(), dead }. pics: [{ n, data, mimeType }], pictures that go with the message.
   o: { cwd, session, fork, model, effort, hub, consult, light, system, edits, web, may }. may(paths): whether an agent may write them, null if it only reads. on: { text, tool, ask, session, usage, think, plan, helper }, see helpers.js for the last one.
   think(text): a piece of its visible thinking, a new thought starts with an empty line. plan([{ t, state: done | now | todo }]): the whole plan, each time it changes.
   context({ used, size, parts, own, from }): how much it holds now, in tokens. own: its program has just shortened the conversation by itself.
   steer(text, heard, id): a message for the turn that is running. Resolves to false when there is none; heard() is called when the AI has it.
   unsteer(id): takes such a message back. Resolves to false when it was read already. hold: how long to wait before steer, where there is no unsteer. patient: also wait until your open questions are answered.
   halt(id): ends one helper. Resolves to false when that is not possible.
   A turn resolves to { ok, error, limit, refused, tokens, model }. light: without the user's plugins, MCP servers and skills. */
const connect = (ai, o) => ({ claude, chatgpt, gemini, opencode: o => opencode.connect(o, { open, rpc, kill, nearby, refusal }) })[ai](o);
// The plan does not include this model. Another one may work.
const refusal = e => /model/i.test(e) && /not (supported|available|exist|found|included|allowed)|(no|not have|without) access|does not include/i.test(e);

/* ---------- Claude ---------- */
const claudeWindows = r => r && [['five_hour', '5 hours'], ['seven_day', 'Week'], ['seven_day_opus', 'Opus week'], ['seven_day_sonnet', 'Sonnet week']]
  .filter(([k]) => r[k]).map(([k, name]) => ({ name, left: Math.max(0, Math.round(100 - r[k].utilization)), resets: Date.parse(r[k].resets_at) || null }));
// Its own list of what fills it. auto: where Claude Code would compact by itself.
const CLAUDE_PARTS = { system_prompt: 'instructions', messages: 'messages', memory_files: 'memory', skills: 'skills', custom_agents: 'agents', agents: 'agents' };
function claudeContext(r) {
  if (!(r?.totalTokens > 0)) return null; const parts = (r.categories || []).filter(c => c.tokens > 0 && (c.kind ? c.kind === 'used' : !/free|buffer/i.test(c.id || c.name || ''))).map(c => ({ id: CLAUDE_PARTS[c.id] || (/tool/i.test(c.id || c.name || '') ? 'tools' : 'other'), name: String(c.name || ''), tokens: c.tokens }));
  return { used: r.totalTokens, ...(r.maxTokens > 0 && { size: r.maxTokens }), ...(parts.length && { parts }), auto: r.isAutoCompactEnabled === false ? 0 : (r.autoCompactThreshold || r.autoWindowAhead || 0) };
}
function claudeControl(child) {
  let n = 0, dead = exited(child); const wait = new Map(), done = () => { dead = true; wait.forEach(r => r(null)); wait.clear(); };
  child.on('error', done).on('close', done);
  return {
    ask: (subtype, extra) => new Promise(r => {
      if (dead || exited(child)) return r(null);
      const id = 'p' + ++n; wait.set(id, r);
      try { child.stdin.write(JSON.stringify({ type: 'control_request', request_id: id, request: { subtype, ...extra } }) + '\n'); } catch { wait.delete(id); r(null); }
    }),
    got: j => { const r = wait.get(j.response?.request_id); if (r) { wait.delete(j.response.request_id); r(j.response.response || null); } },
  };
}
// Codex and Antigravity cannot give a message back once they have it. So Plait keeps it for a moment, in which it can still be changed.
const HOLD = 6000;
const CLAUDE_IO = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose'];
function toolLine(name, i = {}) {
  const p = i.file_path || i.notebook_path;
  const detail = p ? path.basename(p) : i.command || i.query || i.pattern || i.url || i.skill || i.description || '';
  return { name: name.replace(/^mcp__(.+?)__/, '$1: ').replace(/_/g, ' '), detail: String(detail).slice(0, 300), path: /^(Write|Edit|NotebookEdit)$/.test(name) ? p : undefined };
}
// Everything the tool will get. Only a plain command is shown bare, with any extra switches under it.
function whole(name, i) {
  if (name === 'ExitPlanMode' && i.plan) return i.plan;
  if (!/^(Bash|PowerShell)$/.test(name) || typeof i.command !== 'string') return JSON.stringify(i, null, 2);
  const { command, description, ...more } = i; return command + (Object.keys(more).length ? `\n\nOptions: ${JSON.stringify(more)}` : '');
}
// One for each conversation, because the task list outlives a turn. TaskCreate does not say its id, only its result does.
function claudeView() {
  const tasks = new Map(), made = new Map(); let v; const parts = j => Array.isArray(j.message?.content) ? j.message.content : [], send = () => v.plan(steps([...tasks.values()], 'content'));
  return {
    turn(on) { v = view(on); },
    got(j) {
      if (j.parent_tool_use_id) return;
      const e = j.type === 'stream_event' && j.event;
      if (e?.type === 'content_block_start' && e.content_block?.type === 'thinking') v.rest();
      if (e?.type === 'content_block_delta' && e.delta?.type === 'thinking_delta') v.think(e.delta.thinking);
      if (j.type === 'assistant') for (const c of parts(j)) {
        if (c?.type !== 'tool_use') continue; const i = c.input || {};
        if (c.name === 'TodoWrite') v.plan(steps(i.todos, 'content'));
        if (c.name === 'TaskCreate' && typeof i.subject === 'string') made.set(c.id, i.subject);
        if (c.name === 'TaskUpdate') {
          const id = String(i.taskId ?? i.id ?? i.task_id), t = tasks.get(id); if (!t) continue; // the stream has the names as the model wrote them
          if (i.status === 'deleted') tasks.delete(id); else if (/^(pending|in_progress|completed)$/.test(i.status)) t.status = i.status;
          if (typeof i.subject === 'string' && i.subject.trim()) t.content = i.subject;
          send();
        }
      }
      if (j.type === 'user') for (const c of parts(j)) {
        if (c?.type !== 'tool_result' || !made.has(c.tool_use_id)) continue;
        const content = made.get(c.tool_use_id), id = j.tool_use_result?.task?.id; made.delete(c.tool_use_id);
        if (!c.is_error && id != null) { tasks.set(String(id), { content, status: 'pending' }); send(); }
      }
    },
  };
}
const CLAUDE_TOOLS = 'Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,AskUserQuestion,ToolSearch';
let summaries = true; // off once an old Claude Code has refused the switch
function claude(o) {
  // Newer models leave their thinking empty unless a summary is asked for. The setting for it does not count with -p.
  const args = [...CLAUDE_IO, ...(summaries ? ['--thinking-display', 'summarized'] : []), '--include-partial-messages', '--replay-user-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', 'default'], allow = o.light || o.consult ? ['WebSearch'] : [], write = o.may ? ',Write,Edit' : '';
  if (o.web === 'allow') allow.push('WebFetch');
  if (o.model) args.push('--model', o.model);
  if (o.effort) args.push('--effort', o.effort);
  if (o.session) args.push('--resume', o.session, ...(o.fork ? ['--fork-session'] : []));
  // Without --strict-mcp-config a shorter tool list costs more, because every MCP tool is then loaded in full.
  if (o.light) args.push('--setting-sources', '', '--strict-mcp-config', '--tools', o.consult === 'agent' ? 'Read,Glob,Grep,WebSearch,WebFetch' + write : o.consult ? 'WebSearch,WebFetch' : CLAUDE_TOOLS + (o.run || o.edits === 'full' ? ',Bash' : ''), '--disable-slash-commands', '--system-prompt', o.system);
  // Settings inside a folder can start programs without asking, so only the user's own are loaded.
  else args.push('--setting-sources', 'user', ...(o.system ? ['--append-system-prompt', o.system] : []), ...(o.consult ? ['--strict-mcp-config'] : []));
  if (o.hub) { args.push('--mcp-config', JSON.stringify({ mcpServers: { plait: { type: 'http', url: o.hub.url, headers: { Authorization: 'Bearer ${PLAIT_TOKEN}' } } } })); allow.push('mcp__plait'); }
  if (o.consult) args.push('--no-session-persistence', `--disallowedTools=${o.may ? '' : 'Write,Edit,'}NotebookEdit,Bash,PowerShell${o.web === 'allow' ? '' : ',WebFetch'}`);
  if (allow.length) args.push('--allowedTools=' + allow.join(','));
  const stop = o.kill || kill, child = (o.spawn || open)('claude', args, { cwd: o.cwd, env: { ...process.env, PLAIT_TOKEN: o.hub?.token || '' } }), ctl = claudeControl(child);
  let cur = null, lastOn = null; const conn = { dead: exited(child) }, show = claudeView(), kids = claudeHelpers(toolLine);
  // Commands it left running. It waits for them and goes on by itself when one ends, so the answer is not over before that.
  const away = new Map(), prints = new Map(), out = () => kids.out() || away.size > 0, tellAway = () => lastOn?.running?.([...away.values()]);
  const gotAway = L => { away.clear(); for (const x of L) if (x?.task_id && x.task_type !== 'local_agent') away.set(x.task_id, { id: x.task_id, cmd: String(x.description || 'Command'), at: x.start_time || Date.now(), file: () => prints.get(x.task_id), stop: async why => { if (conn.dead) return; if (why) await conn.steer(`(Plait, about the command "${x.description || 'Command'}" that you left running: ${why})`, () => {}).catch(() => {}); ctl.ask('stop_task', { task_id: x.task_id }).catch(() => {}); } }); tellAway(); };
  const end = r => { const c = cur; if (!c) return; kids.close(r.ok); clearTimeout(c.over); cur = null; c.resolve(r); };
  child.on('error', e => { conn.dead = true; end({ ok: false, error: e.message }); });
  child.on('close', () => { conn.dead = true; gotAway([]); if (/unknown option.*thinking-display/i.test(child.errors || '')) summaries = false; end({ ok: false, limit: cur?.limit, refused: refusal(child.errors || ''), error: (child.errors || '').trim() || 'Claude closed before it finished.' }); });
  eachLine(child, async j => {
    if (j.type === 'control_response') return ctl.got(j);
    if (j.type === 'system' && j.subtype === 'background_tasks_changed') gotAway(j.tasks || []);
    if (j.type === 'user') for (const c of Array.isArray(j.message?.content) ? j.message.content : []) { const s = typeof c?.content === 'string' ? c.content : c?.content?.[0]?.text, m = /^Command running in background with ID: (\w+)\. Output is being written to: (.+?\.output)\b/.exec(s || ''); if (m) prints.set(m[1], m[2]); }
    if (!cur) return; const { on } = cur;
    if (j.type === 'user' && j.isReplay) { const i = cur.told.findIndex(x => x.text === j.message?.content); if (i >= 0) { clearTimeout(cur.late); cur.told.splice(i, 1)[0].heard(); } else cur.read = true; return; } // Claude has read it
    if (j.type === 'system' && j.subtype === 'init') { cur.model = j.model; if (!o.consult) on.session?.(j.session_id); return; }
    if (j.type === 'system' && j.subtype === 'compact_boundary') on.context?.({ own: true, from: j.compact_metadata?.pre_tokens || 0 });
    if (j.type === 'control_request' && j.request.subtype === 'can_use_tool') {
      const q = j.request, isQ = q.tool_name === 'AskUserQuestion';
      const a = o.consult ? { ok: /^(Write|Edit)$/.test(q.tool_name) && !!o.may?.([q.input.file_path]) } : await on.ask(isQ
        ? { kind: 'question', questions: (q.input.questions || []).map(x => ({ id: x.question, text: x.question, many: !!x.multiSelect, options: (x.options || []).map(p => ({ label: p.label, note: p.description })) })) }
        : { kind: 'tool', ...toolLine(q.tool_name, q.input), full: whole(q.tool_name, q.input), edit: /^(Write|Edit)$/.test(q.tool_name) ? { path: q.input.file_path, old: q.input.old_string, now: q.input.new_string ?? q.input.content, all: !!q.input.replace_all } : undefined });
      const response = a.ok ? { behavior: 'allow', updatedInput: isQ ? { ...q.input, answers: Object.fromEntries(Object.entries(a.answers).map(([k, v]) => [k, v.join(', ')])) } : q.input }
        : { behavior: 'deny', message: o.consult ? 'Not part of your task. Work only with the files your brief gives you.' : 'The user said no.' };
      child.stdin.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: j.request_id, response } }) + '\n');
      return;
    }
    if (j.type === 'rate_limit_event') { if (j.rate_limit_info.status === 'rejected') cur.limit = { resets: j.rate_limit_info.resetsAt * 1000 || null }; return; }
    kids.got(j); if (cur.over && (j.type === 'stream_event' || j.type === 'assistant')) { clearTimeout(cur.over); cur.over = null; }
    if (cur.more && !out() && !cur.over && j.type === 'system') cur.over = after(cur, 30000);
    if (j.parent_tool_use_id) return; // helpers' inner chatter
    show.got(j); if (j.type === 'stream_event' && j.event.type === 'message_start') { const u = j.event.message?.usage; if (u) on.context?.({ used: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) }); }
    if (j.type === 'stream_event' && j.event.type === 'content_block_delta' && j.event.delta.type === 'text_delta') {
      cur.held += j.event.delta.text;
      if (!cur.wrote && cur.held.length < 12) return; // an error is also streamed as text, so wait for the first words
      if (cur.more) { cur.more = false; cur.held = '\n\n' + cur.held.trimStart(); }
      cur.wrote = true; on.text(cur.held); cur.held = '';
    }
    if (j.type === 'assistant' && !j.isApiErrorMessage && !j.error) for (const c of j.message.content) if (c.type === 'tool_use' && c.name !== 'ToolSearch' && !kids.mine(c.name)) on.tool?.({ id: c.id, ...toolLine(c.name, c.input) });
    if (j.type === 'user' && Array.isArray(j.message?.content)) for (const c of j.message.content) if (c.type === 'tool_result') on.result?.(c.tool_use_id, !c.is_error, typeof c.content === 'string' ? c.content : (c.content || []).map(x => x.text || '').join('\n'), Array.isArray(c.content) ? c.content.filter(x => x.type === 'image' && x.source?.data).map(x => ({ data: x.source.data, mimeType: x.source.media_type })) : []);
    if (j.type === 'result') {
      const u = j.usage || {}, cached = u.cache_read_input_tokens || 0, error = j.is_error ? j.result || j.errors?.join('\n') || 'Claude stopped with an error.' : '';
      if (!j.is_error) { if (cur.held) { cur.wrote = true; on.text(cur.held); } else if (!cur.wrote && j.result) on.text(j.result); } // built-in commands answer without streaming
      const n = cur.tokens; n.in += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + cached; n.cached += cached; n.out += u.output_tokens || 0;
      const win = Math.max(0, ...Object.values(j.modelUsage || {}).map(m => m.contextWindow || 0));
      if (!o.consult && win) on.context?.({ size: win });
      // News from before, such as a command that ended meanwhile, is dealt with first. That is not the answer to this message yet.
      if (!j.is_error && !cur.read && j.origin?.kind === 'task-notification') { cur.wrote = false; cur.held = ''; cur.more = true; return; }
      // Helpers and commands in the background are still out. Claude goes on by itself with each report, and says so with another result.
      if (!j.is_error && out()) { if (!kids.out()) on.rest?.(); cur.wrote = false; cur.held = ''; cur.more = true; return; }
      // A message that came too late for this answer gets one of its own right after it, so the turn is not over.
      if (!j.is_error && cur.told.length) { cur.wrote = false; cur.held = ''; cur.late = after(cur, 20000); return; }
      end({ ok: !j.is_error, limit: j.is_error ? cur.limit : null, model: cur.model, error, refused: refusal(error), tokens: n });
      if (!o.consult) { const c = claudeContext(await within(ctl.ask('get_context_usage'), 15000)), size = Math.max(win, c?.size || 0); if (c || size > win) on.context?.({ ...c, ...(size && { size }) }); }
      const use = await within(ctl.ask('get_usage'), 20000); if (use?.rate_limits) on.usage?.(claudeWindows(use.rate_limits));
    }
  });
  const after = (c, ms) => setTimeout(() => { if (cur === c) { end({ ok: true, model: c.model, tokens: c.tokens }); conn.close(); } }, ms);
  conn.halt = async id => { const task = kids.task(id); if (!task || conn.dead) return false; await within(ctl.ask('stop_task', { task_id: task }), 5000); return true; };
  conn.turn = (text, on, pics) => new Promise(resolve => {
    if (conn.dead || exited(child)) { conn.dead = true; return resolve({ ok: false, error: (child.errors || '').trim() || 'Claude closed before it finished.' }); }
    lastOn = on; show.turn(on); kids.turn(on); cur = { on, resolve, limit: null, model: '', wrote: false, held: '', told: [], tokens: { in: 0, cached: 0, out: 0 } };
    try { child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: pics?.length ? [...pics.map(p => ({ type: 'image', source: { type: 'base64', media_type: p.mimeType, data: p.data } })), { type: 'text', text }] : text } }) + '\n'); } catch (e) { conn.dead = true; end({ ok: false, error: e.message }); }
  });
  conn.steer = async (text, heard, id) => {
    if (!cur || conn.dead) return false;
    cur.told.push({ text, heard, id }); child.stdin.write(JSON.stringify({ type: 'user', ...(id && { uuid: id }), message: { role: 'user', content: text } }) + '\n'); return true;
  };
  // Claude Code keeps a message until its next step. Until then it can be taken back.
  conn.unsteer = async id => {
    const c = cur; if (!c || conn.dead || !c.told.some(x => x.id === id)) return false; const r = await within(ctl.ask('cancel_async_message', { message_uuid: id }), 5000); if (!r?.cancelled) return false;
    c.told = c.told.filter(x => x.id !== id); if (c.late && !c.told.length && cur === c) { clearTimeout(c.late); end({ ok: true, model: c.model, tokens: c.tokens }); } return true;
  };
  conn.close = () => { conn.dead = true; gotAway([]); end({ ok: false, error: 'Stopped.' }); stop(child); };
  return conn;
}
// Your own plugins and hooks load first and can be slow or stuck. Then Claude is asked again without them, so that it can still be used.
const claudeInfo = cwd => claudeAsk(cwd, 'user', 45000).catch(e => { if (e.code === 'ENOENT') throw e; return claudeAsk(cwd, '', 40000); });
async function claudeAsk(cwd, from, ms) {
  const child = open('claude', [...CLAUDE_IO, '--setting-sources', from], { cwd }), ctl = claudeControl(child);
  eachLine(child, j => j.type === 'control_response' && ctl.got(j));
  try {
    const init = await within(ctl.ask('initialize'), ms);
    if (!init) throw new Error(child.errors.trim() || 'Claude Code did not answer.');
    const [use, mcp, plugins] = await Promise.all([within(ctl.ask('get_usage'), 25000), within(ctl.ask('mcp_status'), 15000), json('claude', ['plugin', 'list', '--json'])]);
    return { state: init.account && (init.account.email || init.account.subscriptionType || init.account.apiKeySource) ? 'ready' : 'signin', windows: claudeWindows(use?.rate_limits) || [],
      commands: (init.commands || []).map(c => ({ name: c.name, about: c.description })), models: (init.models || []).map(m => ({ id: m.value === 'default' ? '' : m.value, name: m.displayName })),
      mcp: (mcp?.mcpServers || []).map(s => ({ name: s.name, on: s.status === 'connected', status: s.status, own: !/^(plugin:|claude\.ai )/.test(s.name) })), plugins: (plugins || []).map(p => ({ id: p.id, name: (p.id || p.name || '').split('@')[0], on: p.enabled !== false, options: !!p.hasUserConfig })) };
  } finally { kill(child); }
}

/* ---------- ChatGPT, through Codex ---------- */
const codexWindows = r => ['primary', 'secondary'].map(k => r?.rateLimits?.[k]).filter(Boolean).map(w => ({
  name: w.windowDurationMins > 11000 ? `${Math.round(w.windowDurationMins / 1440)} days` : w.windowDurationMins >= 10000 ? 'Week' : w.windowDurationMins ? `${Math.round(w.windowDurationMins / 60)} hours` : 'Limit', left: Math.max(0, 100 - w.usedPercent), resets: w.resetsAt ? w.resetsAt * 1000 : null }));
async function codexOpen(handlers, env = {}, born, { ms = 45000, spawn: run = open, kill: stop = kill } = {}) {
  const child = run('chatgpt', ['app-server'], { env: { ...process.env, ...env }, born }), c = rpc(child, handlers);
  try {
    await timed(c.call('initialize', { clientInfo: { name: 'plait', title: 'Plait', version: '0.1.0' } }), ms, 'Codex did not answer.');
    c.tell('initialized');
    return { child, ...c, close: () => stop(child) };
  } catch (e) { stop(child); throw e; }
}
// What a plain conversation does not need. Each one adds instructions to every message.
const CODEX_OFF = ['apps', 'plugins', 'remote_plugin', 'hooks', 'browser_use', 'browser_use_external', 'browser_use_full_cdp_access', 'in_app_browser', 'computer_use', 'image_generation', 'multi_agent', 'goals', 'tool_suggest', 'skill_search', 'skill_mcp_dependency_install', 'sleep_tool', 'workspace_dependencies', 'code_mode_host'];
const codexLight = servers => ({ mcp_servers: Object.fromEntries(servers.map(n => [n, { enabled: false }])), features: Object.fromEntries(CODEX_OFF.map(f => [f, false])), agents: { enabled: false }, project_doc_max_bytes: 0,
  include_permissions_instructions: false, include_collaboration_mode_instructions: false, skills: { include_instructions: false, bundled: { enabled: false } } });
// The summary is what OpenAI means to be read. Raw reasoning is held back until it is clear that the thought has no summary.
function codexView(on) {
  const v = view(on), raw = new Map(), told = new Set();
  return (method, p) => {
    if (method === 'item/reasoning/summaryPartAdded') v.rest();
    if (method === 'item/reasoning/summaryTextDelta' && typeof p.delta === 'string' && p.delta) { told.add(p.itemId); v.think(p.delta, `${p.itemId}:${p.summaryIndex}`); }
    if (method === 'item/reasoning/textDelta' && typeof p.delta === 'string') { const r = raw.get(p.itemId); raw.set(p.itemId, { at: p.contentIndex, t: r ? r.t + (r.at === p.contentIndex ? '' : '\n\n') + p.delta : p.delta }); }
    if (method === 'item/completed' && p.item?.type === 'reasoning') {
      const { id, summary } = p.item, whole = Array.isArray(summary) ? summary.filter(s => typeof s === 'string' && s).join('\n\n') : '';
      if (!told.has(id)) { v.rest(); v.think(whole || raw.get(id)?.t, id); } raw.delete(id);
    }
    if (method === 'turn/plan/updated') v.plan(steps(p.plan, 'step'));
  };
}
function chatgpt(o) {
  let c, early, cur = null, thread, model = ''; const conn = { dead: false };
  const end = r => { const x = cur; if (!x) return; x.kids.close(r.ok); cur = null; x.resolve({ tokens: x.tokens, model, ...r }); };
  const request = async (method, p) => {
    if (method === 'mcpServer/elicitation/request' && p.serverName === 'plait') return { action: 'accept', content: {} }; // Plait asks for itself, see engine.js
    if (o.consult && cur && o.may && method === 'item/fileChange/requestApproval' && !p.grantRoot) { const files = cur.files.get(p.itemId) || []; return { decision: files.length && o.may(files.flatMap(f => [f.path, f.kind?.move_path].filter(Boolean))) ? 'accept' : 'decline' }; }
    if (o.consult || !cur) { if (method === 'mcpServer/elicitation/request') return { action: 'decline' }; if (method === 'item/permissions/requestApproval') return { permissions: {} }; return { decision: 'decline' }; }
    const { on } = cur;
    if (method === 'item/commandExecution/requestApproval') return { decision: (await on.ask({ kind: 'tool', name: 'Run a command', detail: p.command || p.reason || '', full: [p.reason, p.command, p.cwd && `Folder: ${p.cwd}`, p.networkApprovalContext && `Network: ${JSON.stringify(p.networkApprovalContext)}`].filter(Boolean).join('\n\n') })).ok ? 'accept' : 'decline' };
    if (method === 'item/fileChange/requestApproval') { const files = cur.files.get(p.itemId) || []; return { decision: (await on.ask({ kind: 'tool', name: 'Change files', detail: files.map(f => path.basename(f.path)).join(', ') || p.grantRoot || p.reason || '', paths: [...files.flatMap(f => [f.path, f.kind?.move_path]), p.grantRoot].filter(Boolean), diff: files.map(f => ({ path: f.path, to: f.kind?.move_path, patch: f.diff || '' })), full: [p.reason, p.grantRoot && `Lets it change everything in: ${p.grantRoot}`, ...files.map(f => `${f.path}${f.kind?.move_path ? `\nMoves to: ${f.kind.move_path}` : ''}\n${f.diff || ''}`)].filter(Boolean).join('\n\n') || 'Changes to files in this folder.' })).ok ? 'accept' : 'decline' }; }
    if (method === 'item/permissions/requestApproval') return { permissions: (await on.ask({ kind: 'tool', name: 'Get more access', detail: p.reason || '', full: JSON.stringify(p.permissions, null, 2) })).ok ? p.permissions : {} };
    if (method === 'item/tool/requestUserInput') {
      const a = await on.ask({ kind: 'question', questions: p.questions.map(q => ({ id: q.id, text: q.question, many: false, options: (q.options || []).map(x => ({ label: x.label, note: x.description })) })) });
      return { answers: a.ok ? Object.fromEntries(Object.entries(a.answers).map(([k, v]) => [k, { answers: v }])) : {} };
    }
    if (method === 'mcpServer/elicitation/request') {
      if (p.serverName === 'plait') return { action: 'accept', content: {} }; // Plait asks for itself, see engine.js
      if (p.mode === 'url' || p.requestedSchema?.required?.length) return { action: 'decline' };
      return (await on.ask({ kind: 'tool', name: p.serverName || 'Plugin', detail: p.message, full: p.message })).ok ? { action: 'accept', content: {} } : { action: 'decline' };
    }
    throw new Error('Plait does not support this request.');
  };
  const note = (method, p) => {
    if (!cur) return; const { on } = cur; cur.kids.got(method, p); if (method === 'thread/tokenUsage/updated') { const u = p.tokenUsage.last; cur.tokens.in += u.inputTokens; cur.tokens.cached += u.cachedInputTokens; cur.tokens.out += u.outputTokens; } // a helper's tokens count too
    if (method === 'item/started' && p.item.type === 'fileChange') cur.files.set(p.item.id, p.item.changes); // so that a question about them can show them
    if (p.threadId && p.threadId !== thread) return; // a helper's words, and the end of its turn, are not the answer's
    cur.show(method, p); if (method === 'thread/tokenUsage/updated') { const u = p.tokenUsage; on.context?.({ used: u.last.totalTokens || u.last.inputTokens + u.last.outputTokens, size: u.modelContextWindow || 0 }); }
    if (method === 'item/completed' && p.item.type === 'contextCompaction') on.context?.({ own: true });
    if (method === 'item/agentMessage/delta') { if (cur.last && cur.last !== p.itemId) on.text('\n\n'); cur.last = p.itemId; cur.streamed.add(p.itemId); on.text(p.delta); }
    if (method === 'item/completed' && p.item.type === 'agentMessage' && !cur.streamed.has(p.item.id)) on.text(p.item.text);
    if (method === 'item/completed' && p.item.type === 'commandExecution') on.result?.(p.item.id, !p.item.exitCode && p.item.status !== 'failed', p.item.aggregatedOutput || '');
    if (method === 'item/started') {
      const i = p.item;
      if (i.type === 'commandExecution') on.tool?.({ id: i.id, name: 'Command', detail: i.command.slice(0, 300) });
      if (i.type === 'fileChange') { i.changes.forEach(c => { on.tool?.({ name: 'Edit', detail: path.basename(c.path), path: c.path }); if (c.kind?.move_path) on.tool?.({ name: 'Edit', detail: path.basename(c.kind.move_path), path: c.kind.move_path }); }); }
      if (i.type === 'mcpToolCall') on.tool?.({ id: i.id, name: `${i.server}: ${i.tool.replace(/_/g, ' ')}`, detail: '' });
      if (i.type === 'webSearch') on.tool?.({ name: 'Web search', detail: i.query });
      if (i.type === 'imageView') { on.tool?.({ id: i.id, name: 'View', detail: path.basename(String(i.path)) }); on.result?.(i.id, true, '', [{ path: String(i.path) }]); }
      if (i.type === 'imageGeneration') on.tool?.({ id: i.id, name: 'Make a picture', detail: '' });
    }
    if (method === 'item/completed' && p.item.type === 'mcpToolCall') on.result?.(p.item.id, true, '', pictures(p.item.result?.content));
    if (method === 'item/completed' && p.item.type === 'imageGeneration') on.result?.(p.item.id, !p.item.failure, 'No picture came back.', [p.item.savedPath ? { path: p.item.savedPath } : { data: p.item.result }]);
    if (method === 'turn/completed') finish(p.turn, on);
  };
  const figures = async on => { try { const w = codexWindows(await within(c.call('account/rateLimits/read'), 5000)); on.usage?.(w); return w; } catch { return []; } }; // usage is a nicety, the answer is not
  async function finish(turn, on) {
    const e = turn.error, ok = turn.status === 'completed', out = /(?:Limit|Budget)Exceeded$/.test(e?.codexErrorInfo) || limits.spent(e?.message), windows = out ? await figures(on) : [];
    end({ ok, error: e?.message || (ok ? '' : 'ChatGPT was interrupted.'), refused: refusal(e?.message || ''), limit: out ? { resets: windows.find(w => !w.left)?.resets || null } : null });
    if (!out) figures(on);
  }
  const ready = (async () => {
    c = await codexOpen({ request, note }, { PLAIT_TOKEN: o.hub?.token || '' }, x => { early = x; });
    if (conn.dead) { c.close(); throw new Error('Stopped.'); }
    c.child.on('error', e => { conn.dead = true; end({ ok: false, error: e.message }); }).on('close', () => { conn.dead = true; end({ ok: false, error: (c.child.errors || '').trim() || 'Codex closed before it finished.' }); });
    if (exited(c.child)) { conn.dead = true; throw new Error((c.child.errors || '').trim() || 'Codex closed before it finished.'); }
    const read = c.call('config/read', { includeLayers: false }), own = (await (o.light ? read : read.catch(() => null)))?.config, config = o.light ? codexLight(Object.keys(own?.mcp_servers || {})) : {};
    if (own?.model_reasoning_summary === null) config.model_reasoning_summary = 'auto'; // null: this Codex knows the setting and the user has not chosen
    config.projects = { [o.cwd]: { trust_level: 'untrusted' } }; // or Codex trusts the folder and starts the programs its settings name
    if (o.effort) config.model_reasoning_effort = o.effort;
    if (o.hub) (config.mcp_servers ||= {}).plait = { url: o.hub.url, bearer_token_env_var: 'PLAIT_TOKEN', tool_timeout_sec: 3600 };
    const full = !o.consult && o.edits === 'full', ask = o.consult || o.edits === 'ask';
    const rules = full
      ? 'Commands run without a sandbox. Change text files with apply_patch when practical so that the user can see what changes.'
      : `Commands run in a sandbox that ${ask ? 'can only read' : 'can write only inside the working folder'}. If one needs more, run it with sandbox_permissions "require_escalated" and a short question in justification: the user then allows or refuses it. Change text files with apply_patch, not with a command, so that the user can see what changes.`;
    const p = { cwd: o.cwd, sandbox: full ? 'danger-full-access' : ask ? 'read-only' : 'workspace-write', approvalPolicy: full || (o.consult && !o.may && !o.hub) ? 'never' : 'on-request', ...(o.model && { model: o.model }), config,
      ...(o.light ? { baseInstructions: o.system, ...((!o.consult || o.may || o.hub) && { developerInstructions: o.may ? 'Commands can only read. Change files with apply_patch, and never ask for more access.' : o.consult ? 'Commands can only read. Never ask for more access.' : rules }) } : o.system && { developerInstructions: o.system }) };
    const t = await (o.session ? c.call(o.fork ? 'thread/fork' : 'thread/resume', { threadId: o.session, ...p }) : c.call('thread/start', { ...p, ephemeral: !!o.consult }));
    model = t.model; thread = t.thread.id;
  })();
  ready.catch(() => {});
  conn.turn = (text, on, pics = []) => new Promise(resolve => {
    if (conn.dead || exited(c?.child || early)) { conn.dead = true; return resolve({ ok: false, error: ((c?.child || early)?.errors || '').trim() || 'Codex closed before it finished.' }); }
    const x = cur = { on, resolve, tokens: { in: 0, cached: 0, out: 0 }, streamed: new Set(), files: new Map(), show: codexView(on), kids: codexHelpers(on) };
    (async () => {
      await ready;
      if (cur !== x) return;
      if (conn.dead || exited(c.child)) { conn.dead = true; return end({ ok: false, error: (c.child.errors || '').trim() || 'Codex closed before it finished.' }); }
      if (!o.consult) on.session?.(thread);
      const input = [...pics.map(p => ({ type: 'image', url: `data:${p.mimeType};base64,${p.data}` })), { type: 'text', text }], name = text.match(/^\/(\S+)/)?.[1];
      if (name) { const s = (await c.call('skills/list', { cwds: [o.cwd] })).data.flatMap(d => d.skills).find(s => s.name === name); if (s) input.unshift({ type: 'skill', name: s.name, path: s.path }); }
      if (cur !== x) return;
      const t = await c.call('turn/start', { threadId: thread, input }); if (cur === x) x.id = t.turn.id;
    })().catch(e => { if (cur !== x) return; end({ ok: false, error: e.message, refused: refusal(e.message) }); conn.close(); });
  });
  conn.hold = HOLD;
  conn.steer = async (text, heard) => {
    if (!cur?.id || conn.dead) return false;
    try { await c.call('turn/steer', { threadId: thread, expectedTurnId: cur.id, input: [{ type: 'text', text }] }); } catch { return false; } // it had just ended
    heard(); return true;
  };
  conn.close = () => { conn.dead = true; end({ ok: false, error: 'Stopped.' }); kill(c?.child || early); };
  return conn;
}
async function codexInfo(cwd) {
  const c = await codexOpen();
  try {
    const safe = (m, p) => c.call(m, p).catch(() => null);
    const [acc, limits, skills, mcp, plugins, models] = await within(Promise.all([safe('account/read', {}), safe('account/rateLimits/read'), safe('skills/list', { cwds: [cwd] }), safe('mcpServerStatus/list', {}), safe('plugin/installed', {}), safe('model/list', {})]), 60000) || [];
    return { state: acc?.account ? 'ready' : 'signin', windows: codexWindows(limits),
      commands: (skills?.data || []).flatMap(d => d.skills).filter(s => s.enabled).map(s => ({ name: s.name, about: s.shortDescription || s.description })), models: [{ id: '', name: 'Default' }, ...(models?.data || []).map(m => ({ id: m.id, name: m.displayName }))],
      mcp: (mcp?.data || []).map(s => ({ name: s.name, on: !s.toolsError, status: s.toolsError ? 'error' : 'connected', own: true })), plugins: (plugins?.marketplaces || []).flatMap(m => m.plugins).filter(p => p.installed).map(p => ({ id: p.id, name: p.name, on: p.enabled })) };
  } finally { kill(c.child); }
}
// OpenAI's own browser sign-in. The program keeps the login, Plait only opens the page.
// byCode: a page and a short code to type there. It works where the browser cannot reach this computer back: another program holds the port, a firewall, a VPN.
// say({ url, code }): what the person needs when the page did not open by itself.
async function codexLogin(openUrl, { byCode, say = () => {}, signal } = {}) {
  let ended; const result = new Promise(r => { ended = r; }), stop = new Promise((_, no) => signal?.addEventListener('abort', () => no(Object.assign(new Error('Stopped.'), { no: true })), { once: true })); stop.catch(() => {});
  const c = await codexOpen({ note: (m, p) => m === 'account/login/completed' && ended(p) });
  c.child.on('close', () => ended({ success: false, error: 'Codex closed before the sign-in was finished.' }));
  const ours = u => { if (!/^https:\/\/([\w-]+\.)*(openai|chatgpt)\.com\//.test(u || '')) throw new Error('Codex gave an unexpected sign-in address.'); return u; };
  try {
    let r = null; if (!byCode) try { r = await c.call('account/login/start', { type: 'chatgpt' }); } catch (e) { if (signal?.aborted) throw e; }
    if (r) { say({ url: ours(r.authUrl) }); openUrl(r.authUrl); }
    else { r = await c.call('account/login/start', { type: 'chatgptDeviceCode' }); say({ url: ours(r.verificationUrl), code: String(r.userCode || '').slice(0, 20) }); }
    const p = await Promise.race([within(result, 15 * 60000), stop]);
    if (!p?.success) throw new Error(p?.error || 'The sign-in was not finished in fifteen minutes.');
  } finally { kill(c.child); }
}

/* ---------- Gemini, through Antigravity ---------- */
const agyWindows = u => (u?.command?.data?.groups || []).filter(g => /gemini/i.test(g.name)).flatMap(g => g.buckets)
  .map(b => ({ name: b.window === '5h' ? '5 hours' : 'Week', left: Math.round(b.remaining_fraction * 100), resets: Date.parse(b.reset_time) || null }));
const agyUsage = async () => agyWindows(await json('gemini', ['usage', '--json']));
async function agyOpen(cwd, handlers, dir, born, { ms = 45000, spawn: run = open, kill: stop = kill } = {}) {
  const child = run('gemini', ['acp', ...(dir ? ['--gemini-dir', dir] : [])], { cwd, born }), c = rpc(child, handlers);
  try {
    await timed(acpInit(c, '0.1.0'), ms, 'Antigravity did not answer.');
    return { child, ...c, close: () => stop(child) };
  } catch (e) { stop(child); throw e; }
}
const geminiOnly = s => (s.models?.availableModels || []).filter(m => /^gemini/.test(m.modelId));
let agyAsked = 0;
// Any address on this computer or the home network in a request, so that it is never opened without asking.
const nearby = raw => { const links = JSON.stringify(raw).match(/https?:\/\/[^\s"'\\]+/gi) || []; return !links.length || links.some(l => { try { return near(new URL(l).hostname); } catch { return true; } }); };
function safeRead(cwd, file) { try { return !secret(String(file)) && !secret(path.relative(fs.realpathSync.native(cwd), inside(cwd, file))); } catch { return false; } }
const rawPaths = (raw, re) => Object.entries(raw).filter(([k]) => re.test(k)).flatMap(([, v]) => (Array.isArray(v) ? v : [v]).map(x => typeof x === 'string' ? x.trim() : typeof x?.path === 'string' ? x.path.trim() : '').filter(Boolean));
function geminiPermit(o) {
  return async (p, cur) => {
    if (!cur) return false;
    const t = p.toolCall || {}, file = t.kind === 'edit' ? t.locations?.[0]?.path : undefined;
    // Plait asks for its own tools itself, see engine.js. The whole call must look right, so that no other tool can pass by naming Plait in its input.
    const raw = t.rawInput || {}, plait = o.hub && t.name === 'call_mcp_tool' && raw.ServerName === 'plait' && /^[\w-]+$/.test(raw.ToolName) && Object.keys(raw).every(k => ['ServerName', 'ToolName', 'Arguments'].includes(k));
    const locs = (t.locations || []).map(l => typeof l?.path === 'string' ? l.path.trim() : '').filter(Boolean);
    const wants = [...locs, ...rawPaths(raw, /(file|path)s?$/i)];
    const reads = [...wants, ...rawPaths(raw, /(dir|directory|directories|folder|cwd|root)s?$/i)];
    return plait || (o.web === 'allow' && t.kind === 'fetch' && !nearby(raw)) || (o.consult && t.kind === 'edit' && locs.length > 0 && !!o.may?.(wants)) || (o.consult ? (t.kind === 'search' && reads.every(f => safeRead(o.cwd, f))) || (o.consult === 'agent' && t.kind === 'read' && locs.length > 0 && reads.every(f => safeRead(o.cwd, f))) : (await cur.on.ask({ kind: 'tool', name: (t.name || t.kind || 'Tool').replace(/_/g, ' '), detail: t.title || '', path: file, paths: t.kind === 'edit' ? wants : undefined, full: t.rawInput ? JSON.stringify(t.rawInput, null, 2) : t.title || '' })).ok);
  };
}
// light is a folder of Plait's own here: Antigravity reads plugins and rules from the folder it is given, and has no switch for them.
function gemini(o) {
  let conn; const brain = path.join(o.light || path.join(home, '.gemini'), 'antigravity-cli', 'brain');
  // What a command prints goes into a file of its own, made when the command starts.
  const log = (session, at) => { const d = path.join(brain, session, '.system_generated', 'tasks'); return fs.readdirSync(d).filter(f => f.endsWith('.log')).map(f => ({ p: path.join(d, f), at: fs.statSync(path.join(d, f)).birthtimeMs })).filter(x => x.at > at - 1000).sort((a, b) => a.at - b.at)[0]?.p; };
  const askQ = (u, cur) => {
    if (o.consult || !cur || !u?.toolCallId) return;
    const isQ = /^ask[ _]question$/i.test(u.name || '') || /^ask[ _]question$/i.test(u.title || '');
    const rawQ = Array.isArray(u.rawInput?.questions) ? u.rawInput.questions : null;
    if (!isQ || !rawQ?.length) return;
    const map = cur.askedQ ||= new Map();
    if (map.has(u.toolCallId)) return;
    const questions = rawQ.slice(0, 4).map((q, i) => ({
      id: String(q?.question || `Q${i + 1}`),
      text: String(q?.question || ''),
      many: !!(q?.is_multi_select || q?.multiSelect || q?.many),
      options: (Array.isArray(q?.options) ? q.options : []).slice(0, 5).map(opt =>
        typeof opt === 'string' ? { label: opt, note: '' } : { label: String(opt?.label || opt?.text || opt), note: String(opt?.note || opt?.description || '') }),
    })).filter(q => q.text);
    if (!questions.length) return;
    const ac = new AbortController(); map.set(u.toolCallId, ac);
    cur.on.ask({ kind: 'question', questions, signal: ac.signal }).then(a => {
      map.delete(u.toolCallId);
      if (a.gone || ac.signal.aborted || !conn || conn.dead) return;
      const reply = a.ok
        ? (questions.length === 1
          ? [].concat(a.answers?.[questions[0].id] || 'No answer').join(', ')
          : questions.map((q, i) => `Q${i + 1}: ${[].concat(a.answers?.[q.id] || 'No answer').join(', ')}`).join('\n'))
        : 'Skip the question. Decide yourself and say what you assumed.';
      conn.steer(reply, () => {}).catch(() => {});
    }).catch(() => { map.delete(u.toolCallId); });
  };
  const dropQ = (cur, id) => {
    if (!cur?.askedQ) return;
    if (id) { cur.askedQ.get(id)?.abort(); cur.askedQ.delete(id); return; }
    for (const ac of cur.askedQ.values()) ac.abort();
    cur.askedQ.clear();
  };
  conn = acpSession({
    label: 'Gemini', rpc, kill, clientVersion: '0.1.0', consult: !!o.consult, session: o.session, allowAlways: true, strictGuard: false, canSteer: true, hold: HOLD, patient: true,
    spawn: () => { if (o.light) fs.mkdirSync(o.light, { recursive: true }); return open('gemini', ['acp', ...(o.light ? ['--gemini-dir', o.light] : [])], { cwd: o.cwd }); },
    sessionParams: () => ({ cwd: o.cwd, mcpServers: acpMcp(o.hub), ...(o.system && { _meta: { antigravity: { systemPrompt: { append: o.system } } } }) }),
    async configure(c, s) {
      const own = geminiOnly(s), current = s.models?.currentModelId;
      // Antigravity can also serve other companies' models. Here "Gemini" must mean Gemini.
      const want = o.model || (own.length && !own.some(m => m.modelId === current) ? own[0].modelId : '');
      if (want) await c.call('session/set_model', { sessionId: s.sessionId, modelId: want });
      return want || current || '';
    },
    permit: geminiPermit(o),
    onToolCall: (u, cur) => { askQ(u, cur); cur.on.tool?.({ id: u.toolCallId, name: (u.name || u.kind || 'Tool').replace(/_/g, ' '), detail: (u.title || '').slice(0, 300), path: u.kind === 'edit' ? u.locations?.[0]?.path : undefined }); },
    onToolUpdate: (u, cur) => { askQ(u, cur); if (u.status === 'completed' || u.status === 'failed') dropQ(cur, u.toolCallId); },
    failText: u => JSON.stringify(u.rawOutput || u.content || ''),
    helpers: (on, getSession) => geminiHelpers(on, brain, getSession),
    away: { stays: u => (u.rawInput || u.args)?.IsDaemon === true, log: (...a) => { try { return log(...a); } catch { return ''; } } },
    // asking starts another program
    async onTurnEnd(on, out) { if (out || Date.now() - agyAsked > 300000) { agyAsked = Date.now(); on.usage?.(await agyUsage()); } },
    async onError(e, on) {
      // Its words decide. Asking for the figures takes seconds, so that is only waited for when they do not say until when.
      let limit = null; const sure = limits.spent(e.message), resets = limits.resetsAt(e.message);
      if (sure && resets) { limit = { resets }; agyUsage().then(w => on.usage?.(w)).catch(() => {}); }
      else if (sure || /quota|limit|exhaust|429/i.test(e.message)) { const w = await agyUsage(); on.usage?.(w); const out = w.find(x => x.left <= 0); if (out || sure) limit = { resets: out?.resets || null }; }
      return { error: e.message, missing: e.missing, limit, refused: !limit && refusal(e.message) };
    },
  });
  return conn;
}
async function agyInfo(cwd) {
  let commands = [];
  const c = await agyOpen(cwd, { note: (m, p) => { if (p.update?.sessionUpdate === 'available_commands_update') commands = p.update.availableCommands; } });
  try {
    const s = await within(c.call('session/new', { cwd, mcpServers: [] }).catch(e => ({ error: e.message })), 45000) || { error: 'Antigravity did not answer.' };
    if (s.error) return { state: /auth|login|sign/i.test(s.error) ? 'signin' : 'error', error: s.error, windows: [], commands: [], models: [], mcp: [], plugins: [] };
    const [windows, plugins, mcp] = await Promise.all([agyUsage(), json('gemini', ['plugin', 'list', '--json']), text('gemini', ['mcp', 'list'])]);
    return { state: 'ready', windows, commands: commands.map(x => ({ name: x.name, about: x.description })), models: [{ id: '', name: 'Default' }, ...geminiOnly(s).map(m => ({ id: m.modelId, name: m.name }))],
      mcp: [...mcp.split('\n').slice(1).map(l => l.trim().split(/\s{2,}/)).filter(x => x.length > 2).map(x => ({ name: x[0], on: x[2] === 'enabled', status: x[2], own: true, flips: true })), ...(plugins || []).flatMap(p => (p.mcpServers || []).map(n => ({ name: n, on: p.enabled, status: `from ${p.name}` })))],
      plugins: (plugins || []).map(p => ({ id: p.name, name: p.name, on: p.enabled })) };
  } finally { kill(c.child); }
}
// Only what is left of a plan, for "Check again": no plugins, tools or models, so it takes a fraction of the time. null when it could not be read.
const USAGE = {
  async claude(cwd) {
    const child = open('claude', [...CLAUDE_IO, '--setting-sources', '', '--strict-mcp-config', '--tools', '', '--disable-slash-commands'], { cwd }), ctl = claudeControl(child); eachLine(child, j => j.type === 'control_response' && ctl.got(j));
    try { const [, use] = await within(Promise.all([ctl.ask('initialize'), ctl.ask('get_usage')]), 25000) || []; return claudeWindows(use?.rate_limits); } finally { kill(child); }
  },
  async chatgpt() { const c = await codexOpen(); try { return codexWindows(await within(c.call('account/rateLimits/read'), 20000)); } finally { kill(c.child); } },
  gemini: () => agyUsage(),
};
async function usage(ai, cwd) { try { const w = await USAGE[ai]?.(cwd); return w?.length ? w : null; } catch { return null; } }

const INFO = { claude: claudeInfo, chatgpt: codexInfo, gemini: agyInfo, opencode: () => { if (!find('opencode')) throw Object.assign(new Error('opencode is not installed on this computer.'), { missing: true }); return opencode.info(text); } };
// What a program prints when it does not know a command, which says nothing to a person.
const ODD = /try '?--help'?|unrecognized subcommand|unexpected argument|unknown (command|option|flag)|flag provided but not defined/i;
async function info(ai, cwd) {
  try { return await INFO[ai](cwd); } catch (e) { return { state: e.missing ? 'missing' : 'error', error: ODD.test(e.message) ? `The ${PROGRAM[ai]} program on this computer is too old or damaged, and does not know what Plait asks for. Press Repair.` : e.message, windows: [], commands: [], models: [], mcp: [], plugins: [] }; }
}

module.exports = { find, PROGRAM, rpc, claudeControl, geminiPermit, codexOpen, agyOpen, connect, refusal, info, usage, codexLogin, kill, killAll, claudeWindows, codexWindows, agyWindows, toolLine, claudeView, codexView, nearby };
