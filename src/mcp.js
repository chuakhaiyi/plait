// The user's own MCP servers. Plait talks to them once and offers their tools to every AI, also to those that have no MCP of their own.
const { spawn, execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), { reach, why } = require('./reach'), { compactTool, compactResult } = require('./hands');

const words = s => [...s.matchAll(/"((?:\\"|[^"])*)"|'([^']*)'|(\S+)/g)].map(m => m[1]?.replace(/\\"/g, '"') ?? m[2] ?? m[3]);
const pairs = text => Object.fromEntries(String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^([\w-]+)\s*[=:]\s*(.*)$/); if (!m) throw new Error(`Write each key as NAME=value. This line does not fit: ${l.slice(0, 20)}`); return [m[1], m[2]]; }));
// What people paste: an address, a command, or the JSON block from a server's instructions.
function read(name, text, keys) {
  text = String(text || '').trim(); let list;
  if (text.startsWith('{')) {
    let j; try { j = JSON.parse(text); } catch { throw new Error('That JSON is not complete. Copy the whole block.'); }
    j = j.mcpServers || j.servers || (j.command || j.url ? { [name || 'server']: j } : j);
    list = Object.entries(j).map(([n, s]) => ({ name: Object.keys(j).length === 1 && name ? name : n, url: s.url || s.serverUrl, command: s.command, args: (s.args || []).map(String), secret: { ...(s.env || s.headers), ...pairs(keys) } }));
  } else if (/^https?:\/\//i.test(text)) list = [{ name, url: text, secret: pairs(keys) }];
  else { const [command, ...args] = words(text); list = [{ name, command, args, secret: pairs(keys) }]; }
  if (!list.length) throw new Error('No server was found in that text.');
  return list.map(s => {
    s.name = String(s.name || '').trim().slice(0, 30); if (!s.name) throw new Error('Give it a name.');
    if (s.url) { const u = new URL(s.url); if (u.username || (u.protocol !== 'https:' && !/^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname))) throw new Error('The address must start with https://, unless the server runs on this computer.'); return { name: s.name, url: s.url, secret: s.secret }; }
    if (typeof s.command !== 'string' || !s.command) throw new Error('Paste an address, a command, or a JSON block.');
    return { name: s.name, command: s.command, args: s.args, secret: s.secret };
  });
}
const line = s => s.url || [s.command, ...(s.args || [])].map(a => /\s|"/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a).join(' ');

// Just installed: the path Plait was started with does not know these yet.
const usual = () => [process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'nodejs'), process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'), process.env.USERPROFILE && path.join(process.env.USERPROFILE, '.local', 'bin')].filter(Boolean);
const folders = () => [...new Set([...(process.env.PATH || '').split(path.delimiter).filter(path.isAbsolute), ...usual()])];
const where = name => folders().flatMap(d => ['.exe', '.cmd'].map(x => path.join(d, name + x))).find(f => fs.existsSync(f)) || null;
function program(command, args) {
  if (process.platform !== 'win32') return [command, args, {}];
  const names = path.extname(command) ? [command] : ['.exe', '.cmd', '.bat'].map(x => command + x), dirs = path.isAbsolute(command) ? [''] : folders();
  const full = dirs.flatMap(d => names.map(n => path.join(d, n))).find(f => fs.existsSync(f)); if (!full) throw new Error(`${command} is not installed on this computer.`);
  // npx and similar are command files, which Windows only runs through cmd.
  if (!/\.(cmd|bat)$/i.test(full)) return [full, args, {}];
  const quote = a => `"${a.replace(/(\\*)"/g, '$1$1""').replace(/(\\+)$/, '$1$1')}"`; return [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${[full, ...args].map(quote).join(' ')}"`], { windowsVerbatimArguments: true }];
}
function local(s, secret, cwd) {
  const [cmd, args, more] = program(s.command, s.args || []), child = spawn(cmd, args, { windowsHide: true, cwd, env: { ...process.env, ...(process.platform === 'win32' && { PATH: folders().join(path.delimiter) }), ...secret }, ...more }), wait = new Map(); let id = 0, buf = '', err = '';
  const fail = e => { wait.forEach(w => w.no(e)); wait.clear(); }; let dead = false;
  child.stdin.on('error', () => {}); child.stderr.setEncoding('utf8').on('data', d => { err = (err + d).slice(-600); });
  child.on('error', e => { dead = true; fail(e); }).on('close', () => { dead = true; fail(new Error(`${s.name} stopped. ${err.trim().split('\n').at(-1) || ''}`.trim())); });
  child.stdout.setEncoding('utf8').on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let j; try { j = JSON.parse(l); } catch { continue; } if (!j || typeof j !== 'object') continue;
    if (j.method && j.id !== undefined) child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: j.id, ...(j.method === 'ping' ? { result: {} } : { error: { code: -32601, message: 'Not supported' } }) }) + '\n');
    else { const w = wait.get(j.id); wait.delete(j.id); j.error ? w?.no(new Error(j.error.message)) : w?.ok(j.result); } } });
  return { get dead() { return dead; }, tell: method => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n'),
    call: (method, params) => new Promise((ok, no) => { if (dead) return no(new Error(`${s.name} is not running.`)); wait.set(++id, { ok, no }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); }),
    close() { if (dead || !child.pid) return; process.platform === 'win32' ? execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {}) : child.kill(); } };
}
function remote(s, secret) {
  let id = 0, session, dead = false; const signs = typeof secret === 'function'; // an app the user signed in to: its token is renewed when needed
  const post = async (body, again) => {
    const own = signs ? await secret(again) : secret;
    // No redirects: the keys must only reach the address the user typed.
    const r = await reach(s.url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(300000), headers: { ...own, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', ...(session && { 'mcp-session-id': session }) }, body: JSON.stringify({ jsonrpc: '2.0', ...body }) }).catch(e => { throw new Error(`${s.name} could not be reached. ${why(e, s.url)}`); });
    session = r.headers.get('mcp-session-id') || session;
    if (signs && r.status === 401) { r.body?.cancel().catch(() => {}); if (!again) return post(body, true); throw Object.assign(new Error(`${s.name} needs you to sign in again.`), { signin: s.app }); }
    if (signs && r.status === 403) throw new Error(`${s.name} did not allow this with your sign-in.`);
    if (r.status === 404 && session) { dead = true; throw new Error(`${s.name} ended the connection. Try again.`); }
    if ([401, 403].includes(r.status)) throw new Error(`${s.name} needs a key or a sign-in. If it is one of the apps under Connections, sign in there instead.`);
    if (!r.ok) throw new Error(`${s.name} answered with error ${r.status}.`); if (body.id === undefined) return;
    const t = await r.text(), all = /event-stream/.test(r.headers.get('content-type') || '') ? t.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => { try { return JSON.parse(l.slice(5)); } catch { return {}; } }) : [JSON.parse(t)], j = all.find(x => x.id === body.id);
    if (!j) throw new Error(`${s.name} gave no answer.`); if (j.error) throw new Error(j.error.message); return j.result;
  };
  return { get dead() { return dead; }, call: (method, params) => post({ id: ++id, method, params }), tell: method => post({ method }), close() {} };
}

const IDLE = 5 * 60000, soon = (p, ms, name) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`${name} did not answer in time.`)), ms); })]).finally(() => clearTimeout(t)); };
// Started on first use and stopped when idle, so that a server you rarely need costs no memory.
function createServers({ secret, cwd }) {
  const open = new Map(), snaps = new Map();
  async function get(s) {
    const old = open.get(s.id); if (old) { const c = await old.ready; if (!c.dead) return old; open.delete(s.id); }
    const x = {}; x.ready = (async () => { const c = s.url ? remote(s, secret(s)) : local(s, secret(s), cwd); x.conn = c; await soon(c.call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'plait', version: '1' } }), s.hands ? 420000 : 90000, s.name); await c.tell('notifications/initialized'); return c; })();
    open.set(s.id, x); try { await x.ready; } catch (e) { x.conn?.close(); open.delete(s.id); throw e; } return x;
  }
  const stop = id => { const x = open.get(id); clearTimeout(x?.timer); x?.conn?.close(); open.delete(id); snaps.delete(id); };
  async function use(s, method, params, ms) { const x = await get(s); clearTimeout(x.timer); x.busy = (x.busy || 0) + 1; try { return await soon((await x.ready).call(method, params), ms, s.name); } finally { if (!--x.busy) { x.timer = setTimeout(() => stop(s.id), IDLE); x.timer.unref?.(); } } }
  return {
    async tools(s) { const out = []; let cursor; do { const r = await use(s, 'tools/list', cursor ? { cursor } : {}, 60000); out.push(...(r.tools || [])); cursor = r.nextCursor; } while (cursor && out.length < 500); return out.filter(t => !s.hide?.includes(t.name)).map(t => s.hands ? compactTool(t) : ({ name: t.name, description: String(t.description || '').slice(0, 1000), inputSchema: t.inputSchema || { type: 'object' } })); },
    async call(s, name, args) { const r = await use(s, 'tools/call', { name, arguments: args }, 600000); if (!s.hands) return r; const st = snaps.get(s.id) || snaps.set(s.id, {}).get(s.id); return compactResult(s.hands, r, st); }, stop, close: () => { for (const id of [...open.keys()]) stop(id); },
  };
}
module.exports = { read, line, createServers, where };
