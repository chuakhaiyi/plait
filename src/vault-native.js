// The fast way to take in many files: native/ is a small Rust library that works on all cores. Where it cannot be loaded, everything is done in vault-read.js as before.
const path = require('node:path'), { idOf } = require('./vault-digest');
let lib = null; const name = `plait-${process.platform}-${process.arch}.node`;
if (!process.env.PLAIT_NO_NATIVE) try { lib = require(path.join(__dirname, '..', 'native', name).replace(/app\.asar(?!\.unpacked)/, 'app.asar.unpacked')); } catch { /* another kind of computer */ }

// Like walk(), and it knows size and time of each file: { files, lost, more, stats: [[path, size, time], ...] }
async function scan(root, max) { const r = await lib.scan(root, max), F = JSON.parse(r.files), stats = []; for (let i = 0; i < F.length; i += 3) stats.push([F[i], F[i + 1], F[i + 2]]); return { ...r, files: stats.map(x => x[0]), stats }; }
const STATE = ['read', 'gone', 'locked', 'other', 'binary', 'same'];
// Takes files apart: [{ path, state, s, m, doc }]. known: what each was before, as a hash.
async function digest(S, root, paths, known) {
  const r = await lib.digest(root, paths, known), names = r.names ? r.names.split('\n') : [], w = new Uint32Array(r.words.buffer.slice(r.words.byteOffset, r.words.byteOffset + r.words.length)), to = new Uint32Array(names.length).fill(0xffffffff); let at = 0;
  return JSON.parse(r.docs).map(([state, s, m, h, u, rows, links, labels, P, B, lens], k) => {
    const x = { path: paths[k], state: STATE[state], s, m }; if (state) { at += lens.reduce((a, b) => a + b, 0); return x; }
    x.doc = { t: 'f', p: paths[k], s, m, h, u, rows, to: links, parts: labels.map((l, i) => [l, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), bl: lens.map((_, i) => [B[i * 2], B[i * 2 + 1]]), fw: lens.map(n => { const f = new Uint32Array(n); for (let i = 0; i < n; i++) { const y = w[at++], j = y >>> 3; if (to[j] === 0xffffffff) to[j] = idOf(S, names[j], true); f[i] = to[j] * 8 + (y & 7); } return f; }) };
    return x;
  });
}
module.exports = { get ready() { return !!lib; }, scan, digest, name, pack: (words, lens) => lib.pack(words, lens), unpack: b => lib.unpack(b), order: L => { const at = lib.order(L.join('\n')), out = new Array(L.length); for (let i = 0; i < out.length; i++) out[i] = L[at[i]]; return out; } };
