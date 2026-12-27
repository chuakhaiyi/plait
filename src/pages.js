// Pages: documents an AI writes for the user, kept in the work itself instead of in a file.
// Each version is a message of its own, { r: 'page', id, title, t, at, by }, so saving, searching, sending and catching up treat it like any other.
const crypto = require('node:crypto'), { Marked } = require('marked'), { diff } = require('./diff');
const TYPES = { docx: 'Word document', pdf: 'PDF', md: 'Markdown', txt: 'Plain text', html: 'Web page' }, MOST = 400000, PART = 30000;

const str = description => ({ type: 'string', description });
const TOOL = { name: 'page', description: 'Write a document for the user. Use it when the answer is a document in its own right that they will keep, hand in or send: an essay, report, plan, letter or study notes. Do not use it for ordinary answers, explanations, code or anything short: those belong in the chat. The user reads the page beside the chat, can edit it, and can save it as Word, PDF and other types, so never ask which type they want. New page: title and text. Change part of a page: id, find and replace. Change all of it: id and text. Read it as it is now: only id. Set as only when the user named a file type, such as "as a PDF": that makes a real file in the working folder instead of a page. Afterwards do not repeat the text in the chat. Say in a sentence or two what you made.',
  inputSchema: { type: 'object', required: [], properties: { title: str('The title, without the word page'), text: str('The whole document in Markdown, without the title'), id: str('Which page, when it exists already'), find: str('The exact text to replace, with enough around it to occur only once'), replace: str('The new text for that place'), as: { type: 'string', enum: Object.keys(TYPES), description: 'Only when the user asked for this type of file' }, file: str('File name, only together with as'), start: { type: 'integer', description: 'Where to continue reading a long page' } } } };

const one = (s, n) => (s = String(s ?? '').replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n - 1).trimEnd() + '…' : s, text = x => typeof x === 'string' ? x.replace(/\r\n?/g, '\n') : undefined;
const same = (a, b) => a.replace(/[*_`#\s]+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
const versions = (all, id) => all.filter(m => m.r === 'page' && m.id === id);
const newest = all => [...new Map(all.filter(m => m.r === 'page').map(m => [m.id, m])).values()];
const known = (all, id) => { const L = versions(all, String(id)); if (L.length) return L; const have = newest(all).map(m => `${m.id} ("${m.title}")`).join(', '); throw new Error(`There is no page with the id "${one(id, 40)}" here. ${have ? `These exist: ${have}.` : 'To make one, give a title and text without an id.'}`); };

// The title is shown above the text, so a text that starts with it does not repeat it.
function split(title, t) {
  const m = t.match(/^\s*#[ \t]+(.+)\n*/); title = one(title, 120);
  if (m && (!title || same(m[1], title))) return { title: title || one(m[1].replace(/[*_`]/g, ''), 120), t: t.slice(m[0].length).trimEnd() };
  return { title: title || one(t.replace(/[*_`#>]/g, '').trim().split('\n')[0], 60) || 'Page', t: t.trim() };
}

// What a call of the tool asks for. Gives { m, say }: m is the new message, or missing when nothing changes.
function change(all, a, by) {
  const L = a.id ? known(all, a.id) : [], old = L.at(-1), whole = text(a.text), find = text(a.find), put = text(a.replace);
  if (old && whole === undefined && find === undefined && !a.title) {
    const from = Math.min(old.t.length, Math.max(0, Math.floor(Number(a.start)) || 0)), end = from + PART;
    return { say: `"${old.title}", version ${L.length}${old.by === 'you' ? ', last changed by the user' : ''}:\n\n${old.t.slice(from, end)}${end < old.t.length ? `\n\n[More follows. Call again with start ${end}.]` : ''}` };
  }
  if (find !== undefined && whole !== undefined) throw new Error('Give either text, for the whole page, or find and replace, for a part of it.');
  let next;
  if (find !== undefined) {
    if (!old) throw new Error('Give the id of the page to change.'); if (!find) throw new Error('find is empty. Give the text to replace.'); if (put === undefined) throw new Error('Give replace as well. Leave it empty to remove the text.');
    const n = old.t.split(find).length - 1; if (n !== 1) throw new Error(n ? `That text occurs ${n} times. Include more of the text around it.` : 'That text is not in the page. The user may have edited it: call page with only the id to read it, then copy the text exactly.');
    next = { title: one(a.title, 120) || old.title, t: old.t.split(find).join(put) };
  } else if (whole === undefined) { if (!old) throw new Error('Give the text of the page.'); next = { title: one(a.title, 120), t: old.t }; } else next = split(a.title || old?.title, whole);
  if (!next.t.trim()) throw new Error('A page needs text.'); if (next.t.length > MOST) throw new Error(`That is too long for one page. At most ${MOST} characters fit.`);
  if (old && next.t === old.t && next.title === old.title) return { say: 'The page already reads like that. Nothing was changed.' };
  const m = { r: 'page', id: old?.id || 'p' + crypto.randomBytes(4).toString('hex'), ...next, at: Date.now(), by };
  return { m, say: `Saved as version ${L.length + 1} of "${m.title}", page id ${m.id}. The user sees it now. Do not repeat its text in the chat.` };
}

// What an AI is told when it takes part again. One that knows an earlier version gets only what changed since.
function line(m, all, seen, who) {
  const L = versions(all, m.id); if (L.length && L.at(-1) !== m) return `(${who} ${L[0] === m ? 'wrote' : 'changed'} the page "${m.title}", id ${m.id}. A newer version follows.)`;
  const old = L.findLast(x => all.indexOf(x) < seen);
  if (old) { const d = diff(old.t, m.t).lines.map(([c, t]) => c === '~' ? '[...]' : `${c} ${t}`).join('\n'), head = `(${who} changed the page "${m.title}", id ${m.id}.`; if (!d) return `${head} Only its title is new.)`; if (d.length < m.t.length * .7) return `${head} Lines with - were removed, lines with + are new:\n${d}\n)`; }
  return `${who} ${L.length > 1 ? 'changed' : 'wrote'} the page "${m.title}", id ${m.id}. It now reads:\n<page>\n${m.t}\n</page>`;
}

/* ---------- saving one page as a file ---------- */
const lexer = new Marked({ gfm: true, breaks: true }), bare = s => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[n]);
const words = L => (L || []).map(t => t.type === 'br' ? '\n' : t.type === 'html' ? '' : t.type === 'link' ? words(t.tokens) + (/^https?:/.test(t.href) && t.href !== t.text ? ` (${t.href})` : '') : t.tokens ? words(t.tokens) : bare(t.text ?? t.raw)).join('');
function plain(md) {
  const blocks = (L, pad = '') => L.map(t => t.type === 'space' || t.type === 'def' ? null : t.type === 'list' ? t.items.map((x, i) => `${pad}${t.ordered ? `${(Number(t.start) || 1) + i}.` : x.task ? (x.checked ? '[x]' : '[ ]') : '-'} ${blocks(x.tokens, pad + '   ').trimStart()}`).join(t.loose ? '\n\n' : '\n') : t.type === 'blockquote' ? blocks(t.tokens, pad + '   ') : t.type === 'table' ? [t.header, ...t.rows].map(r => pad + r.map(c => words(c.tokens)).join('\t')).join('\n') : t.type === 'hr' ? pad + '* * *' : (t.type === 'code' ? t.text : words(t.tokens || [t])).split('\n').map(l => pad + l).join('\n')).filter(x => x !== null).join(pad ? '\n' : '\n\n');
  return blocks(lexer.lexer(md));
}
// p: { title, t, at }. pdf turns a page of HTML into a PDF, see viewer.js. Gives what goes into the file.
async function save(p, as, pdf) {
  if (!Object.hasOwn(TYPES, as)) throw new Error('Unknown type of file.'); if (as === 'txt') return `${p.title}\n\n${plain(p.t)}\n`;
  const x = require('./export'), w = [{ t: p.title, created: p.at || Date.now(), segs: [], page: p.t }]; // export.js needs lib.js, which needs this file
  return as === 'md' ? x.markdown(w) : as === 'docx' ? x.docx(w) : as === 'pdf' ? pdf(x.html(w)) : x.html(w);
}
const fileName = (name, as) => { const n = one(String(name || '').split(/[\\/]/).pop().replace(new RegExp(`\\.${as}$`, 'i'), '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' '), 80).replace(/[. ]+$/, '').replace(/^\.+/, '') || 'Page'; return `${/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n) ? n + ' page' : n}.${as}`; };
// The document a call with "as" wants in a real file: new text, or a page that exists.
function real(all, a) {
  if (!Object.hasOwn(TYPES, a.as)) throw new Error(`Choose one of these types: ${Object.keys(TYPES).join(', ')}.`);
  const old = a.id && known(all, a.id).at(-1), whole = text(a.text); if (!old && !whole?.trim()) throw new Error('Give the text, or the id of a page.'); if (whole?.length > MOST) throw new Error(`That is too long. At most ${MOST} characters fit.`);
  const p = whole === undefined ? { title: one(a.title, 120) || old.title, t: old.t } : split(a.title || old?.title, whole); return { ...p, at: Date.now(), file: fileName(a.file || p.title, a.as) };
}
module.exports = { TOOL, TYPES, versions, newest, change, line, plain, save, fileName, real };
