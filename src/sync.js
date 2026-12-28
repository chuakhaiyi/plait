// Chats made outside Plait, in the AI programs on this computer. They are listed here and read when opened.
const fs = require('node:fs'), path = require('node:path'), { Worker } = require('node:worker_threads');

const chat = (ai, id, title, cwd, at, more) => ({ ai, id, title: String(title || '').replace(/\s+/g, ' ').trim() || 'Untitled chat', cwd: cwd || '', at: at || 0, ...more });

// own(): ids of sessions Plait made itself. changed(ai, list): the new list. grew(ai, id): this chat has new text.
function createSync({ ais, own, changed, grew, projects }) {
  let on = {}, focused = true, codex, codexUp, worker, idle, n = 0, busy = false; const wait = new Map(), lists = { claude: [], chatgpt: [], gemini: [] }, stops = {};
  const quiet = p => p.catch(() => {}); // sync is an extra: a program that is missing or signed out must not disturb the app

  function ask(name, arg) {
    clearTimeout(idle);
    if (!worker) {
      worker = new Worker(path.join(__dirname, 'claude-files.js'));
      worker.on('message', m => { const w = wait.get(m.n); wait.delete(m.n); m.error ? w?.no(new Error(m.error)) : w?.ok(m.ok); if (!wait.size) idle = setTimeout(rest, 20000); });
      worker.on('error', e => { for (const w of wait.values()) w.no(e); wait.clear(); worker = null; });
    }
    return new Promise((ok, no) => { wait.set(++n, { ok, no }); worker.postMessage({ n, name, arg }); });
  }
  function rest() { worker?.terminate(); worker = null; } // gives its memory back
  function publish(ai, list) {
    const mine = own(), next = list.filter(c => !mine.has(c.id)).sort((a, b) => b.at - a.at), old = new Map(lists[ai].map(c => [c.id, c.at]));
    const same = next.length === lists[ai].length && next.every((c, i) => lists[ai][i].id === c.id && lists[ai][i].at === c.at && lists[ai][i].title === c.title);
    lists[ai] = next; if (same) return;
    changed(ai, next); for (const c of next) if (old.has(c.id) && old.get(c.id) !== c.at) grew(ai, c.id);
  }

  const look = {
    async claude() { publish('claude', (await ask('list', { root: projects })).map(c => chat('claude', c.id, c.title, c.cwd, c.at, { file: c.file }))); },
    async chatgpt() {
      if (busy) return; busy = true;
      try {
        // modelProviders: [] means every provider. Without it, chats made through a custom one are left out.
        const r = await (await codexCall())('thread/list', { limit: 60, sortKey: 'updated_at', modelProviders: [], useStateDbOnly: true });
        publish('chatgpt', r.data.filter(t => t.originator !== 'plait' && !t.parentThreadId && !t.ephemeral).map(t => chat('chatgpt', t.id, t.name || t.preview.slice(0, 80), t.cwd, t.updatedAt * 1000)));
      } finally { busy = false; }
    },
    async gemini() { const c = await ais.agyOpen(process.cwd()); try { publish('gemini', (await c.call('session/list', {})).sessions.map(s => chat('gemini', s.sessionId, s.title, s.cwd, Date.parse(s.updatedAt)))); } finally { c.close(); } },
  };
  let held = false; // while Codex is updated, its program must not be open
  async function codexCall() {
    if (held) throw new Error('Codex is being updated.');
    codexUp ||= ais.codexOpen().then(c => { codex = c; c.child.on('close', () => { codex = codexUp = null; }); return c; }, e => { codexUp = null; throw e; });
    return (await codexUp).call;
  }
  const start = {
    claude() {
      let t; const root = projects || require('./claude-files').PROJECTS; if (!fs.existsSync(root)) return () => {};
      const w = fs.watch(root, { recursive: true }, (_, name) => { if (name && /^[^\\/]+[\\/][^\\/]+\.jsonl$/.test(name)) t ||= setTimeout(() => { t = null; quiet(look.claude()); }, 400); });
      w.on('error', () => {}); return () => { clearTimeout(t); w.close(); };
    },
    // Codex sends no news about other windows, so it is asked, and only while Plait is in front.
    chatgpt() { const t = setInterval(() => { if (focused) quiet(look.chatgpt()); }, 4000); return () => { clearInterval(t); codex?.close(); }; },
    // Listing starts a heavy program, so Antigravity is asked at start and when Plait comes back to the front.
    gemini() { let last = Date.now(); start.back = () => { if (Date.now() - last > 60000) { last = Date.now(); quiet(look.gemini()); } }; return () => { start.back = null; }; },
  };

  return {
    lists,
    use(next) {
      for (const ai of Object.keys(lists)) {
        if (next[ai] && !on[ai]) { stops[ai] = start[ai](); quiet(look[ai]()); }
        if (!next[ai] && on[ai]) { stops[ai]?.(); lists[ai] = []; changed(ai, []); }
      }
      on = { ...next };
    },
    hold(ai, yes) { if (ai !== 'chatgpt') return; held = yes; if (yes) codex?.close(); },
    focus(yes) { focused = yes; if (yes) { start.back?.(); if (on.chatgpt) quiet(look.chatgpt()); } else setTimeout(() => { if (!focused) codex?.close(); }, 60000).unref(); },
    // The visible text only: what the person wrote and what the AI answered.
    async read(ai, id) {
      const c = lists[ai].find(x => x.id === id); if (!c) throw new Error('That chat is no longer there.');
      if (ai === 'claude') return (await ask('read', { file: c.file, max: 400 })).items.map(({ r, t, at }) => ({ r, t, at }));
      if (ai === 'chatgpt') return (await (await codexCall())('thread/turns/list', { threadId: id, limit: 60 })).data.reverse().flatMap(t => t.items.map(i =>
        i.type === 'userMessage' ? { r: 'you', at: t.startedAt * 1000, t: i.content.filter(x => x.type === 'text').map(x => x.text).join('\n').trim() } : i.type === 'agentMessage' ? { r: 'ai', at: (t.completedAt || t.startedAt) * 1000, t: i.text } : null)).filter(m => m?.t);
      const out = [], a = await ais.agyOpen(c.cwd && fs.existsSync(c.cwd) ? c.cwd : process.cwd(), { note: (_, p) => {
        const u = p.update, r = { user_message_chunk: 'you', agent_message_chunk: 'ai' }[u?.sessionUpdate]; if (!r || u.content?.type !== 'text') return;
        if (out.at(-1)?.r === r) out.at(-1).t += u.content.text; else out.push({ r, t: u.content.text, at: c.at });
      } });
      try { await a.call('session/load', { sessionId: id, cwd: c.cwd, mcpServers: [] }); } finally { a.close(); }
      return out.filter(m => m.t.trim()).slice(-400);
    },
    close() { for (const ai in stops) stops[ai]?.(); rest(); },
  };
}
module.exports = { createSync };
