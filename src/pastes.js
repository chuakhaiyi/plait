// Long text and pictures pasted into the message box are kept as files until they are sent. Sending copies them next to the work.
const fs = require('node:fs'), path = require('node:path');
const PICTURE = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp' }, MIME = Object.fromEntries(Object.entries(PICTURE).map(([m, e]) => [e, m]));

// Lines only this language has. Two different ones, or three of one kind, make it clear.
const CODE = [
  ['.py', /^\s*(?:async )?def \w+\(.*:\s*$/, /^\s*(?:from [\w.]+ import .+|import \w[\w.]*(?: as \w+)?)\s*$/, /^\s*(?:elif .+|class \w+.*|except.*|if __name__.*):\s*$|^\s*print\(/],
  ['.ts', /^\s*(?:export )?(?:interface \w+.*\{|type \w+ = .+)$/, /[\w)]\??: (?:string|number|boolean|void)\b/, /^\s*(?:export |import .+ from )/],
  ['.js', /^\s*(?:export )?(?:const|let|var) [\w{[].* ?= ?.+/, /^\s*(?:export |async )*function\b.*\{|=> ?[{(\w]/, /\brequire\(['"]|^\s*import .+ from ['"]|module\.exports|console\.log\(/],
  ['.cs', /^\s*using [\w.]+;\s*$/, /^\s*namespace [\w.]+/, /\bConsole\.\w+\(|\{ get; /],
  ['.java', /^\s*import java[\w.]*\*?;\s*$/, /\bpublic (?:static |final |abstract )*(?:class|void|int|String)\b/, /\bSystem\.out\./],
  ['.cpp', /^\s*#include\s*<(?:iostream|vector|string|map|algorithm)>/, /\bstd::|^\s*using namespace /, /^\s*template\s*</],
  ['.c', /^\s*#include\s*[<"][\w/]+\.h[>"]/, /^\s*(?:int|void|char|static|struct)\b.*[{;]\s*$/, /\bprintf\(|^\s*#define /],
  ['.go', /^package \w+\s*$/, /^func .*\{\s*$/, /\w+ := /],
  ['.rs', /^\s*(?:pub )?fn \w+.*\{?\s*$/, /^\s*let (?:mut )?\w+.*;\s*$/, /^\s*(?:use [\w:]+.*;|impl\b.*\{)\s*$/],
  ['.sql', /^\s*(?:select\b.+|from \w+.*|where .+)$/i, /^\s*(?:insert into|create table|alter table|update \w+ set|delete from)\b/i, /^\s*(?:inner |left )?join \w+.+on |^\s*(?:group|order) by /i],
  ['.css', /^\s*[.#@:*\w][^;{}()=]*\{\s*$/, /^\s*[\w-]+:\s*[^:;{}]+;\s*$/, /^\s*@(?:media|import|keyframes)\b/],
  ['.ps1', /^\s*\$\w+ = /, /\b(?:Get|Set|New|Write|Remove)-[A-Z]\w+/, /^\s*param\s*\(/i],
];
function extension(text) {
  const t = text.trim(), all = t.split('\n'), lines = all.filter(l => l.trim()).slice(0, 400), hits = re => lines.filter(l => re.test(l)).length;
  if (/^[[{]/.test(t)) try { JSON.parse(t); return '.json'; } catch { /* something else */ }
  if (/^(?:<!doctype html|<html\b)/i.test(t)) return '.html'; if (/^<\?php/.test(t)) return '.php'; if (/^<\?xml/.test(t)) return '.xml'; if (/^#!.*\b(?:ba|z)?sh\b/.test(t)) return '.sh'; if (/^#!.*python/.test(t)) return '.py';
  if (/^(?:diff --git |--- .+\r?\n\+\+\+ )/.test(t)) return '.diff';
  if (hits(/^\s*```/) >= 2) return '.md';
  const best = CODE.map(([e, ...R]) => { const n = R.map(hits), sum = n.reduce((a, b) => a + b, 0); return { e, sum, sure: n.filter(Boolean).length > 1 && sum >= Math.max(2, lines.length * .12) || lines.length < 4 && sum > 1 }; }).filter(x => x.sure).sort((a, b) => b.sum - a.sum)[0]; if (best) return best.e;
  for (const [c, e] of [['\t', '.tsv'], [',', '.csv']]) { const n = lines.map(l => l.replace(/"[^"]*"/g, '').split(c).length); if (lines.length > 2 && n[0] > 1 && n.every(x => x === n[0]) && t.length / lines.length / n[0] < 40) return e; }
  const signs = [/^#{1,6} \S/, /^\s*[-*] \[[ xX]\] /, /\[[^\]]+\]\([^)\s]+\)/, /^\|.+\|\s*$/, /\*\*[^*]+\*\*/, /^\s*> \S/].map(hits); return signs[0] > 1 || signs[3] > 2 || signs.filter(Boolean).length > 1 ? '.md' : '.txt';
}
// A short file name from the first words.
function title(text) {
  const line = text.slice(0, 4000).split('\n').map(l => l.replace(/<[^>]*>/g, ' ').replace(/[^\p{L}\p{M}\p{N} .,'()&+_-]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.,'()&+_-]+/, '').trim()).find(l => /[\p{L}\p{N}]{2}/u.test(l)) || '';
  let s = [...line].slice(0, 41).join(''); if (s.length < line.length) s = s.replace(/\s+\S*$/, ''); s = s.replace(/[\s.,'(&+_-]+$/, '');
  return s && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s) ? s : 'Pasted text';
}

function createPastes(dir) {
  dir = path.resolve(dir); const own = p => { p = path.resolve(String(p)); if (path.dirname(p) !== dir) return ''; try { return fs.lstatSync(p).isFile() ? p : ''; } catch { return ''; } }; // the page may read only what was pasted
  return {
    // x: the text, or { type, bytes } for a picture. Gives the path of the new file.
    save(x) {
      const text = typeof x === 'string', ext = text ? extension(x) : PICTURE[x?.type], name = text ? title(x) : 'Pasted picture'; if (!ext || !text && !x.bytes?.length) throw new Error('Plait cannot attach this kind of picture.');
      fs.mkdirSync(dir, { recursive: true });
      for (let n = 1; ; n++) { const to = path.join(dir, `${name}${n > 1 ? ` ${n}` : ''}${ext}`); try { fs.writeFileSync(to, text ? x : Buffer.from(x.bytes), { flag: 'wx' }); return to; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
    },
    // What the card shows, or null when the file is not one of ours.
    peek(p) {
      p = own(p); if (!p) return null; const type = MIME[path.extname(p)]; if (type) return fs.statSync(p).size < 12e6 ? { image: `data:${type};base64,${fs.readFileSync(p, 'base64')}` } : null;
      const t = fs.readFileSync(p, 'utf8'), L = t.replace(/\n$/, '').split('\n'); return { head: L.slice(0, 40).filter(l => l.trim()).slice(0, 8).map(l => l.slice(0, 80)).join('\n'), lines: L.length };
    },
    read(p) { p = own(p); if (!p) throw new Error('That text is not there any more.'); return fs.readFileSync(p, 'utf8'); },
    // Removes what was sent or given up. keep: files that a draft or a waiting message still needs.
    clean(keep = [], days = 7) {
      const stay = new Set(keep.map(p => path.resolve(String(p)).toLowerCase())), before = Date.now() - days * 864e5; let L = []; try { L = fs.readdirSync(dir); } catch { return 0; }
      return L.filter(f => { const p = path.join(dir, f); if (stay.has(p.toLowerCase())) return false; try { const s = fs.lstatSync(p); if (!s.isFile() || s.mtimeMs > before) return false; fs.unlinkSync(p); return true; } catch { return false; } }).length;
    },
  };
}
module.exports = { createPastes, extension, title };
