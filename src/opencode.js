// OpenCode, as an AI the user adds. Its free models only work through OpenCode's own program, so Plait runs that, over the Agent Client Protocol.
const path = require('node:path'), { randomUUID } = require('node:crypto');

// By OpenCode's own policy (opencode.ai/docs/zen, read 2026-12-28) these free models are not trained on what you send. The first one there is the default. Any other free model may learn from it.
const PRIVATE = ['deepseek-v4.1-flash-free', 'hy4-flash-free', 'mimo-v2.6-flash-free', 'muse-ember-1.1-free'];
const isPrivate = id => PRIVATE.includes(id.replace(/^opencode\//, ''));
// Never a paid one: that has to be the user's own choice.
const pickFree = ids => PRIVATE.map(x => 'opencode/' + x).find(x => ids.includes(x)) || '';

// "opencode models --verbose" prints each id on a line, with its facts as JSON under it.
function readModels(out) {
  const L = [];
  for (const [, id, body] of String(out).matchAll(/^(opencode(?:-go)?\/\S+)\r?\n(\{\r?\n[\s\S]*?\r?\n\})/gm)) {
    let m; try { m = JSON.parse(body); } catch { continue; }
    if (m.status && m.status !== 'active' || m.capabilities?.output && !m.capabilities.output.text) continue;
    const free = /^opencode\//.test(id) && m.cost?.input === 0 && m.cost?.output === 0;
    L.push({ id, name: String(m.name || id).replace(/ Free$/, ''), cost: free ? 'free' : /^opencode-go\//.test(id) ? 'go' : 'paid', ...(free && { learns: !isPrivate(id) }), ...(m.limit?.context && { room: m.limit.context }) });
  }
  return L.sort((a, b) => 'free,go,paid'.indexOf(a.cost) - 'free,go,paid'.indexOf(b.cost) || !!a.learns - !!b.learns);
}

// OpenCode does everything without asking unless it is told otherwise. This is an agent of Plait's own: all tools off, then the few it may use. The last rule that fits counts.
const AGENT = 'plait';
function setup(o) {
  const reads = !o.consult || o.consult === 'agent', web = o.web === 'off' ? 'deny' : 'ask';
  const permission = { '*': 'deny', ...(reads && { read: { '*': 'allow', '*.env': 'ask', '*.env.*': 'ask' }, glob: 'allow', grep: 'allow', list: 'allow' }), edit: !o.consult || o.may ? 'ask' : 'deny', bash: o.consult ? 'deny' : 'ask', webfetch: web, external_directory: o.consult ? 'deny' : 'ask', ...(o.hub && { 'plait_*': 'allow' }) }; // Plait asks for its own tools itself
  const env = { ...process.env }; for (const k in env) if (/^OPENCODE_(PERMISSION|CONFIG\w*)$/i.test(k)) delete env[k];
  return {
    ...env, OPENCODE_CONFIG_CONTENT: JSON.stringify({ share: 'disabled', autoupdate: false, snapshot: false, default_agent: AGENT, experimental: { continue_loop_on_deny: true, mcp_timeout: 7200000 },
      agent: { title: { disable: true }, [AGENT]: { mode: 'primary', description: 'Plait', prompt: o.system || 'Answer in Markdown.', permission } } }),
    // A folder's own settings can start programs and loosen the rules, so they are not read.
    OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_EXTERNAL_SKILLS: '1', OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_LSP_DOWNLOAD: '1',
  };
}

// OpenCode's service refuses its free models a bare question without the usual tools. That is its rule to make, so Plait does not try to get around it.
const FREE = /^opencode\/(big-pickle|.*-free)$/, NO_SIDE = 'OpenCode’s free models do not answer questions on the side. Switch this chat to OpenCode, or choose one of its paid models in Settings.';
const LIMIT = /rate.?limit|too many requests|\b429\b|quota|usage limit|limit (reached|exceeded)|free (usage|tier).{0,30}(limit|exceed)/i;

// tools: { open, rpc, kill, nearby, refusal } from ais.js.
function connect(o, { open, rpc, kill, nearby, refusal }) {
  let child, c, cur = null, session, model = ''; const conn = { dead: false }, allowed = new Set();
  const end = r => { const x = cur; cur = null; x?.resolve({ model, ...r }); };
  const request = async (method, p) => {
    if (method !== 'session/request_permission') throw new Error('Not supported');
    const t = p.toolCall || {}, raw = t.rawInput || {}, paths = (t.locations || []).map(l => l.path), edit = t.kind === 'edit', web = t.kind === 'fetch' || typeof raw.url === 'string';
    let ok = false;
    if (!cur) ok = false;
    else if (web && o.web === 'allow' && !nearby(raw)) ok = true;
    else if (o.consult) ok = edit && paths.length > 0 && !!o.may?.(paths);
    else {
      const d = edit && t.content?.length === 1 && t.content[0].type === 'diff' ? t.content[0] : null;
      ok = (await cur.on.ask({ kind: 'tool', name: edit ? 'Edit' : t.kind === 'execute' ? 'Command' : web ? 'Open a page' : t.kind === 'read' ? 'Read' : String(t.title || 'Tool').replace(/_/g, ' '), detail: edit ? path.basename(paths[0] || '') : '', path: edit ? paths[0] : undefined, paths: edit ? paths : undefined,
        full: raw.diff || raw.command || raw.url || (Object.keys(raw).length ? JSON.stringify(raw, null, 2) : paths.join('\n') || String(t.title || '')), ...(d && { edit: { path: d.path, now: d.newText } }) })).ok;
    }
    if (ok && t.toolCallId) allowed.add(t.toolCallId);
    const choice = (p.options || []).find(x => x.kind === (ok ? 'allow_once' : 'reject_once'));
    return { outcome: choice ? { outcome: 'selected', optionId: choice.optionId } : { outcome: 'cancelled' } };
  };
  const note = (method, p) => {
    const u = p.update; if (method !== 'session/update' || !u || !cur?.asked) return;
    if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') return cur.on.text(u.content.text);
    if (u.sessionUpdate !== 'tool_call_update') return;
    const raw = u.rawInput || {}, id = u.toolCallId;
    if (u.status === 'in_progress' && !cur.seen.has(id)) { // the first notice of a tool does not say yet what it is for
      cur.seen.set(id, u.kind); const file = u.locations?.[0]?.path, own = /^plait_/.test(u.title || '');
      cur.on.tool?.({ id, name: own ? u.title.replace(/^plait_/, 'plait: ').replace(/_/g, ' ') : ({ execute: 'Command', edit: 'Edit', read: 'Read', fetch: 'Open a page', search: 'Search' })[u.kind] || String(u.title || 'Tool').replace(/_/g, ' '), detail: String(raw.command || raw.url || raw.pattern || (file && u.kind !== 'search' ? path.basename(file) : '')).slice(0, 300), path: u.kind === 'edit' ? file : undefined });
    }
    // Belt and braces: if a version of OpenCode ever stops asking, it does not get to go on.
    if (u.status === 'completed' && ['edit', 'execute'].includes(cur.seen.get(id)) && !allowed.has(id)) { end({ ok: false, error: 'OpenCode changed something without asking Plait first, so Plait stopped it. Look at what it did, and update Plait before you use OpenCode again.' }); return conn.close(); }
    if (u.status === 'failed') cur.on.result?.(id, false, String(u.rawOutput?.error || u.content?.[0]?.content?.text || ''));
  };
  const ready = (async () => {
    child = open('opencode', ['acp', '--pure', '--print-logs', '--log-level', 'ERROR', '--cwd', o.cwd], { cwd: o.cwd, env: setup(o) }); c = rpc(child, { request, note });
    // When the free use is gone OpenCode goes on trying without a word. Only its log says so.
    child.stderr?.on('data', d => { if (cur && /usage limit reached/i.test(d)) { end({ ok: false, error: 'The free use of this OpenCode model is used up for now.', limit: { resets: null } }); conn.close(); } });
    child.on('error', () => { conn.dead = true; }).on('close', () => { conn.dead = true; end({ ok: false, error: child.errors.trim().split('\n').at(-1) || 'OpenCode closed before it finished.' }); });
    await c.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'plait', version: '1' } });
    const at = { cwd: o.cwd, mcpServers: o.hub ? [{ type: 'http', name: 'plait', url: o.hub.url, headers: [{ name: 'Authorization', value: `Bearer ${o.hub.token}` }] }] : [] };
    const s = o.session ? { sessionId: o.session, ...(await c.call('session/resume', { sessionId: o.session, ...at })) } : await c.call('session/new', at);
    session = s.sessionId; let opts = s.configOptions || []; const opt = id => opts.find(x => x.id === id), has = (id, v) => opt(id)?.options?.some(x => x.value === v);
    const set = async (configId, value) => { opts = (await c.call('session/set_config_option', { sessionId: session, configId, value })).configOptions || opts; if (opt(configId)?.currentValue !== value) throw new Error(`OpenCode did not accept Plait's settings (${configId}).`); };
    if (!has('mode', AGENT)) throw new Error('This version of OpenCode does not take the safety rules Plait gives it, so Plait does not use it. Update OpenCode or Plait.');
    const want = o.model || pickFree((opt('model')?.options || []).map(x => x.value));
    if (!want) throw new Error('OpenCode has no free model right now that keeps your messages private. Choose a model for it in Settings.');
    if (o.consult && o.consult !== 'agent' && FREE.test(want)) throw new Error(NO_SIDE);
    await set('model', want); if (opt('mode').currentValue !== AGENT) await set('mode', AGENT);
    if (o.effort && has('effort', o.effort) && opt('effort').currentValue !== o.effort) await set('effort', o.effort);
    model = want;
  })();
  ready.catch(() => {});
  conn.turn = (text, on) => new Promise(resolve => {
    const x = cur = { on, resolve, seen: new Map() };
    (async () => {
      await ready; if (cur !== x) return; if (!o.consult) on.session?.(session); x.asked = true;
      const r = await c.call('session/prompt', { sessionId: session, messageId: randomUUID(), prompt: [{ type: 'text', text }] }), u = r.usage || {}, ok = r.stopReason === 'end_turn'; if (cur !== x) return;
      end({ ok, error: ok ? '' : `OpenCode stopped: ${r.stopReason}`, tokens: { in: (u.inputTokens || 0) + (u.cachedReadTokens || 0), cached: u.cachedReadTokens || 0, out: (u.outputTokens || 0) + (u.thoughtTokens || 0) } });
    })().catch(e => {
      if (cur !== x) return; const why = [e.message, e.data?.message, typeof e.data === 'string' && e.data].filter(Boolean).join(': ');
      end({ ok: false, error: why, missing: e.missing, limit: LIMIT.test(why) ? { resets: null } : null, refused: !LIMIT.test(why) && refusal(why) }); conn.close();
    });
  });
  conn.close = () => { conn.dead = true; end({ ok: false, error: 'Stopped.' }); kill(child); };
  return conn;
}

async function info(text) {
  const none = { windows: [], commands: [], mcp: [], plugins: [] }, L = readModels(await text('opencode', ['models', '--verbose']));
  if (!L.length) return { ...none, state: 'error', error: 'OpenCode did not list any of its models. Open it once in a terminal, then check again.', models: [] };
  return { ...none, state: 'ready', models: [{ id: '', name: 'Default', cost: 'free', learns: false }, ...L] };
}

module.exports = { connect, info, readModels, pickFree, setup, AGENT };
