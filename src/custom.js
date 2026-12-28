// Any AI that speaks the OpenAI chat format: local model programs and most providers.
const fs = require('node:fs'), path = require('node:path'), net = require('node:net'), { cut } = require('./lib');

const local = h => h === 'localhost' || h.endsWith('.local') || h === '[::1]' || (net.isIPv4(h) && /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h));
function address(url) {
  let u; try { u = new URL(String(url).trim()); } catch { throw new Error('That address is not valid.'); }
  if (u.username || u.password || !(u.protocol === 'https:' || (u.protocol === 'http:' && local(u.hostname)))) throw new Error('The address must start with https://, unless the AI runs on this computer or home network.');
  return u.origin + u.pathname.replace(/\/+$/, '');
}
const headers = p => ({ 'content-type': 'application/json', ...(p.key && { authorization: `Bearer ${p.key}`, ...(/\/\/api\.anthropic\.com\//.test(p.url) && { 'x-api-key': p.key, 'anthropic-version': '2023-06-01' }) }) });
async function call(p, route, init = {}) {
  let r;
  // No redirects: the key must only ever reach the address the user typed.
  try { r = await fetch(address(p.url) + route, { redirect: 'error', ...init, headers: headers(p) }); }
  catch (e) { if (e.name === 'AbortError' || e.name === 'TimeoutError') throw e; const code = e.cause?.code; if (/TIMEOUT/.test(code)) throw new Error(`${p.name} did not answer for five minutes.`); throw Object.assign(new Error(local(new URL(p.url).hostname) ? `${p.name} is not running.` : `${p.name} cannot be reached.`), { again: code !== 'ECONNREFUSED' && code !== 'ENOTFOUND' }); }
  if (r.ok) return r;
  let m = await r.text(); try { const j = JSON.parse(m); m = j.error?.message || j.message || j.error || m; } catch { /* plain text */ }
  throw Object.assign(new Error(`${p.name}: ${String(m).slice(0, 300) || r.status}`), { status: r.status, wait: Number(r.headers.get('retry-after')) || 0 });
}

async function info(p) {
  const none = { windows: [], commands: [], mcp: [], plugins: [] };
  if (!p.key && !local(new URL(p.url).hostname)) return { ...none, state: 'signin', models: [] };
  try {
    const j = await (await call(p, '/models', { signal: AbortSignal.timeout(8000) })).json();
    const priced = new URL(p.url).hostname === 'openrouter.ai', free = m => /:free$/.test(m.id); // the only one here that says which are free
    return { ...none, state: 'ready', models: (j.data || j.models || []).filter(m => m.id || m.name).map(m => { const id = m.id || m.name, room = [m.context_length, m.context_window, m.max_context_length, m.max_model_len].map(Number).find(n => n > 0); return { id, name: id.replace(/^models\//, '').replace(/:free$/, ''), ...(room && { room }), ...(priced && { cost: free(m) ? 'free' : 'paid', ...(free(m) && { learns: true, tools: m.supported_parameters?.includes('tools') }) }) }; }).sort((a, b) => (b.cost === 'free') - (a.cost === 'free') || (a.cost === 'free' ? !!b.tools - !!a.tools : 0)).map(({ tools, ...m }) => m) };
  } catch (e) { if (e.status === 404 && p.key) return { ...none, state: 'ready', models: [] }; // some providers do not list models
    return { ...none, state: [401, 403].includes(e.status) ? 'signin' : 'error', error: e.name === 'TimeoutError' ? `${p.name} did not answer.` : e.message, models: [] }; }
}

// Links can point out of the folder and short names like GIT~1 hide what they stand for, so the real path is what counts.
const there = p => !!fs.lstatSync(p, { throwIfNoEntry: false }); // also true for a link to nothing, which realpath then refuses
function inside(cwd, file) {
  const root = fs.realpathSync.native(cwd), full = path.resolve(root, String(file || '.'));
  let real = full, rest = ''; while (!there(real)) { rest = path.join(path.basename(real), rest); real = path.dirname(real); }
  real = path.join(fs.realpathSync.native(real), rest);
  if (path.relative(root, real).includes(':')) throw new Error('That file name cannot be used.'); // a colon would write into a hidden part of a file
  if (path.relative(root, real).startsWith('..') || path.isAbsolute(path.relative(root, real))) throw new Error('Only files in this folder can be used.');
  return real;
}
const fn = (name, description, props, required = Object.keys(props)) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(props).map(([k, d]) => [k, { type: 'string', description: d }])), required } } });
const FILES = [fn('list_files', 'List the files in the working folder.', {}),
  fn('search_files', 'Find a text in the files of the working folder. Returns file, line number and line. Use it to find where something is before you read whole files.', { text: 'The exact text to find' }),
  fn('read_file', 'Read a text file from the working folder. A long file comes in parts: the result then says which start gives the next part.', { path: 'File path', start: 'Character to start from. Leave out for the beginning.' }, ['path']),
  fn('edit_file', 'Change part of a text file. The best way to change a file that exists.', { path: 'File path', find: 'The exact text to replace, with enough around it to occur only once in the file', replace: 'The new text' }),
  fn('write_file', 'Create a text file, or replace all of it.', { path: 'File path', content: 'The full new content' })];
const WRITES = ['edit_file', 'write_file'], PART = 40000, SKIP = /(^|[\\/])(node_modules|\.git)([\\/]|$)/;
const list = cwd => fs.readdirSync(cwd, { recursive: true }).filter(f => !SKIP.test(f));
function readText(f) { const b = fs.readFileSync(f); if (b.subarray(0, 8000).includes(0)) throw new Error('This is not a text file, so it cannot be read here.'); return b.toString('utf8'); }

async function useTool(name, a, o, on, read = new Map()) {
  const def = [...FILES, ...(o.tools || [])].find(t => t.function.name === name); if (!def) throw new Error(`There is no tool called ${name}.`);
  const need = (def.function.parameters?.required || []).filter(k => a[k] === undefined || a[k] === null); if (need.length) throw new Error(`Nothing was done, because this is missing: ${need.join(', ')}. Call ${name} again with it.`);
  if (name === 'list_files') { const L = list(o.cwd); return L.slice(0, 300).join('\n') + (L.length > 300 ? `\n[${L.length - 300} more files. Use search_files to find one.]` : '') || 'The folder is empty.'; }
  if (name === 'search_files') {
    const q = String(a.text).toLowerCase(), hits = []; if (!q.trim()) throw new Error('Give a text to find.');
    for (const f of list(o.cwd)) { if (hits.length >= 60) break; let t; try { const p = inside(o.cwd, f), s = fs.statSync(p); if (!s.isFile() || s.size > 1e6) continue; t = readText(p); } catch { continue; } t.split('\n').forEach((l, i) => { if (hits.length < 60 && l.toLowerCase().includes(q)) hits.push(`${f}:${i + 1}: ${l.trim().slice(0, 200)}`); }); }
    return hits.join('\n') || 'Not found in any text file here.';
  }
  if (name === 'read_file') {
    const f = inside(o.cwd, a.path), t = readText(f), from = Math.max(0, Math.floor(Number(a.start)) || 0), end = Math.min(t.length, from + (o.part || PART)); on.tool?.({ name: 'Read', detail: String(a.path) });
    if (from <= (read.get(f)?.to || 0)) read.set(f, { to: Math.max(end, read.get(f)?.to || 0), all: t.length });
    return t.slice(from, end) + (end < t.length ? `\n\n[This is part of the file, characters ${from} to ${end} of ${t.length}. Read on with start ${end}.]` : '');
  }
  if (WRITES.includes(name) && (!o.consult || o.may)) {
    const f = inside(o.cwd, a.path), old = there(f) ? readText(f) : null; let next = String(a.content);
    if (o.consult && !o.may([f])) return 'Not part of your task. Write only the files your brief gives you.';
    if (name === 'edit_file') {
      if (old === null) throw new Error('That file does not exist. Use write_file to create it.');
      let find = String(a.find), put = String(a.replace); if (!find) throw new Error('find is empty. Give the text to replace.');
      if (!old.includes(find) && old.includes('\r\n')) { find = find.replace(/\r?\n/g, '\r\n'); put = put.replace(/\r?\n/g, '\r\n'); }
      const n = old.split(find).length - 1; if (n !== 1) throw new Error(n ? `That text occurs ${n} times. Include more of the lines around it.` : 'That text is not in the file. Read the file again and copy the text exactly.');
      next = old.split(find).join(put);
    } else if (old !== null && read.get(f)?.to < read.get(f)?.all) throw new Error('You have read only part of this file, so replacing all of it would lose the rest. Use edit_file, or read the rest first.');
    if (!o.consult && !(await on.ask({ kind: 'tool', name: 'Write', detail: String(a.path), path: f, full: next })).ok) return 'The user said no.';
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, next); read.set(f, { to: next.length, all: next.length }); on.tool?.({ name: 'Write', detail: String(a.path), path: f }); return 'Saved.';
  }
  if (o.tool && o.tools?.some(t => t.function.name === name)) return o.tool(name, a);
  throw new Error('That tool is not available here.');
}

async function* events(res) {
  let buf = ''; const dec = new TextDecoder();
  for await (const part of res.body) {
    buf += dec.decode(part, { stream: true });
    for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (/^data: ?\[DONE\]$/.test(l)) yield { done: true }; else if (l.startsWith('data:')) { try { yield JSON.parse(l.slice(5)); } catch { /* keep-alive */ } } }
  }
}

const pause = (ms, signal) => new Promise((ok, no) => { const end = () => { clearTimeout(t); no(new Error('Stopped.')); }, t = setTimeout(() => { signal.removeEventListener('abort', end); ok(); }, ms); if (signal.aborted) return end(); signal.addEventListener('abort', end, { once: true }); });
const TOO_LONG = /context.{0,20}(length|window|size)|too (long|many tokens|large)|maximum.{0,30}tokens|exceed.{0,40}(token|context)|prompt is too/i, OLD = '[This older result was removed to make room. Use the tool again if you still need it.]';
const size = L => L.reduce((n, m) => n + (m.content?.length || 0) + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0), 0);
// Makes room in one large step, so that the start of the conversation stays the same and can be reused. Newest results stay.
function trim(L, keep) { const old = L.filter(m => m.role === 'tool').slice(0, keep ? -keep : undefined).filter(m => m.content.length > 200); old.forEach(m => { m.content = OLD; }); return old.length > 0; }

function run(o, on) {
  const stop = new AbortController(), p = o.provider, tokens = { in: 0, cached: 0, out: 0 }, read = new Map();
  const work = async () => {
    const found = o.model && o.room ? null : (await info(p)).models, model = o.model || found?.[0]?.id; if (!model) throw new Error(`${p.name} has no model yet. Add one there, then check the connection.`);
    // shortcut: about 3.5 characters a token, and a careful guess when the provider does not say how much a model can hold. A wrong guess is caught by the TOO_LONG retry.
    const room = (o.room || found?.find(m => m.id === model)?.room || (isLocal(p.url) ? 32000 : 128000)) * 3.5, opt = { ...o, part: Math.min(PART, Math.floor(room / 4)) };
    const messages = [{ role: 'system', content: `${o.system ? o.system + '\n\n' : ''}Today is ${new Date().toLocaleDateString('sv')}. The computer runs Windows. The working folder is ${o.cwd}.` }, { role: 'user', content: o.text }];
    let tools = [...FILES.filter(t => !o.consult || o.may || !WRITES.includes(t.function.name)), ...(o.tools || [])], cutOff = 0; const same = new Map();
    // Without tools the model cannot open files, so they go into the message.
    const plain = () => { tools = null; let left = room / 2; for (const f of o.files || []) { let t; try { t = readText(inside(o.cwd, f)); } catch { t = '(not a text file, so it cannot be shown to you. Say so if you need it.)'; } t = cut(t, Math.max(500, Math.floor(left))); left -= t.length; messages[1].content += `\n\nFile ${f}:\n${t}`; } };
    if (o.tools === null) plain();
    const ask = async last => {
      for (let n = 0, freed = 0; ;) {
        try { return await call(p, '/chat/completions', { method: 'POST', signal: stop.signal, body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, ...(tools && { tools, ...(last && { tool_choice: 'none' }) }) }) }); }
        catch (e) {
          if (stop.signal.aborted) throw new Error('Stopped.');
          if ([400, 413, 422, 500].includes(e.status) && TOO_LONG.test(e.message)) { if (freed++ === 0 && trim(messages, 1)) continue; const big = messages.slice(1).reduce((x, m) => (m.content?.length || 0) > (x.content?.length || 0) ? m : x, messages[1]); if (freed < 4 && big.content?.length > 4000) { big.content = cut(big.content, Math.floor(big.content.length / 2)); continue; } throw new Error(`${p.name}: this conversation is too long for ${model}. Continue with an AI that can hold more, or start a new conversation.`); }
          if (tools && ([400, 404, 422, 500, 501].includes(e.status) && /tool|function/i.test(e.message) || messages.length === 2 && [400, 404, 422].includes(e.status))) { plain(); continue; } // many small models have no tools
          if (n < 3 && (e.again || e.status >= 500 || e.status === 429 && e.wait <= 30)) { await pause(e.wait ? e.wait * 1000 : [800, 2500, 7000][n], stop.signal); n++; continue; }
          throw e;
        }
      }
    };
    for (let round = 0; ; round++) {
      const last = round >= 40 || [...same.values()].some(n => n >= 5);
      if (last) messages.push({ role: 'user', content: 'Do not use any more tools. Give your best answer now, and say plainly what is not finished.' });
      if (size(messages) > room * .75) trim(messages, 3);
      const res = await ask(last); let said = '', usage, end = ''; const calls = [];
      try {
        for await (const j of events(res)) {
          if (j.done) { end ||= 'stop'; continue; }
          if (j.error) throw new Error(`${p.name}: ${j.error.message || j.error}`);
          const c0 = j.choices?.[0], d = c0?.delta; if (c0?.finish_reason) end = c0.finish_reason;
          if (d?.content) { said += d.content; on.text(d.content); }
          for (const c of d?.tool_calls || []) { let t = c.index === undefined ? (c.id ? null : calls.at(-1)) : calls.findLast(x => x.at === c.index); if (!t || (c.id && t.id && c.id !== t.id)) calls.push(t = { at: c.index, id: '', name: '', args: '' }); if (c.id) t.id = c.id; t.name += c.function?.name || ''; t.args += c.function?.arguments || ''; }
          if (j.usage) usage = j.usage; // some send a running total with every piece
        }
      } catch (e) { if (stop.signal.aborted) throw new Error('Stopped.'); if (e.message.startsWith(p.name + ':')) throw e; end = ''; }
      if (usage) { tokens.in += usage.prompt_tokens || 0; tokens.out += usage.completion_tokens || 0; tokens.cached += usage.prompt_tokens_details?.cached_tokens || 0; }
      if (stop.signal.aborted) throw new Error('Stopped.');
      if (!end) { if (!said && !calls.length && !cutOff++) continue; return { ok: true, tokens, model, cut: 'The connection was lost before the answer was finished.' }; }
      if (last || !calls.length) {
        if (end !== 'length') return { ok: true, tokens, model };
        if (last || !said || ++cutOff > 4) return { ok: true, tokens, model, cut: 'The answer reached the longest length this model allows.' };
        messages.push({ role: 'assistant', content: said }, { role: 'user', content: 'You were cut off by the length limit. Continue exactly where you stopped, without repeating anything.' }); continue;
      }
      calls.forEach((c, i) => { c.id ||= `call_${round}_${i}`; });
      const good = c => { try { const x = JSON.parse(c.args || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : null; } catch { return null; } };
      messages.push({ role: 'assistant', content: said || null, tool_calls: calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: good(c) ? c.args || '{}' : '{}' } })) });
      for (const c of calls) {
        const args = good(c); let out;
        try { if (!args) throw new Error(end === 'length' ? 'Your call was cut off by the length limit, so nothing was done. Send less at once, for example in several edit_file calls.' : 'The arguments were not valid JSON, so nothing was done. Send the call again.'); out = await useTool(c.name, args, opt, on, read); } catch (e) { out = `Error: ${e.message}`; }
        if (stop.signal.aborted) throw new Error('Stopped.');
        out = cut(typeof out === 'string' ? out : (out?.content || []).map(x => x.type === 'text' ? x.text : `(${x.type} not shown)`).join('\n'), opt.part + 200);
        const key = `${c.name}|${c.args}|${out}`, times = (same.get(key) || 0) + 1; same.set(key, times); if (times >= 3) out += '\n\n[You made this same call before with the same result. Do something different, or answer with what you have.]';
        messages.push({ role: 'tool', tool_call_id: c.id, content: out });
      }
    }
  };
  return { done: work().catch(e => ({ ok: false, error: e.message, tokens, limit: e.status === 429 ? { resets: e.wait ? Date.now() + e.wait * 1000 : null } : null })), stop: () => stop.abort() };
}
const isLocal = url => { try { return local(new URL(url).hostname); } catch { return false; } };
module.exports = { run, info, address, inside, isLocal };
