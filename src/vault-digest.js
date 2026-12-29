// What one file is about: its parts, what it points at, and the words of each block, packed.
// native/ does the same for many files at once. Change both together: test/native.test.js compares them.
const zlib = require('node:zlib'), { own, terms, words, bag, split, points, rationale } = require('./vault-read'), { pack, base } = require('./vault-rank');
const BLOCK = 6000;
const clip = (s, n) => (s = String(s ?? '').replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n - 1).replace(/[\ud800-\udbff]$/, '').trimEnd() + '…' : s;
// The number of a word in this space.
const idOf = (S, t, mine) => { let n = S.dict.get(t); if (n === undefined) { n = S.names.length; if (!mine) t = own(t); S.names.push(t); S.dict.set(t, n); } return n; };
const PATH = 2, NAME = 2, WHY = 2;
// The words of one block, packed. Names count more than running text.
function forward(S, text, extra) { const got = bag(text); for (const [t, n] of extra) for (const w of words(t)) for (const x of terms(w)) got.set(x, (got.get(x) || 0) + n); return Uint32Array.from([...got], ([t, n]) => pack(idOf(S, t), n)).sort(); }
function fileDoc(S, p, st, r) {
  const d = { t: 'f', p, s: st.size, m: Math.round(st.mtimeMs), h: r.hash || '', u: r.unit || '', rows: r.rows || 0, to: [], parts: [], bl: [], fw: [] };
  const name = [[p, PATH]], self = f => { const id = idOf(S, base(p).toLowerCase()), i = f.findIndex(x => x >>> 3 === id); if (i < 0) return Uint32Array.from([...f, pack(id, 4)]).sort(); f[i] = pack(id, 4); return f; };
  if (r.text === null) { d.bl = [[0, 0]]; d.fw = [self(forward(S, '', name))]; return d; }
  const { parts, L } = split(r.text, p); d.to = points(r.text, p); if (r.keep) d.x = zlib.brotliCompressSync(r.text, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
  for (const x of parts) if (x.label && x.first) d.parts.push([clip(x.label, 90), x.kind === 'section' ? 1 : 2, x.a, x.b]); else if (x.label && d.parts.at(-1)?.[0] === clip(x.label, 90)) d.parts.at(-1)[3] = x.b;
  for (let i = 0; i < parts.length;) { const from = i, labels = []; let n = 0; do { n += L.slice(parts[i].a - 1, parts[i].b).join('\n').length; if (parts[i].label) labels.push([parts[i].label, NAME]); i++; } while (i < parts.length && n < BLOCK); const a = parts[from].a, b = parts[i - 1].b, chunk = L.slice(a - 1, b).join('\n'), whys = rationale(chunk).map(x => [x.text, WHY]); d.bl.push([a, b]); d.fw.push(self(forward(S, chunk, [...name, ...labels, ...whys]))); }
  if (!d.bl.length) { d.bl = [[1, 1]]; d.fw = [self(forward(S, '', name))]; }
  return d;
}
module.exports = { idOf, forward, fileDoc };
