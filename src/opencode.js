// OpenCode, as an AI the user adds. Its free models only work through OpenCode's own program, so Plait runs that, over the Agent Client Protocol.
const path = require('node:path'), { openCodeHelpers } = require('./helpers'), { steps, view, acpView, acpMcp, acpSession } = require('./acp'), limits = require('./limits');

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
const AGENT = 'plait', HELPER = 'plait-helper';
function setup(o) {
  const reads = !o.consult || o.consult === 'agent', web = o.web === 'off' ? 'deny' : 'ask';
  const permission = { '*': 'deny', ...(reads && { read: { '*': 'allow', '*.env': 'ask', '*.env.*': 'ask' }, glob: 'allow', grep: 'allow', list: 'allow' }), edit: !o.consult || o.may ? 'ask' : 'deny', bash: o.consult ? 'deny' : 'ask', webfetch: web, external_directory: o.consult ? 'deny' : 'ask', ...(o.hub && { 'plait_*': 'allow' }), ...(!o.consult && { task: { '*': 'deny', [HELPER]: 'allow' } }) }; // Plait asks for its own tools itself
  const env = { ...process.env }; for (const k in env) if (/^OPENCODE_(PERMISSION|CONFIG\w*)$/i.test(k)) delete env[k];
  return {
    ...env, OPENCODE_CONFIG_CONTENT: JSON.stringify({ share: 'disabled', autoupdate: false, snapshot: false, default_agent: AGENT, experimental: { continue_loop_on_deny: true, mcp_timeout: 7200000 },
      agent: { title: { disable: true }, [AGENT]: { mode: 'primary', description: 'Plait', prompt: o.system || 'Answer in Markdown.', permission },
        // Its questions would not reach Plait, so a helper gets only what never needs one: looking at files of the folder.
        ...(!o.consult && { [HELPER]: { mode: 'subagent', description: 'Looks things up in the files of the folder and reports back. It cannot change anything, run commands or open the web.', prompt: 'You help another AI with one part of its work. Do only that part, then report what you found, with file names and line numbers. You can only read.', permission: { '*': 'deny', read: { '*': 'allow', '*.env': 'deny', '*.env.*': 'deny' }, glob: 'allow', grep: 'allow', list: 'allow', external_directory: 'deny' } } }) } }),
    // A folder's own settings can start programs and loosen the rules, so they are not read.
    OPENCODE_DISABLE_PROJECT_CONFIG: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_EXTERNAL_SKILLS: '1', OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_LSP_DOWNLOAD: '1',
  };
}

// OpenCode's service refuses its free models a bare question without the usual tools. That is its rule to make, so Plait does not try to get around it.
const FREE = /^opencode\/(big-pickle|.*-free)$/, NO_SIDE = 'OpenCode’s free models do not answer questions on the side. Switch this chat to OpenCode, or choose one of its paid models in Settings.';
const LIMIT = /rate.?limit|too many requests|\b429\b|quota|usage limit|limit (reached|exceeded)|free (usage|tier).{0,30}(limit|exceed)/i;

// tools: { open, rpc, kill, nearby, refusal } from ais.js.
function connect(o, { open, rpc, kill, nearby, refusal }) {
  return acpSession({
    label: 'OpenCode', rpc, kill, consult: !!o.consult, session: o.session, strictGuard: true, messageId: true,
    spawn: () => open('opencode', ['acp', '--pure', '--print-logs', '--log-level', 'ERROR', '--cwd', o.cwd], { cwd: o.cwd, env: setup(o) }),
    // When the free use is gone OpenCode goes on trying without a word. Only its log says so.
    onChild: (child, { end, close, active }) => child.stderr?.on('data', d => { if (active() && /usage limit reached/i.test(d)) { end({ ok: false, error: 'The free use of this OpenCode model is used up for now.', limit: { resets: null } }); close(); } }),
    closeError: child => child.errors.trim().split('\n').at(-1),
    sessionParams: () => ({ cwd: o.cwd, mcpServers: acpMcp(o.hub) }),
    async configure(c, s) {
      let opts = s.configOptions || []; const opt = id => opts.find(x => x.id === id), has = (id, v) => opt(id)?.options?.some(x => x.value === v);
      const set = async (configId, value) => { opts = (await c.call('session/set_config_option', { sessionId: s.sessionId, configId, value })).configOptions || opts; if (opt(configId)?.currentValue !== value) throw new Error(`OpenCode did not accept Plait's settings (${configId}).`); };
      if (!has('mode', AGENT)) throw new Error('This version of OpenCode does not take the safety rules Plait gives it, so Plait does not use it. Update OpenCode or Plait.');
      const want = o.model || pickFree((opt('model')?.options || []).map(x => x.value));
      if (!want) throw new Error('OpenCode has no free model right now that keeps your messages private. Choose a model for it in Settings.');
      if (o.consult && o.consult !== 'agent' && FREE.test(want)) throw new Error(NO_SIDE);
      await set('model', want); if (opt('mode').currentValue !== AGENT) await set('mode', AGENT);
      if (o.effort && has('effort', o.effort) && opt('effort').currentValue !== o.effort) await set('effort', o.effort);
      return want;
    },
    async permit(p, cur) {
      if (!cur) return false;
      const t = p.toolCall || {}, raw = t.rawInput || {}, paths = (t.locations || []).map(l => l.path), kind = t.kind || (t.toolCallId && cur.kinds.get(t.toolCallId)), edit = kind === 'edit', web = kind === 'fetch' || (!kind && typeof raw.url === 'string' && !raw.command && !raw.diff && !paths.length && !t.content?.length);
      if (web && o.web === 'allow' && !nearby(raw)) return true;
      if (o.consult) return edit && paths.length > 0 && !!o.may?.(paths);
      const d = edit && t.content?.length === 1 && t.content[0].type === 'diff' ? t.content[0] : null;
      return (await cur.on.ask({ kind: 'tool', name: edit ? 'Edit' : kind === 'execute' ? 'Command' : web ? 'Open a page' : kind === 'read' ? 'Read' : String(t.title || 'Tool').replace(/_/g, ' '), detail: edit ? path.basename(paths[0] || '') : '', path: edit ? paths[0] : undefined, paths: edit ? paths : undefined,
        full: raw.diff || raw.command || raw.url || (Object.keys(raw).length ? JSON.stringify(raw, null, 2) : paths.join('\n') || String(t.title || '')), ...(d && { edit: { path: d.path, now: d.newText } }) })).ok;
    },
    onToolUpdate(u, cur) {
      const raw = u.rawInput || {}, id = u.toolCallId;
      if (u.status === 'in_progress' && !cur.seen.has(id)) { // the first notice of a tool does not say yet what it is for
        cur.seen.set(id, u.kind); const file = u.locations?.[0]?.path, own = /^plait_/.test(u.title || '');
        cur.on.tool?.({ id, name: own ? u.title.replace(/^plait_/, 'plait: ').replace(/_/g, ' ') : ({ execute: 'Command', edit: 'Edit', read: 'Read', fetch: 'Open a page', search: 'Search' })[u.kind] || String(u.title || 'Tool').replace(/_/g, ' '), detail: String(raw.command || raw.url || raw.pattern || (file && u.kind !== 'search' ? path.basename(file) : '')).slice(0, 300), path: u.kind === 'edit' ? file : undefined });
      }
    },
    helpers: (on, getSession) => openCodeHelpers(on, getSession),
    onError(e) {
      const why = [e.message, e.data?.message, typeof e.data === 'string' && e.data].filter(Boolean).join(': ');
      return { error: why, missing: e.missing, limit: LIMIT.test(why) ? { resets: limits.resetsAt(why) } : null, refused: !LIMIT.test(why) && refusal(why) };
    },
  });
}

async function info(text) {
  const none = { windows: [], commands: [], mcp: [], plugins: [] }, L = readModels(await text('opencode', ['models', '--verbose']));
  if (!L.length) { const v = (await text('opencode', ['--version'])).match(/(\d+)\.\d+/)?.[1]; if (v >= 2) return { ...none, state: 'error', error: 'This computer has OpenCode 2, which Plait does not work with yet. Press Repair to add version 1 beside it. Yours stays as it is.', models: [] }; }
  if (!L.length) return { ...none, state: 'error', error: 'OpenCode did not list any of its models. Open it once in a terminal, then check again.', models: [] };
  return { ...none, state: 'ready', models: [{ id: '', name: 'Default', cost: 'free', learns: false }, ...L] };
}

module.exports = { connect, info, readModels, pickFree, setup, AGENT, steps, view, acpView };
