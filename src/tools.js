// The hands of an AI that comes with none: files, commands and pictures for the AIs at an address.
// Claude, ChatGPT, Gemini and OpenCode bring their own. Everything stays in the working folder, and changes and commands ask first.
const fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process'), { Worker } = require('node:worker_threads'), { cut } = require('./lib');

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

/* ---------- what the AI is offered ---------- */
const S = d => ({ type: 'string', description: d }), N = d => ({ type: 'integer', description: d }), B = d => ({ type: 'boolean', description: d });
const fn = (name, description, properties, required = Object.keys(properties)) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const FILES = [
  fn('list_files', 'List files in the working folder. Folders end with /.', { path: S('Folder to look in. Leave out for all of it.'), pattern: S('Only names that fit, such as *.js or src/**/*.test.js') }, []),
  fn('search_files', 'Find a text in the files of the working folder. Returns file:line: text. Use it to find where something is before you read whole files.', { text: S('What to find. Upper and lower case do not matter.'), regex: B('Read text as a regular expression'), path: S('Only in this file or folder'), context: N('Lines to show around each hit') }, ['text']),
  fn('read_file', 'Read a file from the working folder: text, code, PDF, Word or PowerPoint. A long file comes in parts, and the result says which line to go on from.', { path: S('File path'), start: N('Line to start from'), lines: N('How many lines') }, ['path']),
  fn('edit_file', 'Change part of a text file. The best way to change a file that exists.', { path: S('File path'), find: S('The exact text to replace, copied from the file, with enough lines around it to occur only once'), replace: S('The new text'), all: B('Replace every place it occurs') }, ['path', 'find', 'replace']),
  fn('write_file', 'Create a text file, or replace all of it.', { path: S('File path'), content: S('The full new content') })];
const LOOK = fn('view_image', 'See a picture file from the working folder.', { path: S('File path') });
const RUN = fn('run_command', 'Run a command in the working folder with Windows PowerShell and get its output. Use it to run tests and programs, use git, or work something out. The user may be asked first. It must end by itself and gets no input. Chain with ; because && does not exist here.', { command: S('The command'), seconds: N('Time limit, 120 if left out, at most 600'), background: B('For what does not end by itself, such as a server or a watcher, or takes very long. It goes on while you work, without a time limit') }, ['command']);
const CHECK = fn('check_command', 'See what a command in the background printed and whether it still runs. Can also wait for it or stop it.', { id: S('Its name, such as b1'), wait: N('Seconds to wait for it to end, at most 120'), until: S('Stop waiting as soon as it prints this text'), stop: B('End it') }, ['id']);
const PLAN = fn('update_plan', 'Show the user your plan for work of three steps or more, and how far you are. Send the whole plan each time: when you start, and whenever a step is done.', { steps: { type: 'array', description: 'All steps in order, in a few words each', items: { type: 'object', properties: { text: { type: 'string' }, state: { type: 'string', enum: ['todo', 'now', 'done'] } }, required: ['text', 'state'] } } });
const WRITES = ['edit_file', 'write_file'], CALM = new Set(['list_files', 'search_files', 'read_file', 'view_image', 'recall', 'open_page', 'web_search', 'update_plan', 'read_files', 'ask_ai', 'read_work']); // these can run side by side

/* ---------- reading ---------- */
const SKIP = /^(node_modules|\.git|\.svn|\.venv|venv|__pycache__|\.next|\.cache|\.plait)$/i, PART = 30000, WIDE = 2000;
const SECRET = /(^|[\\/])(\.env(?!\.(example|sample|template)$)[^\\/]*|[^\\/]*\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk)|id_(rsa|dsa|ecdsa|ed25519)[^\\/]*|\.?netrc|\.npmrc|\.git-credentials|(credentials?|secrets?|passwords?)(\.\w+)?)$/i;
const PICTURE = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const slashes = p => p.split(path.sep).join('/');
function* walk(root, dir = '', left = { n: 20000 }) {
  let L; try { L = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return; }
  for (const f of L.sort((a, b) => a.isDirectory() - b.isDirectory() || a.name.localeCompare(b.name))) {
    if (left.n-- <= 0) return; if (f.isSymbolicLink()) continue; const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (SKIP.test(f.name)) continue; yield { p, dir: true }; yield* walk(root, p, left); } else if (f.isFile()) yield { p };
  }
}
// *.js fits a name anywhere, src/**/*.js a path.
function glob(g) {
  g = slashes(String(g)).replace(/^\.?\//, ''); const re = g.replace(/\{([^{}]+)\}|(\*\*\/)|(\*\*)|(\*)|(\?)|([.+^$()|[\]\\{}])/g, (m, or, any, two, one, q, c) => or ? `(?:${or.split(',').map(x => x.replace(/[^\w*-]/g, '\\$&').replace(/\*/g, '[^/]*')).join('|')})` : any ? '(?:.*/)?' : two ? '.*' : one ? '[^/]*' : q ? '[^/]' : '\\' + c);
  return new RegExp(`${g.includes('/') ? '^' : '(?:^|/)'}${re}$`, 'i');
}
// The first look at a folder, so that an AI does not have to ask what is there.
function glance(cwd) {
  try { const L = fs.readdirSync(cwd, { withFileTypes: true }).filter(f => !SKIP.test(f.name)); return L.length ? `In the working folder: ${L.slice(0, 40).map(f => f.name + (f.isDirectory() ? '/' : '')).join(', ')}${L.length > 40 ? ` and ${L.length - 40} more` : ''}` : 'The working folder is empty.'; } catch { return ''; }
}
function readText(f) { const b = fs.readFileSync(f); if (b[0] === 0xff && b[1] === 0xfe) return b.toString('utf16le').slice(1); if (b.subarray(0, 8000).includes(0)) throw new Error('This is not a text file, so it cannot be read here.'); return b.toString('utf8'); }
const pdf = file => new Promise(done => {
  const w = new Worker(path.join(__dirname, 'vault-pdf.js'), { resourceLimits: { maxOldGenerationSizeMb: 512 }, stdout: true, stderr: true }), end = t => { clearTimeout(timer); w.terminate(); done(t); }, timer = setTimeout(end, 30000, null);
  w.on('message', m => end(m.text)).on('error', () => end(null)).on('exit', () => end(null)); w.postMessage({ id: 1, file });
});
async function readAny(f) {
  if (!/\.(pdf|docx|pptx)$/i.test(f)) return readText(f);
  const r = await require('./vault-read').read(f, fs.statSync(f), pdf); if (!r.text) throw new Error('No text could be read from this file. It may be a scan or protected.'); return r.text;
}

/* ---------- changing ---------- */
// Small models often get the spaces wrong. When exactly one place has the same lines apart from their indentation, that is the place.
function loosely(text, find, put) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n', L = text.split(/\r?\n/), F = find.replace(/\r/g, '').split('\n'); while (F.length && !F[0].trim()) F.shift(); while (F.length && !F.at(-1).trim()) F.pop();
  if (!F.length || F.join('').trim().length < 4) return null; const hits = [];
  for (let i = 0; i + F.length <= L.length; i++) if (F.every((x, j) => x.trim() === L[i + j].trim())) hits.push(i);
  if (hits.length !== 1) return null; const at = hits[0], lead = s => s.match(/^\s*/)[0], a = lead(L[at]), b = lead(F[0]), own = new Map(F.map((x, j) => [lead(x), lead(L[at + j])]));
  const P = put.replace(/\r/g, '').replace(/^\n+|\n+$/g, '').split('\n').map(x => !x.trim() ? x : own.has(lead(x)) ? own.get(lead(x)) + x.trimStart() : a.startsWith(b) ? a.slice(0, a.length - b.length) + x : b.startsWith(a) && x.startsWith(b.slice(0, b.length - a.length)) ? x.slice(b.length - a.length) : x);
  return [...L.slice(0, at), ...(put.trim() ? P : []), ...L.slice(at + F.length)].join(nl);
}
function closest(text, find) {
  const L = text.split(/\r?\n/), want = find.split(/\r?\n/).map(x => x.trim()).filter(x => x.length > 3).sort((a, b) => b.length - a.length); let at = -1;
  for (const x of want) if ((at = L.findIndex(l => l.includes(x))) >= 0) break; if (at < 0) return '';
  return ` The closest place is near line ${at + 1}:\n${L.slice(Math.max(0, at - 3), at + 4).map(l => l.slice(0, 300)).join('\n')}`;
}
function around(was, now) { // the changed lines, so that the AI sees what it did without reading again
  const A = was.split('\n'), B = now.split('\n'); let a = 0; while (a < A.length && a < B.length && A[a] === B[a]) a++; let z = 0; while (z < A.length - a && z < B.length - a && A[A.length - 1 - z] === B[B.length - 1 - z]) z++;
  const from = Math.max(0, a - 2), to = Math.min(B.length, B.length - z + 2); return `Lines ${from + 1} to ${to} are now:\n${cut(B.slice(from, to).map(l => l.slice(0, 300)).join('\n'), 1500)}`;
}

/* ---------- commands ---------- */
const PRE = "$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.UTF8Encoding]::new();$OutputEncoding=[Text.UTF8Encoding]::new();$global:LASTEXITCODE=0;";
// PowerShell wraps its own errors in XML when nobody watches. This gives back the words.
const plainErrors = t => t.replace(/#< CLIXML\s*/g, '').replace(/<Objs [\s\S]*?<\/Objs>/g, x => [...x.matchAll(/<S S="(?:Error|Warning)">([\s\S]*?)<\/S>/g)].map(m => m[1]).join('').replace(/_x000D_/g, '').replace(/_x000A_/g, '\n').replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'));
// Resolves to { ok, out }. born(stop) hands over a way to end it.
const shell = (command, cwd, seconds, born, heard) => new Promise(done => {
  const { kill } = require('./ais'), win = process.platform === 'win32', code = `${PRE}\n${command}\n$plaitOk=$?; if ($LASTEXITCODE) { exit $LASTEXITCODE } elseif (-not $plaitOk) { exit 1 }`;
  const child = win ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-OutputFormat', 'Text', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')], { cwd, windowsHide: true, env: { ...process.env, NO_COLOR: '1', GIT_PAGER: 'cat', PAGER: 'cat', GIT_TERMINAL_PROMPT: '0', PYTHONIOENCODING: 'utf-8' }, stdio: ['ignore', 'pipe', 'pipe'] }) : spawn('sh', ['-c', command], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  let head = '', tail = '', lost = 0, why = '', over = false; const add = d => { if (head.length < 4000) { const n = 4000 - head.length; head += d.slice(0, n); d = d.slice(n); } tail += d; if (tail.length > 60000) { lost += tail.length - 30000; tail = tail.slice(-30000); } };
  const say = () => plainErrors(head + (lost ? `\n[${lost} characters left out here]\n` : '') + tail).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r\n/g, '\n');
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', d => { add(d); heard?.(); });
  const stop = text => { why ||= text; kill(child); setTimeout(end, 3000, null).unref?.(); }, timer = Number.isFinite(seconds) ? setTimeout(() => stop(`Stopped after ${seconds} seconds, because it had not ended by itself.`), seconds * 1000) : null; born?.(() => stop('Stopped.'), say);
  function end(n) { if (over) return; over = true; clearTimeout(timer); const out = say().trim(); done({ ok: n === 0 && !why, out: cut(out, 12000) + (why ? `\n${why}` : n ? `\n(It ended with code ${n}.)` : '') || '(It printed nothing.)' }); }
  child.on('error', e => { why ||= e.message; end(1); }).on('close', end);
});

/* ---------- using them ---------- */
// Models send "5" for 5 and "true" for true.
function fit(def, a) {
  const P = def.function.parameters?.properties || {}, out = {};
  for (const [k, v] of Object.entries(a)) { const t = P[k]?.type; if (v === null && !(def.function.parameters.required || []).includes(k)) continue; out[k] = typeof v === 'string' && (t === 'integer' || t === 'number') && v.trim() && Number.isFinite(+v) ? +v : typeof v === 'string' && t === 'boolean' && /^(true|false)$/i.test(v) ? /^true$/i.test(v) : typeof v === 'string' && (t === 'array' || t === 'object') && /^\s*[[{]/.test(v) ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v; }
  return out;
}
// o: { cwd, consult, may, tools, tool, part }. read: what this AI has seen of each file. Returns text, or { content } with pictures.
async function useTool(name, a, o, on, read = new Map()) {
  const all = [...FILES, LOOK, ...(o.consult ? [] : [RUN, ...(o.jobs ? [CHECK] : [])]), PLAN, ...(o.tools || [])], def = all.find(t => t.function.name === name); if (!def) throw new Error(`There is no tool called ${name}. You have: ${all.map(t => t.function.name).join(', ')}.`);
  a = fit(def, a); const need = (def.function.parameters?.required || []).filter(k => a[k] === undefined || a[k] === null); if (need.length) throw new Error(`Nothing was done, because this is missing: ${need.join(', ')}. Call ${name} again with it.`);
  const mark = (n, detail, p) => on.tool?.({ name: n, detail: String(detail), id: o.call, ...(p && { path: p }) }), part = o.part || PART, root = o.cwd;
  if (name === 'list_files') {
    const base = inside(root, a.path), top = slashes(path.relative(fs.realpathSync.native(root), base)), fits = a.pattern && glob(a.pattern), L = []; let n = 0; mark('List', a.pattern || a.path || 'the folder');
    if (!fs.statSync(base, { throwIfNoEntry: false })?.isDirectory()) throw new Error('That folder does not exist.');
    for (const f of walk(base)) { const p = slashes(f.p), full = top ? `${top}/${p}` : p; if (fits ? f.dir || !(fits.test(p) || fits.test(full)) : false) continue; if (++n <= 300) L.push(full + (f.dir ? '/' : '')); }
    return L.length ? L.join('\n') + (n > 300 ? `\n[${n - 300} more. Give a path or pattern to narrow it.]` : '') : fits ? 'No file fits that pattern.' : 'The folder is empty.';
  }
  if (name === 'search_files') {
    const q = String(a.text), out = []; if (!q.trim()) throw new Error('Give a text to find.'); mark('Search', q); let re = null;
    if (a.regex) { try { re = new RegExp(q, 'i'); } catch (e) { throw new Error(`That is not a valid regular expression: ${e.message}`); } }
    const low = q.toLowerCase(), hit = l => re ? re.test(l.slice(0, 5000)) : l.toLowerCase().includes(low), base = inside(root, a.path), real = fs.realpathSync.native(root), ctx = Math.min(5, Math.max(0, a.context || 0)); let hits = 0;
    const st = fs.statSync(base, { throwIfNoEntry: false }); if (!st) throw new Error('That path does not exist.');
    const until = Date.now() + 8000, L = st.isFile() ? [{ p: '' }] : walk(base);
    for (const f of L) {
      if (hits >= 80 || Date.now() > until) { out.push('[There are more. Narrow the search to see them.]'); break; } if (f.dir) continue; const p = path.join(base, f.p), rel = slashes(path.relative(real, p)); if (SECRET.test(rel)) continue;
      let t; try { if (fs.statSync(p).size > 2e6) continue; t = readText(p); } catch { continue; } if (!re && !t.toLowerCase().includes(low)) continue;
      const T = t.split(/\r?\n/); let shown = -1; for (let i = 0; i < T.length && hits < 80; i++) if (hit(T[i])) { hits++; if (!ctx) out.push(`${rel}:${i + 1}: ${T[i].trim().slice(0, 240)}`); else { const from = Math.max(shown + 1, i - ctx), to = Math.min(T.length - 1, i + ctx); if (from > shown + 1 || shown < 0) out.push(`-- ${rel}`); for (let j = from; j <= to; j++) out.push(`${j + 1}: ${T[j].slice(0, 240)}`); shown = Math.max(shown, to); } }
    }
    return cut(out.join('\n'), part) || 'Not found in any text file here.';
  }
  if (name === 'read_file') {
    const f = inside(root, a.path), st = fs.statSync(f, { throwIfNoEntry: false }); if (!st) throw new Error(`There is no file ${a.path}. Use list_files to see what is here.`); if (st.isDirectory()) throw new Error('That is a folder. Use list_files.');
    if (PICTURE[path.extname(f).toLowerCase()]) throw new Error('That is a picture. Use view_image if you have it.');
    if (SECRET.test(f) && (o.consult || !(await on.ask({ kind: 'tool', name: 'Read a private file', detail: String(a.path), full: `${a.path}\n\nIts name suggests passwords or keys. The text goes to the company of this AI.` })).ok)) throw new Error('This file may hold passwords or keys, and it was not allowed.');
    mark('Read', a.path); const T = (await readAny(f)).split(/\r?\n/), from = Math.min(T.length, Math.max(1, a.start || 1)) - 1, most = Math.max(1, a.lines || Infinity); let to = from, n = 0, whole = true;
    const out = []; while (to < T.length && to - from < most) { let l = T[to]; if (l.length > WIDE && T.length > 1 || l.length > part) { l = l.slice(0, Math.min(WIDE, part)) + ` [line cut, ${l.length} characters]`; whole = false; } if (n + l.length > part && out.length) break; out.push(l); n += l.length + 1; to++; }
    const was = read.get(f); read.set(f, { to: from <= (was?.to || 0) && whole ? Math.max(to, was?.to || 0) : was?.to || 0, all: T.length, at: st.mtimeMs });
    return (out.join('\n') || '(The file is empty.)') + (from || to < T.length ? `\n\n[Lines ${from + 1} to ${to} of ${T.length}.${to < T.length ? ` Read on with start ${to + 1}.` : ''}]` : '');
  }
  if (name === 'view_image') {
    const f = inside(root, a.path), type = PICTURE[path.extname(f).toLowerCase()]; if (!type) throw new Error('That is not a picture this tool can open.'); const b = fs.readFileSync(f); if (b.length > 8e6) throw new Error('That picture is too large.');
    mark('View', a.path); return { content: [{ type: 'image', data: b.toString('base64'), mimeType: type }] };
  }
  if (WRITES.includes(name) && (!o.consult || o.may)) {
    const f = inside(root, a.path), old = there(f) ? readText(f) : null; let next = String(a.content), note = '';
    if (o.consult && !o.may([f])) return 'Not part of your task. Write only the files your brief gives you.';
    if (name === 'edit_file') {
      if (old === null) throw new Error('That file does not exist. Use write_file to create it.');
      let find = String(a.find), put = String(a.replace); if (!find) throw new Error('find is empty. Give the text to replace.'); if (find === put) throw new Error('find and replace are the same, so nothing would change.');
      if (!old.includes(find) && old.includes('\r\n')) { find = find.replace(/\r?\n/g, '\r\n'); put = put.replace(/\r?\n/g, '\r\n'); }
      const n = old.split(find).length - 1; if (n > 1 && !a.all) throw new Error(`That text occurs ${n} times. Include more of the lines around it, or set all to true.`);
      if (n) next = old.split(find).join(put); else { next = loosely(old, String(a.find), String(a.replace)); if (next === null) throw new Error(`That text is not in the file. Read the file again and copy the text exactly.${closest(old, String(a.find))}`); note = ' The spaces in find were different, so the lines were matched without them.'; }
    } else if (old) {
      const r = read.get(f); if (!r) throw new Error('This file exists and you have not read it. Read it first, or use edit_file.'); if (r.to < r.all) throw new Error('You have read only part of this file, so replacing all of it would lose the rest. Use edit_file, or read the rest first.');
      if (r.at && fs.statSync(f).mtimeMs !== r.at) throw new Error('This file changed after you read it. Read it again first.');
    }
    if (next === old) return 'The file already has exactly this content.';
    if (!o.consult && !(await on.ask({ kind: 'tool', name: 'Write', detail: String(a.path), path: f, full: next, edit: { path: f, now: next } })).ok) throw new Error('The user said no. Do not try it another way. Ask what they want, or go on without it.');
    if (there(f) && old === null || old !== null && readText(f) !== old) throw new Error('The file changed meanwhile, so nothing was written. Read it again.');
    fs.mkdirSync(path.dirname(f), { recursive: true }); mark('Write', a.path, f); fs.writeFileSync(f, next); const lines = next.split(/\r?\n/).length, was = read.get(f);
    read.set(f, { to: name === 'write_file' || was && was.to >= was.all ? lines : was?.to || 0, all: lines, at: fs.statSync(f).mtimeMs }); return `Saved.${note}${name === 'edit_file' ? ' ' + around(old, next) : ''}`;
  }
  if (name === 'update_plan') {
    const L = (Array.isArray(a.steps) ? a.steps : []).map(x => typeof x === 'string' ? { t: x, state: 'todo' } : { t: String(x?.text || x?.step || ''), state: /^(done|completed?)$/i.test(x?.state || x?.status) ? 'done' : /^(now|in.?progress|doing)$/i.test(x?.state || x?.status) ? 'now' : 'todo' }).filter(x => x.t.trim()); if (!L.length) throw new Error('Give the steps of the plan.');
    on.plan?.(L); o.planned?.(L); return `Noted, ${L.filter(x => x.state === 'done').length} of ${L.length} done.`;
  }
  if (name === 'check_command') { mark(a.stop ? 'Stop command' : 'Watch', o.jobs.name(a.id)); return o.jobs.check(a); }
  if (name === 'run_command' && a.background && o.jobs) {
    const cmd = String(a.command).trim(); if (!cmd) throw new Error('The command is empty.');
    if (!(await on.ask({ kind: 'tool', name: 'PowerShell in the background', detail: 'It keeps running until it ends or you stop it.', full: cmd })).ok) throw new Error('The user said no. Do not try it another way. Ask what they want, or go on without it.');
    mark('PowerShell', cmd); return o.jobs.start(cmd, root);
  }
  if (name === 'run_command') {
    const cmd = String(a.command).trim(); if (!cmd) throw new Error('The command is empty.'); const secs = Math.min(600, Math.max(1, a.seconds || 120));
    if (!(await on.ask({ kind: 'tool', name: 'PowerShell', detail: cmd, full: cmd })).ok) throw new Error('The user said no. Do not try it another way. Ask what they want, or go on without it.');
    mark('PowerShell', cmd); const r = await shell(cmd, root, secs, o.born); on.result?.(o.call, r.ok, r.out); return (r.ok ? '' : 'It failed.\n') + cut(r.out, part);
  }
  if (name === 'web_search') mark('Web search', a.query); if (name === 'open_page') mark(a.save ? 'Download file' : 'Open a page', a.url);
  if (o.tool && o.tools?.some(t => t.function.name === name)) return o.tool(name, a);
  throw new Error('That tool is not available here.');
}
module.exports = { inside, glance, readText, readAny, pdf, useTool, shell, FILES, LOOK, RUN, CHECK, PLAN, WRITES, CALM, PART, PICTURE };
