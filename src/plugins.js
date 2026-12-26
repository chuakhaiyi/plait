// Adding and removing plugins and MCP servers for Claude, ChatGPT and Gemini, through each program's own commands.
const { execFile } = require('node:child_process'), { find, PROGRAM, codexOpen } = require('./ais'), { read } = require('./mcp');

function run(ai, args, { input, ms = 180000 } = {}) {
  const cmd = find(PROGRAM[ai]); if (!cmd) throw new Error(`${PROGRAM[ai]} is not installed on this computer.`);
  return new Promise((ok, no) => { const c = execFile(cmd[0], [...cmd.slice(1), ...args], { windowsHide: true, timeout: ms, maxBuffer: 5e7 }, (e, out, err) => e ? no(new Error((String(err).trim() || String(out).trim() || e.message).split('\n').map(l => l.trim()).filter(Boolean).slice(-3).join(' ').replace(/\x1b\[[\d;]*m/g, '').slice(0, 400))) : ok(out)); c.stdin.on('error', () => {}); c.stdin.end(input || ''); });
}
// Names become arguments of a program, so nothing that could be read as an option gets through.
const word = (s, what) => { s = String(s || '').trim(); if (!/^[\w@][\w.@/ :\\-]*$/.test(s)) throw new Error(`That is not a valid ${what}.`); return s; };
const source = s => { s = String(s || '').trim(); if (!/^(https:\/\/\S+|[\w.-]+\/[\w.-]+(@[\w./-]+)?)$/.test(s)) throw new Error('Write owner/repository, or an address that starts with https://.'); return s; };
async function codex(fn) { const c = await codexOpen(); try { return await fn(c); } finally { c.close(); } }

const PLUGIN = {
  claude: { add: n => ['plugin', 'install', n], remove: n => ['plugin', 'uninstall', n, '-y'], on: n => ['plugin', 'enable', n], off: n => ['plugin', 'disable', n], shop: s => ['plugin', 'marketplace', 'add', s] },
  chatgpt: { add: n => ['plugin', 'add', n], remove: n => ['plugin', 'remove', n], shop: s => ['plugin', 'marketplace', 'add', s] },
  gemini: { add: n => ['plugin', 'install', n], remove: n => ['plugin', 'uninstall', n], on: n => ['plugin', 'enable', n], off: n => ['plugin', 'disable', n] },
};
const shops = new Map();
// shortcut: ChatGPT's remote directory (about 25,000 plugins, 12 s to load) is left out; use plugin/search when someone needs it
async function catalog(ai, q = '', again) {
  if (again || !shops.has(ai)) shops.set(ai, ai === 'claude' ? JSON.parse(await run(ai, ['plugin', 'list', '--available', '--json'])).available.map(p => ({ id: p.pluginId, name: p.name, about: p.description || '', shop: p.marketplaceName, n: p.installCount || 0 }))
    : ai === 'chatgpt' ? (await codex(c => c.call('plugin/list', { marketplaceKinds: ['local'] }))).marketplaces.flatMap(m => m.plugins.filter(p => !p.installed && p.installPolicy !== 'NOT_AVAILABLE').map(p => ({ id: p.id, name: p.interface?.displayName || p.name, about: p.interface?.shortDescription || '', shop: m.name, n: 0 }))) : []);
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), all = shops.get(ai).filter(p => w.every(x => `${p.name} ${p.about} ${p.shop}`.toLowerCase().includes(x)));
  return { total: all.length, list: all.sort((a, b) => (w[0] ? b.name.toLowerCase().startsWith(w[0]) - a.name.toLowerCase().startsWith(w[0]) : 0) || b.n - a.n).slice(0, 40) };
}
async function plugin(ai, verb, name) {
  const f = PLUGIN[ai]?.[verb]; if (!f) throw new Error('This AI’s program cannot do that.');
  await run(ai, f(verb === 'shop' ? source(name) : word(name, 'plugin name'))); if (verb !== 'on' && verb !== 'off') shops.delete(ai);
}
async function options(name) {
  const j = JSON.parse(await run('claude', ['plugin', 'configure', word(name, 'plugin name'), '--json']));
  return Object.entries(j.schema || {}).map(([key, x]) => ({ key, title: x.title || key, about: x.description || '', secret: !!x.sensitive, set: (j.configured || []).includes(key), value: x.sensitive || typeof j.inputs?.[key] !== 'string' ? '' : j.inputs[key], hint: String(x.default ?? '') }));
}
const configure = (name, values) => run('claude', ['plugin', 'configure', word(name, 'plugin name'), '--values-stdin'], { input: JSON.stringify(values) });

// shortcut: keys pass through the command line, where other programs of the same user could see them for a moment. Use standard input once these programs accept it there
async function addServer(ai, { name, text, keys }) {
  for (const s of read(name, text, keys)) {
    const n = word(s.name.replace(/\s+/g, '-'), 'name'), kv = Object.entries(s.secret), H = kv.map(([k, v]) => `${k}: ${v}`), E = kv.map(([k, v]) => `${k}=${v}`);
    if (ai === 'claude') await run(ai, ['mcp', 'add', '--scope', 'user', ...(s.url ? ['--transport', 'http', n, s.url, ...H.flatMap(h => ['--header', h])] : [n, ...E.flatMap(e => ['-e', e]), '--', s.command, ...s.args])]);
    else if (ai === 'gemini') await run(ai, ['mcp', 'add', ...(s.url ? H.flatMap(h => ['--header', h]) : E.flatMap(e => ['--env', e])), n, ...(s.url ? [s.url] : ['--', s.command, ...s.args])]);
    else { if (s.url && kv.length) throw new Error('ChatGPT’s program cannot store a key for a web server here. Add it for all AIs instead.'); await run(ai, ['mcp', 'add', n, ...(s.url ? ['--url', s.url] : [...E.flatMap(e => ['--env', e]), '--', s.command, ...s.args])]); }
  }
}
const server = (ai, verb, name) => run(ai, ['mcp', ...({ remove: ['remove'], on: ['enable'], off: ['disable'] })[ai === 'gemini' ? verb : 'remove'], word(name, 'name')]);
module.exports = { catalog, plugin, options, configure, addServer, server };
