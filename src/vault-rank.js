// Finds the right place in a space's memory: words first, then what is linked, recent and in use. See vault-worker.js for how it is kept.
const path = require('node:path'), { terms, words, stem, fold, STOP, ASK, CJK, LANG, rationale, WHY_RE } = require('./vault-read');

const TF = [1, 2, 3, 4, 6, 9, 14, 22], pack = (id, n) => id * 8 + (n <= 4 ? n - 1 : n <= 7 ? 4 : n <= 11 ? 5 : n <= 17 ? 6 : 7);
const base = p => p.slice(p.lastIndexOf('/') + 1), bare = p => base(p).replace(/\.[^.]+$/, '');
const TEST = /(^|[/._-])(tests?|specs?|__tests__|fixtures?|mocks?)([/._-]|$)/i, LEGAL = /(^|\/)(licen[cs]es?|copying|notices?|changelog|changes|authors|third.?party[^/]*)(\.[^/]*)?$/i;

/* ---------- the graph and the word index, made in memory from what is stored ---------- */
const TAILS = ['', '.js', '.ts', '.tsx', '.jsx', '.mjs', '.py', '.md', '.vue', '.svelte', '.tex', '.css', '.scss', '/index.js', '/index.ts', '/index.tsx', '/__init__.py'];
function build(S) {
  const docs = [...S.docs.values()], N = docs.length, off = new Uint32Array(N + 1); docs.forEach((d, i) => { d.n = i; off[i + 1] = off[i] + d.fw.length; });
  const B = off[N], T = S.names.length, doc = new Uint32Array(B), len = new Float32Array(B), df = new Uint32Array(T), at = new Uint32Array(T + 1);
  let b = 0, all = 0; for (const d of docs) for (const f of d.fw) { doc[b] = d.n; let n = 0; for (const x of f) { df[x >>> 3]++; n += TF[x & 7]; } len[b++] = n; all += n; }
  for (let t = 0; t < T; t++) at[t + 1] = at[t] + df[t];
  const post = new Uint32Array(at[T]), fill = at.slice(0, T); b = 0; for (const d of docs) for (const f of d.fw) { for (const x of f) post[fill[x >>> 3]++] = b * 8 + (x & 7); b++; }
  const ix = { docs, off, B, doc, len, avg: all / (B || 1), df, at, post, edges: [], near: docs.map(() => new Map()), into: new Uint32Array(N) };

  const byPath = new Map(), byBase = new Map(), byBare = new Map(), into = (m, k, d) => { const L = m.get(k); if (L) L.push(d); else m.set(k, [d]); };
  for (const d of docs) if (d.t === 'f') { const p = d.p.toLowerCase(); byPath.set(p, d); into(byBase, base(p), d); into(byBare, bare(p), d); }
  const link = (a, c, kind, what) => { if (!a || !c || a === c || ix.near[a.n].get(c.n)?.out) return; ix.edges.push([a.n, c.n, kind, what]); ix.near[a.n].set(c.n, { kind, out: true }); ix.into[c.n]++; if (!ix.near[c.n].has(a.n)) ix.near[c.n].set(a.n, { kind, out: false }); };
  const find = (d, spec) => {
    try { spec = decodeURI(spec); } catch { /* as it is */ } spec = spec.toLowerCase(); const py = d.p.endsWith('.py'), up = py && /^(\.+)(.*)$/.exec(spec), dot = up ? './' + '../'.repeat(up[1].length - 1) + up[2].replaceAll('.', '/') : py ? spec.replaceAll('.', '/') : spec, near = path.posix.normalize(path.posix.join(path.posix.dirname(d.p.toLowerCase()), dot)).replace(/\/$/, ''), typed = /\.[mc]?js$/.test(near) && near.replace(/\.[mc]?js$/, ''); // TypeScript names the .js that will be made
    for (const n of typed ? [near, typed] : [near]) for (const t of TAILS) { const x = byPath.get(n + t); if (x) return x; }
    if (up) return null;
    if (/^\.{1,2}\//.test(spec)) return null; const segs = spec.replace(/\.(js|ts|py|md)$/, '').split(/[/\\.:]+/).filter(Boolean), L = byBare.get(segs.at(-1)) || byBase.get(spec); if (!L || L.length > 50) return null;
    const tail = x => { const p = x.p.toLowerCase().replace(/\.[^./]+$/, '').split('/'); let n = 0; while (n < segs.length && n < p.length && segs[segs.length - 1 - n] === p[p.length - 1 - n]) n++; return n; }, best = [...L].sort((x, y) => tail(y) - tail(x))[0];
    return tail(best) === segs.length || (tail(best) > 1) ? best : null;
  };
  const isCode = d => !!LANG[path.extname(d.p).slice(1).toLowerCase()], posts = function* (t) { const id = S.dict.get(t); if (id !== undefined && id < T) for (let i = at[id]; i < at[id + 1]; i++) yield docs[doc[post[i] >>> 3]]; }, count = t => { const id = S.dict.get(t); return id !== undefined && id < T ? df[id] : 0; };
  const owners = new Map();
  for (const d of docs) {
    if (d.t === 'f') {
      const code = isCode(d), k = d.kin ||= { own: code ? [...new Set(d.parts.filter(p => p[1] === 2).map(p => p[0].slice(p[0].lastIndexOf('.') + 1)).filter(n => n.length > 4 && /[a-z\d][A-Z]|._./.test(n)).map(n => stem(fold(n).replace(/_/g, ''))))] : [] };
      if (k.of !== S.set1 || !k.of) { k.of = S.set1 ||= {}; k.to = [...new Set(d.to.map(s => find(d, s)?.p).filter(Boolean))]; } // where links lead stays the same until a file comes or goes
      for (const p of k.to) link(d, S.docs.get('f:' + p), code ? 'imports' : 'links to'); for (const t of k.own) (owners.get(t) || owners.set(t, new Set()).get(t)).add(d);
    }
    if (d.t === 'c') for (const t of d.turns) for (const f of t.f) link(d, byPath.get(f.toLowerCase()), 'changed');
    if (d.t === 'k') link(d, S.docs.get('c:' + d.work), 'saved from');
    if (d.t === 'n') { link(d, byPath.get((d.about || '').toLowerCase()), 'about'); link(d, S.docs.get('c:' + d.work), 'learned in'); }
  }
  for (const [name, L] of byBase) if (L.length === 1 && count(name) < 60) for (const d of posts(name)) link(d, L[0], 'mentions');
  for (const [t, set] of owners) if (set.size < 3 && count(t) < 40) for (const d of posts(t)) for (const o of set) if (!set.has(d)) link(d, o, isCode(d) ? 'uses' : 'mentions', t);
  ix.owners = owners; ix.byPath = byPath; ix.alts = new Map(); return ix;
}

/* ---------- a question ---------- */
// Plain everyday pairs, so that a question need not use the writer's own word.
const SAME = `delete remove erase drop destroy clear|create make add new build generate|begin start launch open init|end stop finish close quit terminate|folder directory dir|picture image photo img|error failure fault exception fail bug|fast quick speed performance|slow delay latency lag|show display render draw|hide conceal|save store persist write keep|load read fetch get|send post submit dispatch|receive accept|change update edit modify alter|choose select pick|check verify validate test|find search lookup query locate|setting config option preference|login signin auth authentication|logout signout|user account member person|password credential|money price cost fee payment|bill invoice|buy purchase order checkout|limit quota maximum max cap|minimum min|repeat retry again|shorten cut truncate clip trim|join combine merge concat|split divide separate|copy duplicate clone|message chat conversation|schedule cron timer|colour color|list array|key token|size length|wait timeout pause|cause reason why|result outcome finding|method approach technique|study research investigation|increase rise grow raise|decrease reduce lower decline fall|important key main central|child kid|doctor physician|car vehicle|job task work|undo revert restore rollback|send email mail notify notification|block ban forbid prevent deny refuse reject|allow permit approve grant|encrypt cipher crypto|compress zip shrink|download fetch|upload attach|teacher lecturer instructor professor|exam test quiz|deadline due|homework assignment|summary abstract overview|definition meaning define|example sample|advantage benefit strength|disadvantage drawback weakness limitation|compare difference versus|formula equation|graph chart plot|docx word|xlsx excel spreadsheet|pptx powerpoint slide|db database|repo repository|msg message|cfg conf config|err error|env environment|param parameter argument arg|func function|nav navigation|tmp temp temporary|addr address|num number|str string|doc document|btn button|js javascript|ts typescript|py python|url link address|id identifier|info information|admin administrator|app application|async asynchronous|calc calculate compute|regex regexp|diff difference|max maximum|min minimum|avg average mean|qty quantity|ref reference`.split('|').map(g => g.split(' ').map(stem));
const ALIKE = new Map(); for (const g of SAME) for (const x of g) ALIKE.set(x, [...new Set([...(ALIKE.get(x) || []), ...g.filter(y => y !== x)])]);

// At most `max` slips between two words, a swap of neighbours counts as one.
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1; let two, one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const row = [i]; let least = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1); row[j] = v; if (v < least) least = v; } if (least > max) return max + 1; two = one; one = row; }
  return one[b.length];
}
// Every word gets a number once, so that a text read before is weighed as a row of numbers. The first form of each word is marked.
const NUM = new Map(), numOf = t => { let n = NUM.get(t); if (n === undefined) NUM.set(t, n = NUM.size); return n; };
function numbers(text) { const out = []; for (const w of words(text)) { const far = CJK.test(w); let first = 1; for (const t of terms(w)) { out.push(numOf(t) << 1 | first); if (!far) first = 0; } } return Uint32Array.from(out); }
const NAMES = new Map(); // names come back in every question
function spell(label) { let s = NAMES.get(label); if (!s) { if (NAMES.size > 20000) NAMES.clear(); let all = 0; const seen = new Set(); for (const w of words(label)) { const T = terms(w); if (!T.length) continue; all++; for (const t of T) seen.add(t); } NAMES.set(label, s = { all, T: [...seen] }); } return s; }
const tailOf = label => { label ||= ''; const i = Math.max(label.lastIndexOf('.'), label.lastIndexOf('::')); return i < 0 ? label : label.slice(i + (label.startsWith('::', i) ? 2 : 1)); };
// Said to an AI in any conversation, so no sign that the message is about this space.
const TALK = new Set('again hello hi now ok say word words please thanks english french german spanish chinese malay answer ask better bit bye check chat correct detail details easier first hope idea joke last less little long longer lot message nicer poem point questions question quick quickly quiz reason recommend reply rewrite second short shorten shorter simple simpler simply sorry start stop story sure talk tell third today tomorrow translate try wrong yesterday'.split(' '));
const before = (a, b) => a < b ? -1 : a > b ? 1 : 0;
// All words in order. New ones are put between those sorted before.
function inOrder(S) {
  const old = S.sorted || [], fresh = S.names.slice(old.of || 0), more = fresh.length > 20000 && S.order ? S.order(fresh) : fresh.sort(before), out = new Array(old.length + more.length); let i = 0, j = 0; for (let k = 0; k < out.length; k++) out[k] = j >= more.length || (i < old.length && old[i] < more[j]) ? old[i++] : more[j++];
  out.of = S.names.length; return out;
}
function question(S, ix, text, strict) {
  const T = ix.df.length, df = t => { const i = S.dict.get(t); return i !== undefined && i < T ? ix.df[i] : 0; }, idf = n => Math.log(1 + (Math.max(ix.B, 40) - n + .5) / (n + .5)); // in a space of three files every word looks common, so it counts as forty
  if (S.sorted?.of !== S.names.length) S.sorted = inOrder(S); const sorted = S.sorted, from = t => { let a = 0, b = sorted.length; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < t) a = m + 1; else b = m; } return a; };
  const G = [], had = new Map(), W = words(text).slice(0, 3000); let last = null;
  const group = (t, w, o = {}) => {
    const old = had.get(t); if (old) { old.w = Math.max(old.w, w); return old; }
    const n = df(t), kept = !o.only && ix.alts.get(t), alts = kept || new Map(); if (!kept && n) alts.set(t, 1);
    if (!o.only && !kept) {
      if (t.length > 3 || (CJK.test(t) && t.length === 1)) { const more = []; for (let i = from(t); i < sorted.length && sorted[i].startsWith(t) && more.length < 200; i++) if (sorted[i] !== t && !sorted[i].includes('.') && df(sorted[i])) more.push(sorted[i]); for (const x of more.sort((a, b) => df(b) - df(a)).slice(0, 8)) alts.set(x, CJK.test(t) ? .9 : .35 + .35 * t.length / x.length); }
      if (t.length > 5 && !CJK.test(t)) for (let k = t.length - 1; k >= Math.max(4, Math.ceil(t.length * .6)); k--) if (df(t.slice(0, k)) && !alts.has(t.slice(0, k))) { alts.set(t.slice(0, k), .45); break; }
      for (const x of ALIKE.get(t) || []) if (df(x) && !alts.has(x)) alts.set(x, .4);
      // Nothing like it: perhaps a slip of the finger.
      if (!n && t.length > 3 && !/[^a-z]/.test(t) && ![...alts.values()].some(x => x > .55)) { const max = t.length > 7 ? 2 : 1, L = []; for (const x of sorted) if (Math.abs(x.length - t.length) <= max && (x[0] === t[0] || x[1] === t[0]) && df(x) && !/[^a-z]/.test(x)) { const k = slips(t, x, max); if (k <= max) L.push([x, k]); } for (const [x, k] of L.sort((a, b) => a[1] - b[1] || df(b[0]) - df(a[0])).slice(0, 3)) alts.set(x, k === 1 ? .75 : .55); }
      ix.alts.set(t, alts);
    }
    const top = n ? idf(n) : alts.size ? Math.min(...[...alts].filter(x => x[1] > .5).map(x => idf(df(x[0]))), 9) : idf(0);
    const g = { t, w, idf: top, alts: new Map([...alts].map(([x, k]) => [x, k * Math.min(1, (idf(df(x)) + .5) / (top + .5))])), i: G.length, free: !!o.free, say: o.say || t, prev: null, none: !alts.size };
    had.set(t, g); G.push(g); return g;
  };
  const only = W.every(w => { const l = fold(w); return STOP.has(l) || ASK.has(l) || (CJK.test(w) && terms(w).every(t => ASK.has(t))); }), names = [];
  for (let k = 0; k < W.length && G.length < 400; k++) {
    const T0 = terms(W[k]), low = fold(W[k]); if (!T0.length) continue;
    if (CJK.test(W[k])) {
      const isWholeAsk = ASK.has(W[k]);
      if (strict && isWholeAsk) continue;
      let p = null;
      for (const t of T0) {
        const isAskT = isWholeAsk || ASK.has(t);
        if (strict && isAskT) continue;
        const weakT = isAskT && !only;
        const g = group(t, weakT ? .2 : .7, { free: weakT });
        if (p) g.prev ??= p; p = g;
      }
      last = p; continue;
    }
    if (strict && (ASK.has(low) || TALK.has(low) || /^\d+$/.test(low))) continue;
    const weak = ASK.has(low) && !only;
    const g = group(T0[0], weak ? .2 : 1, { free: weak, say: W[k] }); if (last && last !== g) g.prev ??= last; last = g;
    if (T0.length > 1) { names.push(T0[0]); if (g.none) g.free = true; for (const t of T0.slice(1)) group(t, g.none ? .8 : .3, { free: !g.none }); }
    // "catch up" is also catchUp.
    if (k) { const join = stem(fold(W[k - 1]) + low); if (low.length > 1 && fold(W[k - 1]).length > 1 && df(join) && !had.has(join)) group(join, .9, { only: true, free: true }); }
  }
  for (const f of text.match(/[\w-]+\.[a-z]{1,6}\b/gi) || []) if (df(f.toLowerCase())) group(f.toLowerCase(), 1.6, { only: true, free: true });
  const use = G.filter(g => !g.none).sort((a, b) => b.w * b.idf - a.w * a.idf).slice(0, strict ? 18 : 28), of = new Map(); use.forEach((g, i) => { g.i = i; g.wi = g.w * g.idf; let best = 0; for (const [t, k] of g.alts) { if (k > best) best = k; const L = of.get(t) || of.set(t, []).get(t); L.push([i, k]); } g.best = best || 1; }); for (const g of use) if (g.prev && !use.includes(g.prev)) g.prev = null;
  const mark = new Map([...of].map(([t, L]) => [numOf(t), L])), has = new Uint8Array(NUM.size); for (const n of mark.keys()) has[n] = 1;
  const sum = G.filter(g => !g.free).sort((a, b) => b.w * b.idf - a.w * a.idf).slice(0, strict ? 18 : 28).reduce((n, g) => n + g.w * g.idf, 0) || use.reduce((n, g) => n + g.w * g.idf, 0) || 1;
  return { text, G: use, of, mark, has, said: new Map(), like: new Map(), sum, names, legal: /\b(licen[cs]e|copyright|changelog|release notes?|authors?|changed in)\b/i.test(text), test: /\b(tests?|specs?|fixtures?)\b/i.test(text), quotes: [...text.matchAll(/["“]([^"”]{3,80})["”]/g)].map(m => m[1].toLowerCase()) };
}

/* ---------- the best places ---------- */
// Weights, found on questions with known answers. The result changes little when one of them moves by half.
const K = 1.2, X = { lead: .8, body: .3, label: 1.5, up: .3, file: 1.2, head: 1.1, focus: 1.2, pair: .35, cov: .65, s1: .5, name: 2, why: .9, span: 40, test: .6, hub: .02, b: .75, cap: 4 };
let RS = new Float32Array(0), RP = new Float32Array(0), RO = new Uint8Array(0), RY = new Float32Array(0);
function rough(S, ix, q, { only, work, skip, strict } = {}) {
  if (RS.length < ix.B) { RS = new Float32Array(ix.B); RP = new Float32Array(ix.B); RO = new Uint8Array(ix.B); RY = new Float32Array(ix.B); }
  const sum = RS, part = RP, own = strict && RO, says = strict && RY, touched = [];
  for (const g of q.G) {
    const hit = []; for (const [t, k] of g.alts) { const id = S.dict.get(t); for (let i = ix.at[id]; i < ix.at[id + 1]; i++) { const b = ix.post[i] >>> 3, tf = TF[ix.post[i] & 7], v = k * tf * (K + 1) / (tf + K * (.45 + .55 * ix.len[b] / ix.avg)); if (!part[b]) hit.push(b); if (v > part[b]) part[b] = v; } }
    for (const b of hit) { if (!sum[b]) touched.push(b); sum[b] += part[b] * g.wi; part[b] = 0; if (strict && !g.free) { own[b]++; says[b] += g.wi; } }
  }
  // What makes a place likelier whatever is asked is worked out once for each index.
  const N = ix.docs.length, still = ix.still ||= Float32Array.from(ix.docs, d => (1 + .08 * Math.exp(-(Date.now() - (d.t === 'f' ? d.m : d.at)) / 12e8)) * (d.t === 'n' ? 1.35 : d.t === 'k' ? 1.1 : d.t === 'c' ? .9 : 1) * (1 + X.hub * Math.min(6, Math.log2(1 + ix.into[d.n]))));
  const kind = ix.kind ||= Uint8Array.from(ix.docs, d => d.t !== 'f' ? 0 : +TEST.test(d.p) + 2 * LEGAL.test(d.p));
  const mine = work && S.docs.get('c:' + work), used = new Map(); if (mine?.n !== undefined) for (const [n, e] of ix.near[mine.n]) used.set(n, e.kind === 'changed' ? 1.25 : 1.12);
  for (const n of [...used.keys()]) if (used.get(n) === 1.25) for (const m of ix.near[n].keys()) if (!used.has(m)) used.set(m, 1.05);
  for (const p of S.shelf || []) { const d = S.docs.get('f:' + p); if (d?.n !== undefined) used.set(d.n, (used.get(d.n) || 1) * 1.12); }
  const lift = ix.lift1 ||= new Float32Array(N), best = ix.best1 ||= new Float32Array(N), seen = [], score = n => { const d = ix.docs[n]; if ((only && !only(d)) || (skip && d.t === 'c' && d.p === skip)) return 0; let v = still[n] * (used.get(n) || 1); if (kind[n] & 1 && !q.test) v *= X.test; if (kind[n] & 2 && !q.legal) v *= .5; return v; };
  let m = 0;
  for (const b of touched) {
    const sb = sum[b]; sum[b] = 0;
    if (strict) { const ob = own[b], yb = says[b]; own[b] = 0; says[b] = 0; if (!(ob > 1 ? yb >= .3 * q.sum : ob && yb >= .6 * q.sum)) continue; }
    const n = ix.doc[b]; if (!best[n]) { lift[n] = score(n); best[n] = 1e-9; seen.push(n); } const v = sb * lift[n]; if (v > 0) { touched[m++] = b; part[b] = v; if (v > best[n]) best[n] = v; }
  }
  // What is linked to a good place is a little more likely too.
  const more = new Map(); for (const n of largest(seen, n => best[n], 25)) { const near = ix.near[n], v = best[n]; if (near.size > 80 || v <= 1e-9) continue; for (const o of near.keys()) if (best[o] > 1e-9) more.set(o, Math.max(more.get(o) || 0, .1 * v / Math.sqrt(1 + near.size / 4))); }
  touched.length = m; const value = b => part[b] + (more.get(ix.doc[b]) || 0), L = largest(touched, value, 48).map(b => [b, value(b)]);
  for (const [b] of L) { const d = ix.docs[ix.doc[b]]; d.lift = { q, v: lift[d.n] }; } for (const b of touched) part[b] = 0; for (const n of seen) best[n] = 0;
  return L;
}
// The k largest, largest first, without putting all of them in order.
function largest(list, value, k) {
  const L = [], V = []; for (const x of list) { const v = value(x); if (L.length === k && v <= V[k - 1]) continue; let i = L.length === k ? k - 1 : L.length; while (i > 0 && V[i - 1] < v) { V[i] = V[i - 1]; L[i] = L[i - 1]; i--; } V[i] = v; L[i] = x; } return L;
}

// Reads one part word by word. Words that stand close together say more than the same words spread over a page.
const NONE = [], NOTHING = { v: 0, hit: NONE };
const W_TF = new Float32Array(32), W_LAST = new Int32Array(32), W_PAIR = new Uint8Array(32), W_NOW = new Float32Array(32), W_TIMES = new Uint16Array(32), N_HIT = new Float32Array(32), R_MASK = new Uint8Array(32), W_SEEN = [];
function weigh(q, p, text, len = 160) {
  const n = q.G.length, tf = W_TF, last = W_LAST, pair = W_PAIR, from = p.src || p, N = from.nums ||= numbers(text), has = q.has;
  tf.fill(0, 0, n); last.fill(-99, 0, n); pair.fill(0, 0, n); let pos = 0, sLen = 0, any = false;
  for (let a = 0; a < N.length; a++) {
    if (N[a] & 1) pos++; if (!has[N[a] >>> 1]) continue; any = true; let z = a;
    do { const L = q.mark.get(N[z] >>> 1); if (L) for (let j = 0; j < L.length; j++) { const i = L[j][0], k = L[j][1]; tf[i] += k; last[i] = pos; W_SEEN[sLen++] = pos; W_SEEN[sLen++] = i; W_SEEN[sLen++] = k; } z++; } while (z < N.length && !(N[z] & 1));
    for (let x = a; x < z; x++) { const L = q.mark.get(N[x] >>> 1); if (L) for (let j = 0; j < L.length; j++) { const i = L[j][0], pr = q.G[i].prev; if (pr && last[pr.i] > 0 && pos - last[pr.i] < 4) pair[i] = 1; } } a = z - 1;
  }
  for (let i = 0; i < n; i++) { const g = q.G[i]; if (g.t.includes('.') && text.toLowerCase().includes(g.t)) { tf[i] += 1; any = true; } }
  if (!any) return NOTHING;
  let v = 0; const hit = [];
  for (let i = 0; i < n; i++) { const x = tf[i]; if (!x) continue; const g = q.G[i]; hit.push(i); v += X.body * g.wi * Math.min(1, x / g.best + .25) * x * (K + 1) / (x + K * (1 - X.b + X.b * Math.min(X.cap, pos / len))); if (pair[i]) v += X.pair * g.w * (g.idf + g.prev.idf); }
  let focus = 0;
  if (sLen === 3) focus = q.G[W_SEEN[1]].wi * W_SEEN[2];
  else if (sLen > 3) {
    const now = W_NOW, times = W_TIMES; now.fill(0, 0, n); times.fill(0, 0, n); let sum = 0;
    for (let a = 0, b = 0; b < sLen; b += 3) {
      const i = W_SEEN[b + 1]; if (!times[i]++) { now[i] = q.G[i].wi * W_SEEN[b + 2]; sum += now[i]; }
      while (W_SEEN[b] - W_SEEN[a] > X.span) { const j = W_SEEN[a + 1]; if (!--times[j]) { sum -= now[j]; now[j] = 0; } a += 3; }
      if (sum > focus) focus = sum;
    }
  }
  if (W_SEEN.length > 4096) W_SEEN.length = 0;
  return { v: v + X.focus * focus, hit };
}
// How much of a name (a heading, a function, a path) the question says.
function named(q, label) { if (!label) return NOTHING; let x = q.said.get(label); if (!x) q.said.set(label, x = name1(q, label)); return x; } // many parts share a file and a heading
// What one word of a name has to do with the question: [which of its words, how much].
function like(q, t) {
  let L = q.of.get(t);
  if (!L) {
    L = NONE;
    if (t.length > 3) for (let j = 0; j < q.G.length; j++) { const g = q.G[j]; if (g.t.startsWith(t)) { if (L === NONE) L = []; L.push([g.i, .6]); } else if (t.length > 5 && g.t.length > 2 && g.t.length < t.length && (t.startsWith(g.t) || t.endsWith(g.t))) { if (L === NONE) L = []; L.push([g.i, Math.min(.8, .3 + g.t.length / t.length)]); } }
  }
  q.like.set(t, L); return L;
}
function nameScore(q, label) {
  const s = spell(label), T = s.T, n = q.G.length; if (!T.length) return NOTHING;
  let count = 0;
  for (let j = 0; j < T.length; j++) {
    const t = T[j], L = q.like.get(t) || like(q, t); if (!L.length) continue;
    for (let m = 0; m < L.length; m++) { const i = L[m][0], k = L[m][1]; if (!N_HIT[i]) count++; if (k > N_HIT[i]) N_HIT[i] = k; }
  }
  if (!count) return NOTHING;
  let v = 0; const hit = [];
  for (let i = 0; i < n; i++) { const k = N_HIT[i]; if (!k) continue; N_HIT[i] = 0; hit.push(i); v += q.G[i].wi * k; }
  return { v: v * (.5 + .5 * Math.min(1, count / (s.all || 1))), hit };
}
function name1(q, label) { const full = nameScore(q, label), tail = tailOf(label); if (tail === label) return full; const short = nameScore(q, tail); return short.v * .98 > full.v ? { ...short, v: short.v * .98 } : full; }
// The first words of the comment on a function say what it is for.
const lead = text => { for (const l of text.split('\n', 12)) { const m = /^\s*(?:\/\/+|\/\*+|\*|#|--|[rub]?"""|''')\s*(.*)/i.exec(l), t = m ? m[1] : /^\s*[A-Z][^(){}=;]*\.$/.test(l) ? l.trim() : ''; if (/\w+\W+\w+/.test(t)) return t.slice(0, 160); } return ''; };
// parts: [{ d, a, b, label, up, kind, first, text, s1 }]
function rank(S, q, parts, keep = 12) {
  const whole = new Map(q.G.filter(g => q.names.includes(g.t)).map(g => [g.t, g])), n = q.G.length, L = [];
  for (const p of parts) {
    const body = weigh(q, p, p.text || p.known || ''), label = named(q, p.also?.length ? `${p.label} ${p.also.join(' ')}` : p.label), up = named(q, p.up), file = named(q, p.d.t === 'f' ? p.d.path1 ??= p.d.p.replace(/\.\w+$/, '') : p.d.title || ''), head = named(q, p.head), said = named(q, p.kind === 'symbol' && p.first !== false ? (p.src || p).lead ??= lead(p.text) : ''), src = p.src || p;
    src.why ??= rationale(p.text || '').map(r => r.text).join(' '); const why = named(q, src.why);
    if (!body.hit.length && !label.hit.length && !up.hit.length && !file.hit.length && !why.hit.length) continue;
    R_MASK.fill(0, 0, n);
    for (let j = 0; j < body.hit.length; j++) R_MASK[body.hit[j]] |= 1;
    for (let j = 0; j < label.hit.length; j++) R_MASK[label.hit[j]] |= 3;
    for (let j = 0; j < up.hit.length; j++) R_MASK[up.hit[j]] |= 3;
    for (let j = 0; j < file.hit.length; j++) R_MASK[file.hit[j]] |= 3;
    for (let j = 0; j < why.hit.length; j++) R_MASK[why.hit[j]] |= 1;
    let cov = 0, mask = 0;
    for (let i = 0; i < n; i++) if (R_MASK[i]) { mask |= 1 << i; if (!q.G[i].free) cov += q.G[i].wi; }
    cov = Math.min(1, cov / q.sum);
    let v = body.v + X.label * label.v * (p.first === false ? .6 : 1) + X.up * up.v + X.file * file.v + X.head * head.v + X.lead * said.v + X.why * why.v; const tail = tailOf(p.label), tailTerms = terms(tail); if (p.kind === 'symbol' && p.first !== false && tailTerms.some(t => whole.has(t))) v += X.name * q.sum;
    if (!body.hit.length && !label.hit.length && p.text) v *= .25; // only its file has the name
    for (const x of q.quotes) if (p.text.toLowerCase().includes(x)) v += q.sum;
    let nmask = 0; for (let i = 0; i < n; i++) if (R_MASK[i] & 2) nmask |= 1 << i;
    p._m = mask; p._nm = nmask; p.cov = cov; p.v = v * (1 - X.cov + X.cov * cov) * (p.d.lift?.q === q ? p.d.lift.v : 1) + X.s1 * (p.s1 || 0);
    L.push(p);
  }
  L.sort((a, b) => b.v - a.v); const out = [], times = new Map();
  // Not the same place twice: copies of one document in several forms, windows of one long function, and many parts of one file make room for others.
  const code = p => p.d.t !== 'f' ? 2 : +!!LANG[path.extname(p.d.p).slice(1).toLowerCase()], kinds = [0, 0, 0], alike = (a, b) => { const A = a.set ||= new Set(words(a.text).map(w => w.toLowerCase())), B = b.set ||= new Set(words(b.text).map(w => w.toLowerCase())); let c = 0; for (const w of A) if (B.has(w)) c++; return c > .5 * Math.min(A.size, B.size); };
  while (out.length < keep && L.length) {
    let at = 0, top = -1; for (let i = 0; i < Math.min(L.length, 48); i++) { const v = L[i].v * .8 ** (times.get(L[i].d) || 0) * .95 ** kinds[code(L[i])]; if (v > top) { top = v; at = i; } }
    const [p] = L.splice(at, 1); p.v = top; times.set(p.d, (times.get(p.d) || 0) + 1); kinds[code(p)]++;
    p.hit = []; p.names = new Set(); for (let i = 0; i < n; i++) { if (p._m & (1 << i)) p.hit.push(q.G[i]); if (p._nm & (1 << i)) p.names.add(q.G[i]); }
    out.push(p);
    for (const x of L) if (x.d === p.d) { if (p.all && x.all?.[0] === p.all[0]) x.v *= .5; } else if (x.text && p.text && x.d.t === 'f' && p.d.t === 'f' && (x.d.bare1 ??= bare(x.d.p)) === (p.d.bare1 ??= bare(p.d.p)) && alike(x, p)) x.v *= .3;
  }
  return out;
}
// The few lines of a part that answer: [first, last] of its own lines.
function lines(q, p, most) {
  const L = p.text.split('\n'), from1 = p.src || p, cap = Math.min(700, most * 170), hits = (from1.rows ||= L.map(numbers)).map(N => { const s = new Set(); for (const x of N) if (q.has[x >>> 1]) for (const [i] of q.mark.get(x >>> 1)) s.add(i); return s; }); let best = -1, from = 0, to = 0;
  for (let a = 0; a < L.length; a++) { if (!L[a].trim()) continue; const seen = new Set(); let v = 0, n = 0, chars = 0; for (let b = a; b < L.length && n < most && (n === 0 || chars < cap); b++) { if (!L[b].trim()) continue; n++; chars += Math.min(L[b].length, 220); let add = 0; for (const i of hits[b]) if (!seen.has(i)) { seen.add(i); add += q.G[i].wi; } v += add * (WHY_RE.test(L[b]) && add ? 1.35 : 1); const s = v / (1 + .06 * n); if (s > best) { best = s; from = a; to = b; } } }
  if (from === to && most < 2 && p.label && L[from]?.length < p.label.length + 9) { while (to < L.length - 1 && !L[++to].trim()); from = to; } // a heading is in the title already
  // Room left goes to the lines that follow, then to those before.
  const full = i => L[i]?.trim(); let n = 0, chars = 0; for (let i = from; i <= to; i++) if (full(i)) { n++; chars += Math.min(L[i].length, 220); }
  while (n < most && chars < cap && to < L.length - 1) if (full(++to)) { n++; chars += Math.min(L[to].length, 220); } while (n < most && chars < cap && from > 0) if (full(--from)) { n++; chars += Math.min(L[from].length, 220); }
  return { L, from, to };
}
module.exports = { pack, build, question, rough, rank, lines, base, TF, TEST };
