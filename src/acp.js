// Shared Agent Client Protocol (ACP v1) session core used by CLI backends such as OpenCode and Antigravity.
const { randomUUID } = require('node:crypto'), { acpPictures } = require('./shots'), limits = require('./limits');

/* What an AI shows of its work, for every vendor. It is never part of the answer, and anything unexpected in it is skipped. */
const STATE = { completed: 'done', inProgress: 'now', in_progress: 'now', pending: 'todo' };
// null when there is nothing usable, so that a broken plan does not wipe the last good one. A long plan loses its oldest finished steps first.
function steps(list, name) {
  if (!Array.isArray(list)) return null;
  const L = list.filter(x => typeof x?.[name] === 'string' && x[name].trim() && Object.hasOwn(STATE, x.status)).map(x => ({ t: x[name].trim().slice(0, 200), state: STATE[x.status] }));
  let over = L.length - 20;
  return L.length || !list.length ? L.filter(x => !(over > 0 && x.state === 'done' && over--)).slice(0, 20) : null;
}
// rest(): the thought has ended. A new id also starts a new thought.
function view(on) {
  let said = false, gap = false, last, was;
  return {
    think(text, id) { if (typeof text !== 'string' || !text) return; const fresh = said && (gap || id !== last); said = true; gap = false; last = id; on.think?.(fresh ? '\n\n' + text : text); },
    rest() { gap = true; },
    plan(list) { const now = JSON.stringify(list); if (!list || now === was) return; was = now; on.plan?.(list); },
  };
}
// The Agent Client Protocol, version 1. messageId is optional there, so an answer or a tool also ends a thought.
function acpView(on) {
  const v = view(on);
  return u => {
    if (u?.sessionUpdate === 'agent_thought_chunk' && u.content?.type === 'text') v.think(u.content.text, u.messageId);
    if (u?.sessionUpdate === 'agent_message_chunk' || u?.sessionUpdate === 'tool_call') v.rest();
    if (u?.sessionUpdate === 'plan') v.plan(steps(u.entries, 'content'));
  };
}

const acpMcp = hub => hub ? [{ type: 'http', name: 'plait', url: hub.url, headers: [{ name: 'Authorization', value: `Bearer ${hub.token}` }] }] : [];
const acpInit = (c, version = '1') => c.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'plait', version } });

// Shared ACP v1 connection: JSON-RPC handshake, session/new or session/resume, permission gating,
// session/update routing, optional unapproved edit/execute kill-switch, and turn/steer lifecycle.
function acpSession({
  label, rpc, kill, spawn, clientVersion = '1', onChild, session: resumeId, sessionParams, configure,
  permit, allowAlways = false, strictGuard = false, guardError, onToolCall, onToolUpdate, failText,
  helpers, messageId = false, canSteer = false, hold = 0, patient = false, onTurnEnd, onError, closeError, consult = false, away: leaves,
}) { // leaves: this program goes on with a command while the AI talks on, and answers again when it ends. { stays(u): it is a server, log(session, at): the file it prints to }
  let child, c, cur = null, session, model = '';
  const conn = { dead: false };
  // A used-up quota can come as if it were the answer. So words that begin with a warning sign wait until it is clear what they are.
  const free = x => { const t = x.held; x.held = ''; if (t) x.on.text(t); };
  const hear = (x, text) => { if (!x.held && !limits.warns(text)) return x.on.text(text); x.held += text; if (x.held.length > limits.MOST) free(x); };
  const end = r => { const x = cur; if (!x) return; const out = limits.notice(x.held); if (out) r = { ...r, ok: false, error: out, limit: r.limit || { resets: limits.resetsAt(out) } }; else free(x); if (x.askedQ) { for (const ac of x.askedQ.values()) ac.abort(); x.askedQ.clear(); } x.kids?.close(r.ok); cur = null; x.resolve({ model, ...r }); };
  // Commands it left running: still out when it says something. Only then are they shown, because any other is a step like all others.
  const runs = new Map(), away = new Map(); let lastOn = null;
  const tellAway = () => { lastOn?.running?.([...away.values()]); if (!away.size) conn.idle?.(); };
  const follow = u => {
    const id = u.toolCallId, mine = id && !cur?.kids?.mine(u) && !cur?.kids?.has?.(id);
    if (u.sessionUpdate === 'tool_call' && cur) cur.spoke = false;
    if (mine && ['completed', 'failed'].includes(u.status)) { runs.delete(id); if (away.delete(id)) tellAway(); }
    else if (mine && u.kind === 'execute' && u.status === 'in_progress' && !runs.has(id)) {
      const at = Date.now(), cmd = String(u.title || 'Command'), stays = !!leaves.stays?.(u);
      runs.set(id, { id, cmd, at, stays, file: () => leaves.log?.(session, at), stop: async why => { if (!cur || !await conn.steer?.(why ? `(Plait: end the command that you left running now, with your own tool for it: ${cmd}\n${why.replace('Plait stopped it', 'It must end')})` : `(Plait: the user pressed Stop for the command that you left running: ${cmd}\nEnd that command now with your own tool for it, and nothing else. Say so in one short line.)`, () => {})) conn.close(); } });
    }
    if (u.sessionUpdate === 'agent_message_chunk' && cur?.asked) { cur.spoke = true; let more = false; for (const [k, x] of runs) if (!away.has(k)) { away.set(k, x); more = true; } if (more) tellAway(); }
    // The end of a step. It has said what it had to say, and only waits now.
    if (u.sessionUpdate === 'usage_update' && cur?.spoke && !cur.held && [...away.values()].some(x => !x.stays)) { cur.spoke = false; cur.on.rest?.(); }
  };
  conn.busy = () => away.size > 0;
  const risky = k => k === 'edit' || k === 'execute';
  const request = async (method, p) => {
    if (method !== 'session/request_permission') throw new Error('Not supported');
    const t = p.toolCall || {}, x = cur, k = t.kind || (t.toolCallId && x?.kinds.get(t.toolCallId)), ok = !!(await permit(p, x));
    if (ok && t.toolCallId && x && k) x.allowed.set(t.toolCallId, k);
    const pick = k => (p.options || []).find(x => x.kind === k);
    const choice = pick(ok ? 'allow_once' : 'reject_once') || (ok && allowAlways && pick('allow_always'));
    return { outcome: choice ? { outcome: 'selected', optionId: choice.optionId } : { outcome: 'cancelled' } };
  };
  // Belt and braces: if an ACP backend ever completes an edit or execute tool without Plait approving it, stop immediately.
  const guard = u => {
    if (!strictGuard || u.status !== 'completed') return false;
    const id = u.toolCallId, prev = id && cur.kinds.get(id), permitted = id ? cur.allowed.get(id) : undefined, need = [prev, u.kind].filter(risky);
    if (need.length) {
      if (need.every(k => permitted === k)) { cur.allowed.delete(id); return false; }
      end({ ok: false, error: guardError || `${label} changed something without asking Plait first, so Plait stopped it. Look at what it did, and update Plait before you use ${label} again.` });
      conn.close();
      return true;
    }
    if (id) cur.allowed.delete(id);
    return false;
  };
  const note = (method, p) => {
    const u = p.update;
    if (method !== 'session/update' || !u || (p.sessionId && p.sessionId !== session)) return;
    if (leaves) follow(u); if (!cur?.asked) return;
    if (cur.held && (u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'agent_thought_chunk')) free(cur);
    cur.show(u);
    cur.kids?.got(u);
    const isTool = u.sessionUpdate === 'tool_call' || u.sessionUpdate === 'tool_call_update';
    if (isTool && u.toolCallId && u.kind && !risky(cur.kinds.get(u.toolCallId))) cur.kinds.set(u.toolCallId, u.kind);
    if (isTool && guard(u)) return;
    if (cur.kids?.mine(u) || cur.kids?.has?.(u.toolCallId)) return;
    if (u.sessionUpdate === 'usage_update' && u.used > 0) return cur.on.context?.({ used: u.used, size: u.size || 0 });
    if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') return hear(cur, u.content.text);
    if (u.sessionUpdate === 'tool_call') {
      return onToolCall?.(u, cur);
    }
    if (u.sessionUpdate !== 'tool_call_update') return;
    const id = u.toolCallId;
    onToolUpdate?.(u, cur);
    if (u.status === 'completed') cur.on.result?.(id, true, '', acpPictures({ content: u.content, locations: u.locations }));
    if (u.status === 'failed') cur.on.result?.(id, false, failText ? failText(u) : String(u.rawOutput?.error || u.content?.[0]?.content?.text || ''));
  };
  const exited = ch => !!(ch && (ch.exitCode != null || ch.signalCode != null));
  const closed = () => (child && (closeError ? closeError(child) : (child.errors || '').trim())) || `${label} closed before it finished.`;
  const ready = (async () => {
    child = spawn();
    if (conn.dead) { kill(child); throw new Error('Stopped.'); }
    c = rpc(child, { request, note });
    onChild?.(child, { end, close: () => conn.close(), active: () => !!cur });
    child.on('error', e => { conn.dead = true; end({ ok: false, error: e?.message || closed() }); }).on('close', () => {
      conn.dead = true; runs.clear(); if (away.size) { away.clear(); tellAway(); }
      end({ ok: false, error: closed() });
    });
    if (exited(child)) { conn.dead = true; throw new Error(closed()); }
    conn.sees = (await acpInit(c, clientVersion))?.agentCapabilities?.promptCapabilities?.image === true;
    if (conn.dead) { kill(child); throw new Error('Stopped.'); }
    const at = sessionParams();
    const s = resumeId ? { sessionId: resumeId, ...(await c.call('session/resume', { sessionId: resumeId, ...at })) } : await c.call('session/new', at);
    session = s.sessionId;
    model = (await configure?.(c, s)) ?? '';
  })();
  ready.catch(() => {});
  const failed = x => async e => {
    if (cur !== x || x.failing) return;
    x.failing = true;
    let info = { error: e.message, missing: e.missing };
    if (onError) try { info = await onError(e, x.on); } catch { /* keep original error */ }
    if (cur !== x) return;
    end({ ok: false, tokens: x.tokens, ...info });
    conn.close();
  };
  const prompt = (x, text, pics = []) => {
    x.live++; const { on } = x;
    (async () => {
      const r = await c.call('session/prompt', { sessionId: session, ...(messageId && { messageId: randomUUID() }), prompt: [...(conn.sees ? pics.map(p => ({ type: 'image', mimeType: p.mimeType, data: p.data })) : []), { type: 'text', text: pics.length && !conn.sees ? `${text}\n\n(Plait: the pictures could not be passed on to this program. Say so where they matter.)` : text }] });
      const u = r.usage || {}, t = x.tokens;
      t.in += (u.inputTokens || 0) + (u.cachedReadTokens || 0);
      t.cached += u.cachedReadTokens || 0;
      t.out += (u.outputTokens || 0) + (u.thoughtTokens || 0);
      if (r.stopReason === 'end_turn') x.done = true; else if (r.stopReason !== 'cancelled') x.stop ||= r.stopReason;
      x.lastStop = r.stopReason;
      if (cur !== x || --x.live > 0 || x.failing) return;
      const ok = !x.stop && x.done;
      end({ ok, error: ok ? '' : `${label} stopped: ${x.stop || x.lastStop}`, tokens: t });
      await onTurnEnd?.(on, !!limits.notice(x.held));
    })().catch(failed(x));
  };
  conn.turn = (text, on, pics) => new Promise(resolve => {
    if (conn.dead || exited(child)) { conn.dead = true; return resolve({ ok: false, model, error: closed() }); }
    lastOn = on; const x = cur = { on, resolve, live: 0, done: false, stop: '', lastStop: '', held: '', seen: new Map(), kinds: new Map(), allowed: new Map(), tokens: { in: 0, cached: 0, out: 0 }, show: acpView(on) };
    (async () => {
      await ready;
      if (cur !== x) return;
      if (conn.dead || exited(child)) { conn.dead = true; return end({ ok: false, error: closed() }); }
      if (helpers) x.kids = helpers(on, () => session);
      if (!consult) on.session?.(session);
      x.asked = true;
      prompt(x, text, pics);
    })().catch(failed(x));
  });
  if (canSteer) {
    conn.hold = hold;
    conn.patient = patient;
    conn.steer = async (text, heard) => { if (!cur?.asked || cur.failing || conn.dead) return false; prompt(cur, text); heard(); return true; };
  }
  conn.close = () => { conn.dead = true; runs.clear(); if (away.size) { away.clear(); tellAway(); } end({ ok: false, error: 'Stopped.' }); kill(child); };
  return conn;
}

module.exports = { steps, view, acpView, acpMcp, acpInit, acpSession };
