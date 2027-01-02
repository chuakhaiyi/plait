// What an AI should hear before its answer ends: code or paragraphs it wrote that are here already, and files that usually change together. No AI is asked for it.
const path = require('node:path'), { base, TEST } = require('./vault-rank');
const { terms, words, fold, split, LANG, CJK } = require('./vault-read');

const tidy = p => String(p || '').replaceAll('\\', '/').replace(/^\.\//, ''), ext = p => path.extname(p).slice(1).toLowerCase(), bare = p => base(p).replace(/\.[^.]+$/, '');
const tail = s => { s = String(s || '').trim(); const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf('::'), s.lastIndexOf(' ')); return i < 0 ? s : s.slice(i + (s.startsWith('::', i) ? 2 : 1)); };
const safeRead = (fn, p) => { try { return typeof fn === 'function' ? String(fn(p) || '') : ''; } catch { return ''; } };
const KW = new Set('if else elif for while do switch case default break continue return try catch except finally throw raise async await new delete del typeof instanceof in of is not and or const let var val function def fn func fun class struct enum interface trait impl extends super self this cls true false null nil none undefined void yield from import export pub mut ref match loop mod use crate go defer chan select range package with as pass lambda assert public private protected static final abstract override virtual'.split(' '));

const NOT_FN = /^\s*(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+|pub\s+)?(?:class|interface|enum|struct|record|trait|protocol|namespace|module|mod|union|type)\b/;
const NON_FN_VAR = /^\s*(?:(?:export\s+)?(?:const|let|var)\s+[\w$]+[^=\n]*=(?!\s*(?:async\s+)?(?:function\b|\([^)\n]*\)\s*(?::[^=\n]+)?=>|[\w$]+\s*=>))|[A-Z][A-Z0-9_]{2,}\s*(?::[^=]+)?=)/;
const TOK = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|===|!==|==|!=|<=|>=|&&|\|\||=>|->|\?\?|\?\.|::|<<|>>|[+\-*/]=|\d+(?:\.\d+)?|[\w$]+|[{}()[\].,:;?+\-*/%!<>|=~^&]/g;
const common = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; const [s, l] = a.size < b.size ? [a, b] : [b, a]; for (const x of s) if (l.has(x)) n++; return n; };
const jac = (a, b) => { const n = common(a, b); return n ? n / (a.size + b.size - n) : 0; };
const calls = (a, b, linked) => { const esc = b.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`(?:^|[^\\w$.])${esc}\\s*\\(`), dot = new RegExp(`\\.${esc}\\s*\\(`); return a.fold !== b.fold ? re.test(a.body) || dot.test(a.body) : dot.test(a.body) || (linked && re.test(a.body)); };
function bodyOf(clean, name, e) {
  const at = Math.max(0, clean.indexOf(name)), op = clean.indexOf('(', at), ar = clean.indexOf('=>', at); if (ar >= 0 && (op < 0 || ar < op)) return clean.slice(ar + 2);
  let i = op; if (op >= 0) { for (let d = 0; i < clean.length; i++) { if (clean[i] === '(') d++; else if (clean[i] === ')' && !--d) { i++; break; } } } else i = at;
  const br = e === 'py' || e === 'pyi' ? clean.indexOf(':', i) : clean.indexOf('{', i), ar2 = clean.indexOf('=>', i), nl = clean.indexOf('\n', i);
  return br >= i && (ar2 < 0 || br < ar2 || /^\s*(?:export\s+)?(?:async\s+)?function\b/.test(clean)) ? clean.slice(br + 1) : ar2 >= i ? clean.slice(ar2 + 2) : nl >= 0 ? clean.slice(nl + 1) : '';
}
function funcs(text, p) {
  const e = ext(p); if (!text || !LANG[e]) return [];
  const { parts, L } = split(text, p), hashCom = /^(py|pyi|rb|sh|bash|r|jl|ex|exs)$/.test(e), out = [];
  for (const x of parts) {
    if (x.kind !== 'symbol' || !x.first || !x.label) continue;
    const from = x.all ? x.all[0] : x.a, to = x.all ? x.all[1] : x.b; let def = from;
    while (def <= to && (!L[def - 1].trim() || /^\s*(\/\/|\/\*|\*|#|--|@|\[)/.test(L[def - 1]))) def++; if (def > to) continue;
    const head = L[def - 1], name = tail(x.label); if (!name || /^\//.test(name) || NOT_FN.test(head) || NON_FN_VAR.test(head) || !/[(]|=>|\b(function|def|fn|func|fun|defp)\b/.test(head)) continue;
    const raw = L.slice(def - 1, to).join('\n'), clean = hashCom ? raw.replace(/#[^\n]*/g, '') : raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<![:\\])\/\/[^\n]*/g, '');
    const codeLines = clean.split('\n').filter(l => l.trim() && !/^[{}()[\];]+$/.test(l.trim())).length, body = bodyOf(clean, name, e);
    const params = new Set((/\(([^)]{0,200})\)/.exec(head)?.[1] || '').match(/[A-Za-z_$][\w$]*/g) || []), rawToks = body.match(TOK) || [], norm = [];
    for (let i = 0; i < rawToks.length; i++) { const t = rawToks[i], prev = rawToks[i - 1], next = rawToks[i + 1]; norm.push(/^['"`]/.test(t) ? (t.length <= 24 ? t.toLowerCase() : '""') : /^\d/.test(t) ? '0' : /^[A-Za-z_$]/.test(t) ? (KW.has(t) ? t : t === name ? 'SELF' : (prev === '.' || prev === '?.' || prev === '::') ? t : (next === '(' && !params.has(t)) ? t : '$') : t); }
    const sh = new Set(), bt = new Set(); for (let i = 0; i + 3 < norm.length; i++) sh.add(`${norm[i]} ${norm[i + 1]} ${norm[i + 2]} ${norm[i + 3]}`);
    for (const w of words(body)) for (const t of terms(w)) if (!KW.has(t) && t.length > 2) bt.add(t);
    out.push({ name, fold: fold(name), line: def, codeLines, nTok: norm.length, sh, bt, body });
  }
  return out;
}
// The documents that share the rarest of these words, best first. ok(d): which ones count.
function likely(S, ix, bag, ok, most = 12) {
  const sc = new Map(); let used = 0;
  for (const [, id] of [...bag].map(t => [t, S.dict.get(t)]).filter(([, id]) => id !== undefined && id < ix.df.length && ix.df[id] > 0 && ix.df[id] < Math.max(25, ix.B * .35)).sort((a, b) => ix.df[a[1]] - ix.df[b[1]])) {
    const w = Math.log(1 + ix.B / ix.df[id]); let hit = false; for (let i = ix.at[id]; i < ix.at[id + 1]; i++) { const d = ix.docs[ix.doc[ix.post[i] >>> 3]]; if (ok(d)) { sc.set(d, (sc.get(d) || 0) + w); hit = true; } } if (hit && ++used >= 10) break; // a word that only the new text has tells nothing
  }
  return [...sc].sort((a, b) => b[1] - a[1]).slice(0, most).map(([d]) => d);
}
// Functions that are new in `changed` ([{ p, before, after }]) and do what another file does already. read(p): the text of another file.
function twins(S, ix, changed, opts = {}) {
  const { read } = opts || {}, parsed = new Map(), afterMap = new Map(), removed = [], cache = new Map(), hits = [];
  for (const c of changed) if (c?.p && typeof c.after === 'string') { const p = tidy(c.p); afterMap.set(p.toLowerCase(), c.after); if (!LANG[ext(p)] || TEST.test(p)) continue; const bf = funcs(c.before || '', p), af = funcs(c.after, p), aNames = new Set(af.map(f => f.fold)); for (const f of bf) if (!aNames.has(f.fold)) removed.push(f); parsed.set(p, { bf, af }); }
  const getFns = p => { const k = p.toLowerCase(); if (!cache.has(k)) cache.set(k, funcs(afterMap.has(k) ? afterMap.get(k) : safeRead(read, p), p)); return cache.get(k); };
  // The limits come from replaying the whole history of a real project: the same name alone is nearly always chance, real copies also share their shape and most of their words.
  const isTwin = (a, b, linked) => {
    if (a.codeLines < 4 || b.codeLines < 4 || a.nTok < 14 || b.nTok < 14 || a.sh.size < 10 || b.sh.size < 10) return null;
    const bsim = jac(a.sh, b.sh); if ((calls(a, b, linked) || calls(b, a, linked)) && bsim < .65) return null;
    if (bsim >= .62) return { why: 'body', score: 1 + bsim };
    if (a.fold === b.fold) { const n = common(a.bt, b.bt), ov = n / (Math.min(a.bt.size, b.bt.size) || 1); if (bsim >= .2 && ov >= .7) return { why: 'name', score: .7 + bsim + ov * .3 }; }
    return null;
  };
  for (const [p, { bf, af }] of parsed) {
    const low = p.toLowerCase(), bNames = new Set(bf.map(f => f.fold)), srcDoc = ix.byPath?.get(low), cands = new Set();
    const fresh = af.filter(f => f.codeLines >= 4 && f.nTok >= 14 && f.sh.size >= 10 && !bNames.has(f.fold) && !bf.some(o => jac(f.sh, o.sh) >= .62) && !removed.some(r => r.fold === f.fold || jac(f.sh, r.sh) >= .62));
    if (!fresh.length) continue;
    for (const f of fresh) {
      for (const d of ix.docs) if (d.t === 'f' && d.p.toLowerCase() !== low && LANG[ext(d.p)] && !TEST.test(d.p) && (d.parts || []).some(x => x[1] === 2 && fold(tail(x[0])) === f.fold)) cands.add(d);
      for (const d of likely(S, ix, f.bt, d => d.t === 'f' && d.p.toLowerCase() !== low && LANG[ext(d.p)] && !TEST.test(d.p))) cands.add(d);
    }
    for (const d of cands) {
      const ofns = getFns(d.p); if (!ofns.length) continue;
      // Skip files that already shared several twins before the change (copies on purpose).
      let prior = 0; for (const b of bf) if (b.codeLines >= 4 && ofns.some(o => o.codeLines >= 4 && (b.fold === o.fold || jac(b.sh, o.sh) >= .62))) if (++prior >= 2) break;
      if (prior >= 2) continue;
      const linked = !!(srcDoc && ix.near[srcDoc.n]?.has(d.n));
      for (const f of fresh) { let best = null; for (const o of ofns) { const m = isTwin(f, o, linked); if (m && (!best || m.score > best.score)) best = { p, name: f.name, line: f.line, other: { p: d.p, name: o.name, line: o.line }, why: m.why, score: m.score }; } if (best) hits.push(best); }
    }
  }
  const seen = new Set(), out = [];
  for (const h of hits.sort((a, b) => b.score - a.score)) { const k = `${h.p}:${h.name}`; if (seen.has(k)) continue; seen.add(k); out.push({ p: h.p, name: h.name, line: h.line, other: h.other, why: h.why }); if (out.length >= 3) break; }
  return out;
}

/* ---------- writing: a paragraph that stands in another document already ---------- */
const PROSE = /\.(md|mdx|markdown|txt|text|rst|tex|org|adoc|docx)$/i, SOURCE = /\.(md|mdx|markdown|txt|text|rst|tex|org|adoc|docx|pdf)$/i, SAME = .5, RUNS = 4;
// Words in order, with the line each stands on. Chinese, Japanese, Korean and Thai count by character.
function inOrder(text) {
  const out = [], at = []; text.split('\n').forEach((l, i) => { for (const w of words(l)) { const f = fold(w).replace(/^_+|_+$/g, ''); if (!f) continue; for (const x of CJK.test(f) ? f : [f]) { out.push(x); at.push(i + 1); } } }); return { out, at };
}
const runs = L => { const s = new Set(); for (let i = 0; i + RUNS <= L.length; i++) s.add(L.slice(i, i + RUNS).join(' ')); return s; };
const held = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return a.size ? n / a.size : 0; };
// The paragraphs worth comparing: long enough to be no accident, and no quotation, list of sources, table or code.
function paragraphs(text, lines) {
  const out = []; let cur = [], from = 0, code = false; const L = text.split('\n');
  const end = () => { if (!cur.length) return; const t = cur.join('\n'), { out: W } = inOrder(t), cjk = W.filter(w => CJK.test(w)).length; cur = [];
    const q = (t.match(/["\u201c\u00ab\u300c][^"\u201d\u00bb\u300d]{20,}["\u201d\u00bb\u300d]/g) || []).join('').length; if (W.length < (cjk > W.length / 2 ? 40 : 25) || q > t.length / 2 || t.split(/\s+/).filter(w => /^[\p{L}\p{M}\p{P}]+$/u.test(w) && !/[\\/<>{}=_]/.test(w)).length < t.split(/\s+/).length * .6 || /\bdoi\b|https?:\/\/|\((?:19|20)\d\d[a-z]?\)\.\s/i.test(t) && W.length < 60) return;
    out.push({ line: from, say: t.replace(/[*_`\\]+/g, '').replace(/^[\s#+\d.)-]+/, '').replace(/\s+/g, ' ').split(' ').slice(0, 9).join(' ').slice(0, 70).replace(/[\ud800-\udbff]$/, ''), set: runs(W), W }); };
  L.forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { end(); code = !code; return; } if (code || !l.trim() || /^\s*(>|\||#{1,6}\s)/.test(l)) { end(); return; }
    if (lines || /^\s*(?:[-*+]|\d+[.)])\s/.test(l) || cur.at(-1)?.length > 200) end(); if (!cur.length) from = i + 1; cur.push(l);
  }); end(); return out;
}
// What of `changed` ([{ p, before, after }], p a file or a page) is new writing. given: what the user wrote or pasted in the chat, which is meant to be used.
function drafts(changed, given = '') {
  const his = runs(inOrder(given).out); return changed.flatMap(c => {
    if (typeof c.after !== 'string' || !(c.page || PROSE.test(c.p))) return []; const lines = /\.docx$/i.test(c.p), all = paragraphs(c.after, lines), was = runs(inOrder(c.before || '').out), fresh = all.filter(x => held(x.set, was) < SAME && held(x.set, his) < SAME);
    return fresh.length ? [{ ...c, all, fresh, set: runs(inOrder(c.after).out) }] : [];
  });
}
// Where such paragraphs could stand already: other documents of the folder, and conversations with a page.
function shelf(S, ix, L) {
  const got = new Set(); for (const c of L) { const low = tidy(c.p).toLowerCase(); for (const x of c.fresh.slice(0, 60)) { const bag = new Set(x.W.flatMap(terms)); for (const d of likely(S, ix, bag, d => d.t === 'f' ? !!d.u && SOURCE.test(d.p) && (c.page || d.p.toLowerCase() !== low) : d.t === 'c' && d.turns?.some(t => t.g), 6)) got.add(d); } } return [...got].slice(0, 40);
}
// others: [{ p, text, unit, page, title }]. A document that is mostly the same is another version or an export of it, and a paragraph found everywhere is a standard one. Neither is said.
function copies(L, others) {
  const out = [], O = others.map(o => { const { out: W, at } = inOrder(o.text), place = new Map(); for (let i = 0; i + RUNS <= W.length; i++) { const k = W.slice(i, i + RUNS).join(' '); if (!place.has(k)) place.set(k, at[i]); } return { ...o, place }; });
  for (const c of L) {
    const P = O.filter(o => o.place.size && o.p.toLowerCase() !== c.p.toLowerCase() && held(new Set(o.place.keys()), c.set) < .5 && held(c.set, o.place) < .5);
    for (const x of c.fresh) {
      const twin = c.all.find(y => y !== x && (!c.fresh.includes(y) || y.line < x.line) && held(x.set, y.set) >= .75), hits = P.map(o => ({ o, v: held(x.set, o.place) })).filter(h => h.v >= SAME).sort((a, b) => b.v - a.v);
      if (twin) { out.push({ p: c.p, title: c.title, name: x.say, line: x.line, why: 'text', score: 2, other: { p: c.p, title: c.title, line: twin.line } }); continue; } if (!hits.length || hits.length > 2) continue;
      const { o, v } = hits[0], at = [...x.set].flatMap(k => o.place.get(k) ?? []).sort((a, b) => a - b), line = at[at.length >> 1], head = o.unit === 'page' ? /^# Page (\d+)/.exec(o.text.split('\n').slice(0, line).findLast(l => /^# Page \d+/.test(l)) || '')?.[1] : '';
      if (out.some(y => y.p === o.p && y.other.p === c.p)) continue; out.push({ p: c.p, title: c.title, name: x.say, line: x.line, why: 'text', score: v, other: { p: o.p, title: o.title, ...(o.chat && { chat: o.chat }), ...(head ? { page: +head } : { line }) } });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3).map(({ score, ...x }) => x);
}

// Files that changed in the same answers as these ones: at least twice, and in at least half of the answers that touched either. Answers that changed many files say nothing.
function together(ix, paths, most = 3) {
  const mine = new Set(paths.map(p => tidy(p).toLowerCase())), all = new Map(), both = new Map();
  for (const d of ix.docs) if (d.t === 'c') for (const t of d.turns || []) {
    const F = [...new Set((t.f || []).map(f => tidy(f).toLowerCase()))]; for (const f of F) all.set(f, (all.get(f) || 0) + 1); if (F.length > 20) continue;
    for (const a of F) if (mine.has(a)) for (const b of F) if (!mine.has(b)) both.set(`${a}\0${b}`, (both.get(`${a}\0${b}`) || 0) + 1);
  }
  const best = new Map(); for (const [k, n] of both) { const [a, b] = k.split('\0'), share = n / (all.get(a) + all.get(b) - n), d = ix.byPath.get(b); if (n < 2 || share < .5 || !d || best.get(d.p)?.n >= n) continue; best.set(d.p, { p: d.p, n, with: base(a) }); }
  return [...best.values()].sort((a, b) => b.n - a.n).slice(0, most);
}
module.exports = { twins, together, drafts, shelf, copies };
