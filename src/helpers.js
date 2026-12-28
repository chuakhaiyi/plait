// The helpers an AI program starts by itself, told in one way for every vendor, so that each one can be opened as a thread.
// on.helper(id, x), where x is one of
//   { open: { title, task, model, stop } }   stop: whether this one can be ended alone
//   { tool: { name, detail, path } }         what it does now
//   { say: text }                            something it said on the way
//   { again: true }                          it was finished and works again
//   { end: { ok, report, error } }           a later end only adds a fuller report
// Everything here is read, never asked for: when a vendor changes its records, a helper still shows its start and its end.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const str = v => typeof v === 'string' ? v : '', words = s => str(s).replace(/[_-]+/g, ' ').trim(), first = (...L) => L.find(x => typeof x === 'string' && x.trim()) || '';
const texts = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => str(x?.text)).filter(Boolean).join('\n\n') : '';

// Keeps which helpers are out, and drops what makes no sense, such as a step of one that never started.
function crew(on) {
  const all = new Map();
  const tell = (id, x) => { const k = all.get(id); if (!k) return; if (k.done && (x.tool || x.say)) { k.done = false; on.helper?.(id, { again: true }); } on.helper?.(id, x); };
  return {
    has: id => all.has(id), get: id => all.get(id), out: () => [...all.values()].filter(k => !k.done).length,
    open(id, x, more) { if (!id || all.has(id)) { if (more) Object.assign(all.get(id) || {}, more); return; } all.set(id, { ...more, done: false }); on.helper?.(id, { open: { title: first(x.title, 'Helper').trim().slice(0, 120), task: str(x.task).slice(0, 40000), model: str(x.model), stop: !!x.stop } }); },
    tool(id, name, detail, file) { tell(id, { tool: { name: words(name) || 'Tool', detail: str(detail).replace(/\s+/g, ' ').slice(0, 300), ...(file && { path: file }) } }); },
    say(id, t) { if (str(t).trim()) { const k = all.get(id); if (k) k.said = t; tell(id, { say: t }); } },
    end, // passed on by itself, so it leans on no `this`
    close(ok = true) { for (const [id, k] of all) if (!k.done) end(id, { ok, error: ok ? '' : 'Ended with the answer.' }); }, // the answer is over, so nothing is out any more
  };
  function end(id, x) { const k = all.get(id); if (!k) return; const again = k.done; k.done = true; if (again && !x.report) return; on.helper?.(id, { end: { ok: x.ok !== false, report: first(x.report, k.said), error: str(x.error) } }); }
}

/* ---------- Claude ---------- */
// The tool call opens a helper. One in the background goes on after its call and after the answer, and says so itself when it is done.
function claudeHelpers(line) {
  let c = crew({}); const parts = j => Array.isArray(j.message?.content) ? j.message.content : [];
  return {
    turn(on) { c = crew(on); }, out: () => c.out(), close: ok => c.close(ok), task: id => c.get(id)?.task, mine: name => /^(Agent|Task)$/.test(name),
    got(j) {
      const up = j.parent_tool_use_id;
      if (j.type === 'system' && j.tool_use_id && (j.task_type === 'local_agent' || c.has(j.tool_use_id))) {
        if (j.subtype === 'task_started') c.open(j.tool_use_id, { title: j.description, task: j.prompt, stop: true }, { task: j.task_id, away: !!j.is_backgrounded });
        if (j.subtype === 'task_notification') { const k = c.get(j.tool_use_id); if (k?.away || j.status !== 'completed') c.end(j.tool_use_id, { ok: j.status === 'completed', report: j.status === 'completed' ? j.summary : '', error: j.status === 'stopped' ? 'Stopped.' : j.status === 'completed' ? '' : first(j.summary, 'It failed.') }); }
        return;
      }
      if (j.type === 'assistant') for (const x of parts(j)) {
        if (x?.type === 'tool_use' && this.mine(x.name)) c.open(x.id, { title: x.input?.description, task: x.input?.prompt, stop: true });
        if (!up || !c.has(up)) continue;
        if (x?.type === 'text') c.say(up, x.text); else if (x?.type === 'tool_use' && !this.mine(x.name)) { const t = line(x.name, x.input); c.tool(up, t.name, t.detail, t.path); }
      }
      if (j.type === 'user') for (const x of parts(j)) {
        if (x?.type !== 'tool_result' || !c.has(x.tool_use_id)) continue; const r = j.tool_use_result, k = c.get(x.tool_use_id);
        if (r?.isAsync || r?.status === 'async_launched') { k.away = true; continue; }
        c.end(x.tool_use_id, x.is_error ? { ok: false, error: texts(x.content).slice(0, 300) } : { report: texts(r?.content) });
      }
    },
  };
}

/* ---------- ChatGPT, through Codex ---------- */
// Every helper is a thread of its own in the same connection. Newer versions announce it as an activity, older ones as a tool call.
function codexHelpers(on) {
  const c = crew(on), turns = new Map();
  return {
    has: c.has, out: c.out, close: c.close, turn: id => turns.get(id),
    got(method, p) {
      const i = p.item, id = p.threadId;
      if (i?.type === 'subAgentActivity' && i.kind === 'started') return c.open(i.agentThreadId, { title: words(str(i.agentPath).split('/').pop()), model: i.model });
      if (i?.type === 'collabAgentToolCall' && method === 'item/completed' && /^spawn/i.test(i.tool)) for (const x of i.receiverThreadIds || []) c.open(x, { title: str(i.prompt).split(/[.\n]/)[0].slice(0, 80), task: i.prompt, model: i.model });
      if (!c.has(id)) return;
      if (method === 'turn/started') turns.set(id, p.turn?.id);
      if (method === 'item/started' && i) {
        if (i.type === 'commandExecution') c.tool(id, 'Command', i.command); else if (i.type === 'webSearch') c.tool(id, 'Web search', i.query); else if (i.type === 'mcpToolCall') c.tool(id, `${i.server}: ${i.tool}`);
        else if (i.type === 'fileChange') for (const f of i.changes || []) c.tool(id, 'Edit', path.basename(str(f.path)), f.path);
      }
      if (method === 'item/completed' && i?.type === 'agentMessage') c.say(id, i.text);
      if (method === 'turn/completed') { const ok = p.turn?.status === 'completed'; c.end(id, { ok, error: ok ? '' : first(p.turn?.error?.message, 'Stopped.') }); }
    },
  };
}

/* ---------- Gemini, through Antigravity ---------- */
// The connection only tells that a helper was started. What it does is in the record Antigravity keeps of it, one line for each step.
const unquote = v => { if (typeof v !== 'string') return v; try { const x = JSON.parse(v); return typeof x === 'string' ? x : v; } catch { return v; } }, plain = s => str(s).replace(/\s+/g, ' ').trim();
function tail(file) {
  let at = 0, rest = Buffer.alloc(0);
  return () => {
    let fd; try { fd = fs.openSync(file, 'r'); } catch { return []; }
    try { const size = fs.fstatSync(fd).size; if (size < at) { at = 0; rest = Buffer.alloc(0); } if (size === at) return []; const b = Buffer.alloc(Math.min(size - at, 4e6)); at += fs.readSync(fd, b, 0, b.length, at); rest = Buffer.concat([rest, b]); }
    finally { fs.closeSync(fd); }
    const end = rest.lastIndexOf(10); if (end < 0) return []; const L = rest.subarray(0, end).toString('utf8').split('\n'); rest = rest.subarray(end + 1); // cut at a whole line, so no letter is split
    return L.flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  };
}
function geminiStep(c, id, j) {
  if (j.source !== 'MODEL' || j.type !== 'PLANNER_RESPONSE') return; const calls = Array.isArray(j.tool_calls) ? j.tool_calls : [];
  c.say(id, j.content);
  for (const t of calls) {
    const a = Object.fromEntries(Object.entries(t?.args || {}).map(([k, v]) => [k, unquote(v)]));
    if (t.name === 'send_message') { c.say(id, a.Message); c.get(id).report = str(a.Message); continue; } // its report to the one that started it
    const file = first(a.TargetFile, a.AbsolutePath, a.Path, a.FilePath, a.File), writes = /^(write|edit|replace|create|multi)/i.test(t.name);
    c.tool(id, t.name, first(a.CommandLine, a.Command, a.Query, a.Url, file && path.basename(file), a.DirectoryPath, a.SearchPath, a.Role), writes && file ? file : undefined);
  }
  if (!calls.length && j.status === 'DONE') c.end(id, { report: c.get(id).report }); // nothing left to call: it is done
}
// brain: the folder of records. session(): the id of the conversation that starts them.
function geminiHelpers(on, brain, session, every = 700) {
  const c = crew(on), waiting = [], open = new Map(), logs = id => path.join(brain, id, '.system_generated'); let timer;
  function claim() {
    const dir = path.join(logs(session()), 'subagents'); let L; try { L = fs.readdirSync(dir).filter(f => /^[\w-]+\.json$/.test(f)); } catch { return; }
    for (const f of L) {
      const kid = f.slice(0, -5); if (open.has(kid)) continue; let role = '', said = ''; try { role = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).subagentDescriptor?.role || ''; } catch { continue; }
      let same = waiting.filter(w => w.role === role); if (!same.length) { open.set(kid, null); continue; } // from an earlier answer
      if (same.length > 1) { said = plain(tail(path.join(logs(kid), 'logs', 'transcript_full.jsonl'))().slice(0, 4).map(j => j.content).join(' ')); if (!said) continue; const m = same.filter(w => said.includes(plain(w.task).slice(0, 400))); if (m.length) same = m; }
      waiting.splice(waiting.indexOf(same[0]), 1); open.set(kid, { id: same[0].id, read: tail(path.join(logs(kid), 'logs', 'transcript_full.jsonl')) });
    }
  }
  const look = () => { try { if (waiting.length) claim(); for (const k of open.values()) if (k) for (const j of k.read()) geminiStep(c, k.id, j); } catch { /* a record of another shape: start and end are still shown */ } };
  // Helpers of earlier answers are known before the first new one, so that an old record is never taken for it.
  try { for (const f of fs.readdirSync(path.join(logs(session()), 'subagents'))) if (f.endsWith('.json')) open.set(f.slice(0, -5), null); } catch { /* none yet */ }
  return {
    out: c.out, mine: u => (u?.name || u?.title) === 'invoke_subagent',
    got(u) {
      if (!this.mine(u) || c.has(u.toolCallId)) { if (u?.sessionUpdate === 'tool_call_update' && u.status === 'failed' && c.has(u.toolCallId)) c.end(u.toolCallId, { ok: false, error: 'It could not be started.' }); return; }
      const a = u.rawInput || u.args || {}, role = str(a.Role); c.open(u.toolCallId, { title: first(role, words(a.TypeName)), task: a.Prompt }); waiting.push({ id: u.toolCallId, role, task: str(a.Prompt) });
      if (!timer) { timer = setInterval(look, every); timer.unref?.(); }
    },
    close(ok) { if (timer) { clearInterval(timer); timer = null; look(); } c.close(ok); },
  };
}

/* ---------- OpenCode ---------- */
// The connection has the start and the report. The steps between are read from its own database, and only read.
const CODE_DB = () => path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'opencode', 'opencode.db');
function openCodeHelpers(on, session, file = CODE_DB(), every = 900) {
  const c = crew(on), waiting = [], open = new Map(), since = Date.now() - 2000; let timer, db;
  const isMine = u => /^(task|agent)$/.test(u?.title || '') || !!u?.rawInput?.subagent_type;
  function look() {
    try {
      if (!db) { const { DatabaseSync } = require('node:sqlite'); db = new DatabaseSync(file, { readOnly: true }); }
      if (waiting.length) for (const s of db.prepare('select id, title from session where parent_id = ? and time_created > ? order by time_created').all(session(), since)) { if (open.has(s.id)) continue; const i = waiting.findIndex(w => str(s.title).startsWith(w.title)); if (i >= 0) open.set(s.id, { id: waiting.splice(i, 1)[0].id, seen: new Set() }); }
      for (const [sid, k] of open) if (!c.get(k.id)?.done) for (const x of db.prepare('select id, data from part where session_id = ? order by time_created, id').all(sid)) {
        if (k.seen.has(x.id)) continue; let d; try { d = JSON.parse(x.data); } catch { continue; } if (d.type !== 'tool') continue; const i = d.state?.input || {}; if (d.state?.status === 'pending') continue;
        k.seen.add(x.id); c.tool(k.id, d.tool, first(i.command, i.pattern, i.url, i.query, i.filePath && path.basename(i.filePath), i.path, i.description), /^(write|edit)$/.test(d.tool) ? i.filePath : undefined);
      }
    } catch { /* not there, busy, or of another shape */ }
  }
  return {
    out: c.out, mine: isMine, has: c.has,
    got(u) {
      const id = u?.toolCallId, i = u?.rawInput || {};
      if (!c.has(id)) { if (!isMine(u) || !i.prompt) return; c.open(id, { title: i.description, task: i.prompt }); waiting.push({ id, title: str(i.description) }); if (!timer) { timer = setInterval(look, every); timer.unref?.(); } return; }
      if (u.status === 'completed') { look(); const t = str(u.rawOutput?.output) || str(u.content?.[0]?.content?.text); c.end(id, { report: (/<task_result>\s*([\s\S]*?)\s*<\/task_result>/.exec(t)?.[1] ?? t).trim() }); }
      if (u.status === 'failed') c.end(id, { ok: false, error: first(u.rawOutput?.error, u.content?.[0]?.content?.text, 'It failed.').slice(0, 300) });
    },
    close(ok) { clearInterval(timer); timer = null; c.close(ok); try { db?.close(); } catch { /* closed */ } db = null; },
  };
}
module.exports = { crew, claudeHelpers, codexHelpers, geminiHelpers, openCodeHelpers, tail };
