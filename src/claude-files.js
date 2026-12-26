// Reads chats people have in Claude Code. Files are only ever read, never changed.
// Runs in a worker thread, because one chat can be hundreds of megabytes.
// Anthropic calls this file format internal, so anything unexpected is skipped, not guessed.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { parentPort } = require('node:worker_threads');
const PROJECTS = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
const parse = l => { try { return JSON.parse(l); } catch { return null; } };

/* ---------- Claude: ~/.claude/projects/<folder>/<session id>.jsonl ---------- */
// Chats a person started. 'sdk-cli' is `claude -p` (Plait's own runs too), 'sdk-ts' and 'sdk-py' are other programs.
const PEOPLE = new Set(['cli', 'claude-desktop', 'claude-desktop-3p', 'claude-vscode', 'claude-jetbrains']);
const strip = s => s.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();

// The visible text of one record, or null for everything else.
function visible(j) {
  if (!j || j.isSidechain || j.isMeta || j.isCompactSummary || j.isVisibleInTranscriptOnly || !j.message) return null;
  const c = j.message.content, blocks = typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [];
  let text = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n\n');
  if (j.type === 'assistant') {
    if (j.isApiErrorMessage || j.message.model === '<synthetic>') return null;
    return text.trim() ? { r: 'ai', t: text.trim() } : null;
  }
  if (j.type !== 'user' || j.toolUseResult !== undefined || blocks.some(b => b.type === 'tool_result')) return null;
  if (j.promptSource === 'system' || (j.origin && !['human', 'plugin'].includes(j.origin.kind))) return null;
  const cmd = text.match(/<command-name>\/?([^<]*)<\/command-name>/);
  if (cmd) text = `/${cmd[1]} ${(text.match(/<command-args>([\s\S]*?)<\/command-args>/) || [])[1] || ''}`;
  text = strip(text);
  if (/^(<(task-notification|local-command-\w+|bash-\w+|command-\w+)>|\[Request interrupted)/.test(text)) return null;
  const images = blocks.filter(b => b.type === 'image').length;
  return text || images ? { r: 'you', t: text || (images > 1 ? `${images} pictures` : 'A picture') } : null;
}

// Newest first, a block at a time from the end, so a 190 MB file costs only what is shown.
// A line still being written has no newline yet and is left for the next read.
function* backwards(file, block = 1 << 18) {
  const fd = fs.openSync(file, 'r');
  try {
    let pos = fs.fstatSync(fd).size, parts = [], ended = false;
    while (pos > 0) {
      const n = Math.min(block, pos), b = Buffer.allocUnsafe(n); pos -= n; fs.readSync(fd, b, 0, n, pos);
      let end = n;
      for (let i; end > 0 && (i = b.lastIndexOf(10, end - 1)) >= 0; end = i) {
        parts.unshift(b.subarray(i + 1, end)); if (ended) { const l = Buffer.concat(parts); if (l.length) yield l; } ended = true; parts = [];
      }
      parts.unshift(b.subarray(0, end));
    }
    if (ended) { const l = Buffer.concat(parts); if (l.length) yield l; }
  } finally { fs.closeSync(fd); }
}

// Follows parentUuid up from the newest record, so edited and rewound branches are left out.
// `since`: uuid of the newest record already shown. found=false means the user rewound past it: read again without `since`.
function readClaude(file, { since, max = 200 } = {}) {
  const out = []; let want, last, found = !since;
  for (const l of backwards(file)) {
    if (!l.includes('"uuid":"') || !l.includes('"parentUuid":')) continue;
    if (want && !l.includes(want)) continue; // cheap test before parsing a big line
    const j = parse(l.toString('utf8'));
    if (!j?.uuid || j.isSidechain || (want && j.uuid !== want)) continue;
    if (j.uuid === since) { found = true; break; }
    last ||= j.uuid;
    const v = visible(j); if (v) out.push({ id: j.uuid, at: Date.parse(j.timestamp), ...v });
    // After a compaction the older records are still above, but its logicalParentUuid is often not in the file: take the next one up.
    want = j.parentUuid; if ((!want && j.subtype !== 'compact_boundary') || out.length >= max) break;
  }
  return { items: out.reverse(), last: last || since, found };
}

const slice = (fd, pos, n) => { const b = Buffer.alloc(n); return b.toString('utf8', 0, fs.readSync(fd, b, 0, n, pos)); };
function headTail(file, size, n = 65536) {
  const fd = fs.openSync(file, 'r');
  try { return [slice(fd, 0, Math.min(n, size)), size > n ? slice(fd, Math.max(n, size - n), Math.min(n, size - n)) : '']; } finally { fs.closeSync(fd); }
}
const lastOf = (s, key) => { const i = s.lastIndexOf(`"${key}":"`); if (i < 0) return ''; const m = s.slice(i + key.length + 4).match(/^((?:[^"\\]|\\.)*)"/); return m ? parse(`"${m[1]}"`) || '' : ''; };
const firstOf = (s, key) => (s.match(new RegExp(`"${key}":"((?:[^"\\\\]|\\\\.)*)"`)) || [])[1] || '';

function claudeFiles(root = PROJECTS) {
  const out = [];
  if (!fs.existsSync(root)) return out;
  for (const d of fs.readdirSync(root, { withFileTypes: true })) if (d.isDirectory()) for (const f of fs.readdirSync(path.join(root, d.name)))
    if (f.endsWith('.jsonl')) try { const file = path.join(root, d.name, f), s = fs.statSync(file); out.push({ id: f.slice(0, -6), file, size: s.size, at: s.mtimeMs }); } catch { /* deleted meanwhile */ }
  return out.sort((a, b) => b.at - a.at);
}
// `own`: ids Plait made. Subagents live in <session id>/subagents/, one level deeper, so they are never listed.
function listClaude({ root, own = new Set(), limit = 100 } = {}) {
  return claudeFiles(root).slice(0, limit).filter(s => !own.has(s.id)).map(s => {
    const [h, t] = headTail(s.file, s.size), both = [t, h];
    const get = k => both.map(x => lastOf(x, k)).find(Boolean) || '';
    return { ...s, ai: 'claude', from: firstOf(h, 'entrypoint') || firstOf(t, 'entrypoint'), cwd: parse(`"${firstOf(h, 'cwd') || firstOf(t, 'cwd')}"`) || '', title: get('customTitle') || get('aiTitle') || strip(get('lastPrompt')).slice(0, 80) };
  }).filter(s => PEOPLE.has(s.from));
}

module.exports = { readClaude, listClaude, PROJECTS };
parentPort?.on('message', ({ n, name, arg }) => {
  try { parentPort.postMessage({ n, ok: { list: listClaude, read: a => readClaude(a.file, a) }[name](arg) }); }
  catch (e) { parentPort.postMessage({ n, error: e.code === 'ENOENT' ? 'That chat was deleted.' : e.message }); }
});
