// Any AI that speaks the OpenAI chat format: local model programs and most providers.
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');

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
  catch (e) { if (e.name === 'AbortError') throw e; throw new Error(local(new URL(p.url).hostname) ? `${p.name} is not running.` : `${p.name} cannot be reached.`); }
  if (r.ok) return r;
  let m = await r.text(); try { const j = JSON.parse(m); m = j.error?.message || j.message || j.error || m; } catch { /* plain text */ }
  throw Object.assign(new Error(`${p.name}: ${String(m).slice(0, 300) || r.status}`), { status: r.status, wait: Number(r.headers.get('retry-after')) || 0 });
}

async function info(p) {
  const none = { windows: [], commands: [], mcp: [], plugins: [] };
  if (!p.key && !local(new URL(p.url).hostname)) return { ...none, state: 'signin', models: [] };
  try {
    const j = await (await call(p, '/models', { signal: AbortSignal.timeout(8000) })).json();
    return { ...none, state: 'ready', models: (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean).map(id => ({ id, name: id.replace(/^models\//, '') })) };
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
const fn = (name, description, props) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(props).map(([k, d]) => [k, { type: 'string', description: d }])), required: Object.keys(props) } } });
const FILES = [fn('list_files', 'List the files in the working folder.', {}), fn('read_file', 'Read a text file from the working folder.', { path: 'File path' }), fn('write_file', 'Create or replace a text file in the working folder.', { path: 'File path', content: 'Full new content' })];

async function useTool(name, a, o, on) {
  if (name === 'list_files') return fs.readdirSync(o.cwd, { recursive: true }).filter(f => !/(^|[\\/])(node_modules|\.git)([\\/]|$)/.test(f)).slice(0, 300).join('\n') || 'The folder is empty.';
  if (name === 'read_file') { const f = inside(o.cwd, a.path); on.tool?.({ name: 'Read', detail: a.path }); return fs.readFileSync(f, 'utf8').slice(0, 60000); }
  if (name === 'write_file' && (!o.consult || o.may)) {
    const f = inside(o.cwd, a.path);
    if (o.consult) { if (!o.may([f])) return 'Not part of your task. Write only the files your brief gives you.'; }
    else if (!(await on.ask({ kind: 'tool', name: 'Write', detail: a.path, path: f, full: String(a.content) })).ok) return 'The user said no.';
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, String(a.content)); on.tool?.({ name: 'Write', detail: a.path, path: f }); return 'Saved.';
  }
  if (o.tool && o.tools?.some(t => t.function.name === name)) return o.tool(name, a);
  throw new Error('Unknown tool');
}

async function* events(res) {
  let buf = ''; const dec = new TextDecoder();
  for await (const part of res.body) {
    buf += dec.decode(part, { stream: true });
    for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l.startsWith('data:') && l !== 'data: [DONE]') { try { yield JSON.parse(l.slice(5)); } catch { /* keep-alive */ } } }
  }
}

function run(o, on) {
  const stop = new AbortController(), p = o.provider, tokens = { in: 0, cached: 0, out: 0 };
  const work = async () => {
    const model = o.model || (await info(p)).models[0]?.id; if (!model) throw new Error(`${p.name} has no model yet. Add one there, then check the connection.`);
    const messages = [...(o.system ? [{ role: 'system', content: o.system }] : []), { role: 'user', content: o.text }];
    let tools = [...FILES.filter(t => !o.consult || o.may || t.function.name !== 'write_file'), ...(o.tools || [])];
    for (let round = 0; round < 30; round++) {
      const ask = extra => call(p, '/chat/completions', { method: 'POST', signal: stop.signal, body: JSON.stringify({ model, messages, stream: true, stream_options: { include_usage: true }, ...extra }) });
      let res; try { res = await ask(tools && { tools }); } catch (e) { if (!tools || ![400, 404, 422, 500].includes(e.status)) throw e; tools = null; res = await ask(); } // many small models have no tools
      let said = ''; const calls = [];
      for await (const j of events(res)) {
        if (j.error) throw new Error(`${p.name}: ${j.error.message || j.error}`);
        const d = j.choices?.[0]?.delta;
        if (d?.content) { said += d.content; on.text(d.content); }
        for (const c of d?.tool_calls || []) { const t = calls[c.index ?? calls.length] ||= { id: '', type: 'function', function: { name: '', arguments: '' } }; if (c.id) t.id = c.id; t.function.name += c.function?.name || ''; t.function.arguments += c.function?.arguments || ''; }
        if (j.usage) { tokens.in += j.usage.prompt_tokens || 0; tokens.out += j.usage.completion_tokens || 0; tokens.cached += j.usage.prompt_tokens_details?.cached_tokens || 0; }
      }
      const todo = calls.filter(Boolean); if (!todo.length) return { ok: true, tokens, model };
      messages.push({ role: 'assistant', content: said || null, tool_calls: todo });
      for (const c of todo) {
        let out; try { out = await useTool(c.function.name, JSON.parse(c.function.arguments || '{}'), o, on); } catch (e) { out = `Error: ${e.message}`; }
        if (stop.signal.aborted) throw new Error('Stopped.');
        messages.push({ role: 'tool', tool_call_id: c.id, content: typeof out === 'string' ? out : (out?.content || []).map(x => x.type === 'text' ? x.text : `(${x.type} not shown)`).join('\n') });
      }
    }
    throw new Error(`${p.name} used tools too many times without finishing.`);
  };
  return { done: work().catch(e => ({ ok: false, error: e.message, tokens, limit: e.status === 429 ? { resets: e.wait ? Date.now() + e.wait * 1000 : null } : null })), stop: () => stop.abort() };
}
const isLocal = url => { try { return local(new URL(url).hostname); } catch { return false; } };
module.exports = { run, info, address, inside, isLocal };
