// Skills are folders with a SKILL.md, the format Claude Code, Codex and Antigravity share.
const fs = require('node:fs'), path = require('node:path'), { reach } = require('./reach'), { drop } = require('./disk');

function parse(md, fallback = '') {
  md = String(md).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'); // Notepad and Git on Windows write \r\n, which part() would not match
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/), head = {};
  // shortcut: reads "key: value" and folded text only, use a YAML parser if skills need nested settings
  if (m) { let k; for (const l of m[1].split(/\r?\n/)) { const x = l.match(/^([\w-]+):\s*(.*)$/); if (x) { k = x[1]; head[k] = /^[>|][+-]?$/.test(x[2]) ? '' : x[2].replace(/^(["'])(.*)\1$/, '$2'); } else if (k && /^\s+\S/.test(l)) head[k] = `${head[k]} ${l.trim()}`.trim(); } }
  const name = String(head.name || fallback).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40), prompt = (m ? m[2] : String(md)).trim();
  if (!name || !prompt) throw new Error('That SKILL.md has no name or no instructions.');
  return { name, about: (head.description || '').slice(0, 400), team: head.team === 'true', prompt };
}
const builtIn = fs.readdirSync(path.join(__dirname, '../skills')).map(n => parse(fs.readFileSync(path.join(__dirname, '../skills', n, 'SKILL.md'), 'utf8'), n));
// "# Reviewer" and "# Lead" in one skill are for different AIs. A skill without such parts is given whole.
const part = (prompt, name) => prompt.split(/^(?=# )/m).find(x => x.startsWith(`# ${name}\n`))?.slice(name.length + 3).trim() || prompt;

const MAX = 5e6, COUNT = 200;
function fromFolder(dir, store) {
  const file = path.join(dir, 'SKILL.md'); if (!fs.existsSync(file)) throw new Error('That folder has no SKILL.md.');
  const skill = parse(fs.readFileSync(file, 'utf8'), path.basename(dir)), extra = []; let size = 0;
  const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isSymbolicLink() || f.name === '.git') continue; if (f.isDirectory()) walk(p); else if (f.isFile()) { extra.push(p); size += fs.statSync(p).size; } if (extra.length > COUNT || size > MAX) throw new Error('That skill folder is too large.'); } }; walk(dir); // links are left out: they can lead anywhere
  if (extra.length < 2) return skill;
  const to = path.join(store, skill.name), real = p => { try { return fs.realpathSync.native(p).toLowerCase() + path.sep; } catch { return path.resolve(p).toLowerCase() + path.sep; } }, a = real(dir), b = real(to);
  if (a === b) return { ...skill, dir: skill.name }; // already in Plait: copying it over itself would empty it
  if (a.startsWith(b) || b.startsWith(a)) throw new Error('Choose the skill’s own folder, outside Plait’s data.');
  fs.rmSync(to, { recursive: true, force: true });
  for (const f of extra) { const d = path.join(to, path.relative(dir, f)); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(f, d); }
  return { ...skill, dir: skill.name };
}
// A link to a skill folder on GitHub, as copied from the address bar.
async function fromGitHub(link, store, get = reach) {
  const m = String(link).trim().match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*?))?)?\/?$/); if (!m) throw new Error('Paste a link to a skill folder on github.com.');
  const [, owner, repo, ref, sub = ''] = m, top = decodeURIComponent(sub).replace(/\/?SKILL\.md$/, ''), files = []; let total = 0, dirs = 0;
  const json = async p => { const r = await get(`https://api.github.com/repos/${owner}/${repo}/contents/${p.split('/').map(encodeURIComponent).join('/')}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'app' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status === 403 ? 'GitHub allows no more downloads for now. Try again in an hour.' : 'GitHub has no public folder at that link.'); return r.json(); };
  const walk = async p => {
    if (++dirs > 60) throw new Error('That skill folder is too large.'); const list = await json(p); if (!Array.isArray(list)) throw new Error('Paste a link to the folder that holds SKILL.md.');
    if (p === top && !list.some(f => f.name === 'SKILL.md')) throw new Error('That folder has no SKILL.md. Open the skill’s own folder on GitHub and copy that link.');
    for (const f of list) {
      if (f.type === 'dir') { await walk(f.path); continue; } if (f.type !== 'file') continue;
      total += f.size; if (total > MAX || files.length >= COUNT) throw new Error('That skill folder is too large.');
      const r = await get(f.download_url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('GitHub stopped the download.');
      files.push([path.posix.relative(top, f.path), Buffer.from(await r.arrayBuffer())]);
    }
  };
  await walk(top);
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'plait-skill-')), dir = path.join(tmp, (path.posix.basename(top) || repo).replace(/[^\w-]+/g, '-') || 'skill');
  try {
    for (const [n, b] of files) { const d = path.join(dir, n), x = path.relative(dir, d); if (!n || /[\\:*?"<>|\x00-\x1f]/.test(n) || x.startsWith('..') || path.isAbsolute(x)) throw new Error('That folder has unsafe file names.'); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, b); }
    return fromFolder(dir, store);
  } finally { drop(tmp); }
}
module.exports = { parse, builtIn, part, fromFolder, fromGitHub };
