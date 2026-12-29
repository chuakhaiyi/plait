// How a space's memory reads things: which files count, their text, their parts (sections, functions) and their words.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');

/* ---------- what is never read ---------- */
const NEVER = /^(node_modules|bower_components|\.?venv|__pycache__|site-packages|dist|coverage|Pods|DerivedData|graphify-out|\$RECYCLE\.BIN|System Volume Information)$/i;
// These are usually output, but some people keep sources there. A .gitignore that does not name them says so.
const OUTPUT = /^(build|out|target|obj|bin|vendor)$/i;
const MADE = /(\.min\.(js|css|mjs)|\.map|\.lock|-lock\.(json|yaml)|\.lockb|\.snap|\.log)$/i;
const HIDDEN = /^(.*\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk|ovpn|gpg|asc|der|crt|cer|env|tfvars)|id_(rsa|dsa|ecdsa|ed25519)\b.*|(?:.*[^a-z0-9])?(credentials?|secrets?|passwords?|passwd|api[-_ ]?keys?|tokens?|recovery[-_ ]codes?|seed[-_ ]phrase|contraseña|mot de passe|passwort|kennwort|kata (?:laluan|sandi)|senha|wachtwoord|parola|şifre|hasło|mật khẩu|пароль|पासवर्ड|密码|密碼|口令|パスワード|暗証番号|비밀번호|암호|รหัสผ่าน|كلمة (?:المرور|السر))(\.(json|txt|ya?ml|toml|ini|csv|xml|cfg|conf|properties|md|docx?|xlsx?|pdf|rtf|html?))?|(service[-_]?account|client[-_]secret).*\.json|_?netrc|htpasswd)$/i;
const BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|icns|tiff?|psd|ai|sketch|fig|heic|avif|mp[34]|m4[av]|wav|ogg|flac|aac|avi|mov|mkv|webm|zip|7z|rar|gz|tgz|bz2|xz|zst|tar|jar|war|apk|ipa|aab|exe|dll|so|dylib|lib|a|o|obj|class|pyc|pyd|node|wasm|bin|dat|db|sqlite3?|mdb|parquet|npy|npz|pkl|pt|onnx|gguf|safetensors|h5|ttf|otf|woff2?|eot|iso|img|dmg|msi|cab|blockmap|pak|asar|blend|fbx|glb|stl)$/i;
const NAMED = /\.(doc|xlsx?|ppt|odt|ods|odp|epub|rtf|pages|numbers|mobi)$/i; // known by name only
const DOC = /\.(md|mdx|markdown|txt|text|rst|tex|org|adoc|html?|docx|pptx|pdf|csv|tsv|bib|srt|vtt)$/i;
const MOST = 1.5e6, MOST_DOC = 3e7;

// .gitignore lines as tests on a path inside `base` (both with /).
function rules(text, base) {
  return text.split(/\r?\n/).flatMap(l => {
    l = l.replace(/(?<!\\)\s+$/, ''); if (!l || l[0] === '#') return [];
    const not = l[0] === '!'; if (not) l = l.slice(1); const dir = l.endsWith('/'); if (dir) l = l.slice(0, -1);
    const fixed = l.includes('/'); l = l.replace(/^\//, '');
    const re = l.replace(/\\(.)|(\*\*\/)|(\/\*\*$)|(\*\*)|(\*)|(\?)|(\[[^\]]+\])|([.+^${}()|\\\]])/g, (m, esc, any, end, two, one, q, set, c) => esc ? esc.replace(/\W/, '\\$&') : any ? '(?:.*/)?' : end ? '/.*' : two ? '.*' : one ? '[^/]*' : q ? '[^/]' : set ? set.replace(/^\[!/, '[^') : '\\' + c);
    try { return [{ re: new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${fixed ? '' : '(?:.*/)?'}${re}$`, process.platform === 'win32' ? 'i' : ''), not, dir }]; } catch { return []; }
  });
}
const ignored = (list, rel, isDir) => { let no = false; for (const r of list) if ((isDir || !r.dir) && r.re.test(rel)) no = !r.not; return no; };
const skipDir = (name, rel, list) => name[0] === '.' || NEVER.test(name) || (OUTPUT.test(name) && !list.length) || ignored(list, rel, true);
const skipFile = (name, rel, list) => name[0] === '.' || MADE.test(name) || HIDDEN.test(name) || (BINARY.test(name) && !/\.docx$/i.test(name)) || ignored(list, rel, false);

// Every file that counts, nearest first. Links are never followed. `lost` are folders that could not be read now.
async function walk(root, max, pause) {
  const files = [], lost = [], todo = [['', []]]; let more = false;
  for (let at = 0; at < todo.length && !more; at++) {
    let [dir, list] = todo[at], L; try { L = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { lost.push(dir); continue; }
    if (L.some(f => f.name === '.gitignore' && f.isFile())) try { list = [...list, ...rules(fs.readFileSync(path.join(root, dir, '.gitignore'), 'utf8'), dir && dir + '/')]; } catch { /* no rules then */ }
    for (const f of L) {
      const rel = dir ? `${dir}/${f.name}` : f.name; if (f.isSymbolicLink()) continue;
      if (f.isDirectory()) { if (!skipDir(f.name, rel, list)) todo.push([rel, list]); continue; }
      if (!f.isFile() || skipFile(f.name, rel, list)) continue;
      if (files.length >= max) { more = true; break; } files.push(rel);
    }
    await pause();
  }
  return { files, lost, more };
}
// The same decision for one path, for files that were just changed.
function counts(root, rel) {
  const parts = rel.split('/'); let dir = '', list = [];
  for (let i = 0; i < parts.length; i++) {
    try { list = [...list, ...rules(fs.readFileSync(path.join(root, dir, '.gitignore'), 'utf8'), dir && dir + '/')]; } catch { /* none here */ }
    dir = dir ? `${dir}/${parts[i]}` : parts[i]; let s; try { s = fs.lstatSync(path.join(root, dir)); } catch { return false; }
    if (s.isSymbolicLink() || (i < parts.length - 1 ? skipDir(parts[i], dir, list) : !s.isFile() || skipFile(parts[i], dir, list))) return false;
  }
  return true;
}

/* ---------- secrets and hidden orders ---------- */
const KEYS = /-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)|\b(?:sk|pk|rk)[-_](?:[a-z]+[-_])*[A-Za-z0-9_-]{16,}|\b(?:gh[opusr]_|github_pat_|glpat-|npm_|hf_|xox[abeoprs]-|ya29\.|dop_v1_|AIza)[\w.-]{16,}|\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\beyJ[\w-]{10,}\.[\w-]{10,}(?:\.[\w-]*)?/g;
const PAIR = /((?:api[_-]?key|secret(?:[_-]?(?:access[_-]?)?key)?|passw(?:or)?d|passphrase|pwd|token|private[_-]?key|credential|contraseña|mot de passe|passwort|kennwort|kata (?:laluan|sandi)|senha|wachtwoord|parola|şifre|hasło|mật khẩu|пароль|पासवर्ड|密码|密碼|口令|パスワード|暗証番号|비밀번호|암호|รหัสผ่าน|كلمة (?:المرور|السر))s?["']?(?:\s*(?:[:：]|=>?|:=)\s*|\s+(?:is|ialah|adalah|es|est|ist|é|è)\s+|は|是|为))(?:(["'`])([^\s"'`<>{}$]{6,})\2|([^\s"'`,;(){}<>[\]]{8,}))/gi;
const mask = t => t.replace(KEYS, m => '[hidden]' + m.replace(/[^\n]/g, '')).replace(PAIR, (m, k, q, a, b) => a ? `${k}${q}[hidden]${q}` : /\d/.test(b) && /[a-z]/i.test(b) ? `${k}[hidden]` : m).replace(/(\w:\/\/[^\s/:@]+:)[^\s/@]{3,}@/g, '$1[hidden]@');

/* ---------- words ---------- */
const STOP = new Set('a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its just may me might more most my no not of on or our out over own should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who why will with would you your about also any each let only same us via var const return function true false null undefined self def import nicht sind eine einen einem einer oder aber auch noch sehr wenn weil dass warum welche welcher welches diese dieser dieses pour avec sans dans mais tout tous cette nous vous elles leur leurs aussi tres comment pourquoi quand para como pero esta este esto estos estas todos todas tambien donde cuando porque quien cual cuales sobre entre puede tiene hacer muito tambem onde quem qual quais isso esse essa tudo tutti perche dove quale quali molto anche questo questa questi queste tutto tutti waar wanneer waarom maar niet alle deze yang untuk dengan pada adalah ialah atau tidak bukan boleh dapat akan telah sudah sedang juga tetapi kerana karena jika kalau apabila bagaimana mengapa kenapa siapa berapa dimana kami kita anda kamu mereka semua setiap lebih sangat sahaja oleh kepada daripada tentang dalam antara seperti'.split(' '));
// Words of a question that say nothing about what is looked for.
const ASK = new Set('please find show tell give explain describe get know want need look make made use used using work works happen happens thing things way file files part parts place code document documents note notes line lines section exactly mean means say says said anything something everything someone kind much many go going help sure thank thanks hello hi hey ok okay yes yeah now new good great nice like put see write continue fix que como cuando donde quien cual cuales porque tambien nao voce mas fur uber warum weshalb welcher welche welches wann wer wo wie was pourquoi comment quand ou qui quoi para dimana bagaimana mengapa kenapa siapa berapa apa bila что как почему где какой какая какое какие когда кто сколько зачем пожалуйста объясни скажи расскажи です ます した して いる ある こと もの ため これ それ あれ どの どこ いつ なぜ どう 무엇 어떻게 어떻 떻게 어디 언제 그리고 그리 하지만 하지 입니다 입니 합니다 합니 있는 하는 什么 怎么 怎样 如何 为什么 为什 哪里 哪个 哪些 多少 请问 告诉 解释 帮我 一下 这个 那个 可以'.split(' '));
const CJK = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/, RUN = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]+|[^\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]+/g;
const WORD = /[0-9A-Za-z_\u00aa\u00b5\u00ba-\u02af\u0300-\u1fff\u2c00-\u2dff\u3040-\u9fff\ua000-\ud7ff\uf900-\ufdff\uff10-\uffdc]+/g;
const ENDS = /\.(?:md|txt|js|ts|jsx|tsx|mjs|cjs|py|java|kt|cs|go|rs|rb|php|c|h|cpp|hpp|html?|css|json|ya?ml|toml|sql|sh|ps1|docx|pptx|xlsx|pdf|csv|tex|bib|ipynb|vue|svelte|r|swift|dart)\b/gi; // names of files

const VOWEL = /[aeiouy]/;
function stem(w) {
  if (w.length < 4 || /[^a-z]/.test(w)) return w;
  if (w.length > 5) w = w.replace(/([a-z]{3})([iy])z(?=(e[sdr]?|ers|ing|able|ations?)$)/, '$1$2s').replace(/our(?=(s|ed|ing|al|ful)?$)/, 'or'); // British and American spelling are one
  if (w.endsWith('ies') && w.length > 4) w = w.slice(0, -3) + 'y'; else if (w.endsWith('sses')) w = w.slice(0, -2); else if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.endsWith('ied') && w.length > 4) w = w.slice(0, -3) + 'y';
  else { const m = /(ing|ed)$/.exec(w); if (m && w.length - m[0].length > 2 && VOWEL.test(w.slice(0, -m[0].length))) { w = w.slice(0, -m[0].length); if (/([bdfgmnprt])\1$/.test(w)) w = w.slice(0, -1); } }
  if (w.length > 8 && w.endsWith('isation')) w = w.slice(0, -5); else if (w.length > 7 && w.endsWith('able')) w = w.slice(0, -4); else if (w.length > 6 && w.endsWith('ation')) w = w.slice(0, -3); else if (w.length > 5 && /[st]ion$/.test(w)) w = w.slice(0, -3); else if (w.length > 6 && w.endsWith('ment')) w = w.slice(0, -4); else if (w.length > 6 && w.endsWith('ness')) w = w.slice(0, -4);
  if (w.length > 5 && w.endsWith('ly')) w = w.slice(0, -2);
  return w.length > 3 && w.endsWith('e') ? w.slice(0, -1) : w;
}
const fold = w => /[^\x00-\x7f]/.test(w) ? w.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase() : w.toLowerCase();
const PIECE = /[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+|[^A-Za-z\d]+/g;
// A piece of a long text keeps all of that text in memory. This is a copy of its own.
const own = s => s.length < 13 ? s : JSON.parse(JSON.stringify(s));
let known = new Map(); // words repeat, so each is taken apart once
// The terms one word stands for: catchUp gives catchup, catch, up. Chinese, Japanese, Korean and Thai give pairs of characters.
function terms(word) {
  const had = known.get(word); if (had) return had; word = own(word); const out = [], add = t => { if (t && !out.includes(t)) out.push(t); };
  if (CJK.test(word)) for (const run of word.match(RUN)) { if (!CJK.test(run)) terms(run).forEach(add); else if (run.length === 1) add(run); else for (let i = 0; i < run.length - 1; i++) add(run.slice(i, i + 2)); }
  else if (word.length <= 48) {
    const w = word.replace(/^_+|_+$/g, '');
    if (/^\d+$/.test(w)) { if (w.length < 7) add(w); }
    else if (w.length > 1 && !(w.length > 18 && (w.match(/\d+/g) || []).length > 3)) {
      const parts = /[_\d]|[a-z][A-Z]|[A-Z]{2}[a-z]/.test(w) && !/[^\x00-\x7f]/.test(w) ? w.split('_').flatMap(x => x.match(PIECE) || []) : [w], whole = fold(w).replace(/_/g, '');
      if (!STOP.has(whole)) add(stem(whole));
      if (parts.length > 1) for (const p of parts) { const l = fold(p); if (l.length > 1 && !STOP.has(l) && !(/^\d+$/.test(l) && l.length > 6)) add(stem(l)); }
    }
  }
  if (known.size > 150000) known = new Map(); known.set(word, out); return out;
}
const words = text => text.match(WORD) || [];
// term -> how often
function bag(text) {
  const raw = new Map(), got = new Map(); for (const w of words(text)) raw.set(w, (raw.get(w) || 0) + 1);
  for (const [w, n] of raw) for (const t of terms(w)) got.set(t, (got.get(t) || 0) + n);
  for (const m of text.matchAll(ENDS)) { let a = m.index; while (a > 0 && /[\w\u00c0-\uffdc-]/.test(text[a - 1])) a--; if (a === m.index) continue; const t = text.slice(a, m.index + m[0].length).toLowerCase(); got.set(t, (got.get(t) || 0) + 1); }
  return got;
}

/* ---------- text of a file ---------- */
const plain = s => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => { try { return d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n.toLowerCase()] ?? m; } catch { return ' '; } });
const gaps = s => s.replace(/[^\n]/g, '');
// Tags go, line numbers stay the same as in the file.
const html = t => plain(t.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, gaps).replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (m, n, s) => `${'#'.repeat(n)} ${s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}${gaps(m)}`).replace(/<[^>]*>/g, m => ' ' + gaps(m)));
// Reads chosen parts of a zip in memory. Sizes in the file are not trusted.
function unzip(b, want) {
  const out = new Map(), i = b.lastIndexOf(Buffer.from('PK\5\6')); if (i < 0) throw new Error('not a zip'); let left = 6e7;
  for (let p = b.readUInt32LE(i + 16); p + 46 <= b.length && b.readUInt32LE(p) === 0x02014b50;) {
    const len = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 46, p + 46 + len), method = b.readUInt16LE(p + 10), packed = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42); p += 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
    if (!want.test(name)) continue; const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + packed);
    const x = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, left) }) : raw; left -= x.length; if (left < 0) break; out.set(name, x.toString('utf8'));
  }
  return out;
}
const runs = (x, t, br) => plain([...x.matchAll(new RegExp(`<${t}(?: [^>]*)?>([^<]*)</${t}>|<(?:${br})\\b[^>]*/?>`, 'g'))].map(m => m[1] ?? ' ').join('')).replace(/\s+/g, ' ').trim();
// One paragraph a line. Heading styles become # so that they are found like any other heading.
const docx = b => { const x = unzip(b, /^word\/document\.xml$/).get('word/document.xml') || ''; return (x.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(p => { const h = /<w:pStyle w:val="(?:Heading|heading|berschrift|Titre|Ttulo)\s?(\d)"|<w:outlineLvl w:val="(\d)"|<w:pStyle w:val="(Title)"/.exec(p), t = runs(p, 'w:t', 'w:tab|w:br'); return t && h ? '#'.repeat(h[1] ? +h[1] || 1 : h[2] ? +h[2] + 1 : 1) + ' ' + t : t; }).join('\n'); };
const pptx = b => [...unzip(b, /^ppt\/slides\/slide\d+\.xml$/)].map(([n, x]) => [+n.match(/\d+/)[0], x]).sort((a, c) => a[0] - c[0]).map(([n, x]) => { const L = (x.match(/<a:p[ >][\s\S]*?<\/a:p>/g) || []).map(p => runs(p, 'a:t', 'a:br')).filter(Boolean); return `# Slide ${n}${L[0] ? ': ' + L[0] : ''}\n${L.slice(1).join('\n')}`; }).join('\n');

// { text, unit } or { text: null } when only its name is known. unit: how places in it are counted.
// pdf(file) gives the text of a PDF, one "# Page n" for each page.
async function read(file, st, pdf) {
  const ext = path.extname(file).toLowerCase(), doc = /^\.(docx|pptx|pdf)$/.test(ext);
  if (NAMED.test(file) || st.size > (doc ? MOST_DOC : MOST) || (st.size > 4096 && st.blocks === 0)) return { text: null }; // no blocks: it is only in the cloud, reading would download it
  if (ext === '.pdf') { const x = await pdf(file); const hash = `${st.size}:${st.mtimeMs}`; return x === null ? { text: null, hash } : { text: mask(x), unit: 'page', hash, keep: true }; }
  const b = fs.readFileSync(file), hash = crypto.createHash('sha1').update(b).digest('base64url').slice(0, 8);
  if (doc) { try { return { text: mask(ext === '.docx' ? docx(b) : pptx(b)), unit: ext === '.docx' ? 'paragraph' : 'slide', hash }; } catch { return { text: null, hash }; } }
  const wide = b[0] === 0xff && b[1] === 0xfe; if (!wide && b.subarray(0, 8000).includes(0)) return { text: null, hash, binary: true };
  let t = b.toString(wide ? 'utf16le' : 'utf8').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  if (ext === '.csv' || ext === '.tsv') { const L = t.split('\n'); t = L.slice(0, 40).join('\n'); return { text: mask(t), unit: 'line', hash, rows: L.length - 1 }; }
  if (/^\.html?$/.test(ext)) t = html(t); else if (t.length > 50000 && t.length / (t.split('\n').length) > 1500) return { text: null, hash }; // made by a machine
  return { text: mask(t), unit: 'line', hash };
}

/* ---------- parts ---------- */
const JS = [/^(\s*)(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|interface|enum|namespace)\s+([\w$]+)/, /^(\s*)(?:export\s+)?(?:const|let|var)\s+([\w$]+)[^=\n]*=\s*(?:async\s*)?(?:function\b|class\b|\([^\n]*?\)\s*(?::[^=\n]+)?=>|[\w$]+\s*=>)/, /^()(?:export\s+)?(?:const|let|var|type)\s+([\w$]+)[^=\n]*=/, /^(\s+)(?:(?:static|async|get|set|public|private|protected|readonly|override)\s+)*\*?([\w$#]+)\s*\([^\n]*\)\s*(?::[^{\n]+)?\{/, /^(\s*)(?:module\.)?exports\.([\w$]+)\s*=/];
const PY = [/^(\s*)(?:async\s+)?(?:def|class)\s+(\w+)/, /^()([A-Z][A-Z0-9_]{2,})\s*(?::[^=]+)?=/], BRACE = [/^(\s*)(?:[\w@()."]+\s+)*?(?:class|interface|enum|struct|record|trait|protocol|object|namespace|mod|union)\s+(\w+)/, /^(\s*)(?:[\w()]+\s+)*?(?:func|fun|fn|function|macro_rules!)\s+(?:\([^)]*\)\s*)?(?:<[^>]*>\s*)?(?:\w+\.)?(\w+)/, /^(\s*)(?:[\w<>[\],.?:*&]+\s+)+[*&]*(?:\w+::)*(~?\w+)\s*\([^;]*(?:\)\s*(?:const|noexcept|override|throws [\w., ]+)*\s*\{?\s*|,)$/, /^()type\s+(\w+)/];
const LANG = { js: JS, ts: JS, jsx: JS, tsx: JS, mjs: JS, cjs: JS, vue: JS, svelte: JS, py: PY, pyi: PY, rb: [/^(\s*)(?:def|class|module)\s+(?:self\.)?([\w:?!]+)/], lua: [/^(\s*)(?:local\s+)?function\s+([\w.:]+)/], sh: [/^(\s*)(?:function\s+)?([\w-]+)\s*\(\)/], bash: [/^(\s*)(?:function\s+)?([\w-]+)\s*\(\)/], ps1: [/^(\s*)function\s+([\w-]+)/i], sql: [/^(\s*)create\s+(?:or\s+replace\s+)?(?:temp\w*\s+)?(?:unique\s+)?(?:table|view|function|procedure|index|trigger|type)\s+(?:if\s+not\s+exists\s+)?["`[]?([\w.]+)/i], r: [/^(\s*)([\w.]+)\s*(?:<-|=)\s*function/], jl: [/^(\s*)(?:function|struct|module|macro)\s+([\w!.]+)/], ex: [/^(\s*)(?:defp?|defmodule|defmacro)\s+([\w.?!]+)/], exs: [/^(\s*)(?:defp?|defmodule)\s+([\w.?!]+)/] };
for (const e of 'java kt kts cs go rs c h cc cpp hpp cxx php swift scala dart m mm'.split(' ')) LANG[e] = BRACE;
const NOT = /^(if|for|while|switch|catch|return|else|new|function|do|try|await|throw|typeof|using|lock|when|sizeof|constructor|describe|it|test|delete|case|default|in|of|super)$/;
const ROUTE = /(?:^|[\s@])(?:app|router|api|server|routes?|blueprint|bp|r|e|mux|http)\.(get|post|put|patch|delete|route|HandleFunc|MapGet|MapPost)\(\s*['"`](\/[^'"`]*)|@(Get|Post|Put|Patch|Delete|Request)Mapping\(\s*(?:value\s*=\s*)?"([^"]*)"/i;
const COMMENT = /^\s*(\/\/|\/\*|\*|#(?!!)|--|"""|@\w|\[\w|<!--)/;
const LONG = 3600, LINES = 60, SMALL = 1800;
const WHY_RE = /^\s*(?:\/\/+|\/\*+|\*|#|--|<!--)\s*(WHY|NOTE|RATIONALE|CAVEAT|IMPORTANT)\s*:\s*(.+)/i;
function rationale(text) { return text.split('\n').flatMap((line, i) => { const m = WHY_RE.exec(line); return m ? [{ line: i + 1, tag: m[1].toUpperCase(), text: m[2].replace(/\s*(?:\*\/|-->)\s*$/, '').trim() }] : []; }); }

// Parts of a text, in order and without gaps: { a, b, label, kind: 'section' | 'symbol' | '', level }. Lines count from 1.
function split(text, file) {
  const L = text.split('\n'), ext = path.extname(file).slice(1).toLowerCase(), code = LANG[ext], marks = [];
  if (code) {
    const inner = []; let doc = false;
    for (let i = 0; i < L.length; i++) {
      const l = L[i]; if (l.length < 4) continue; if (code === PY && (l.match(/"""|'''/g) || []).length % 2) { doc = !doc; continue; } if (doc || (COMMENT.test(l) && l.trim()[0] !== '@' && l.trim()[0] !== '[')) continue;
      const head = l.slice(0, 400), r = ROUTE.exec(head); if (r) { marks.push({ i, label: `${(r[1] || r[3]).toUpperCase()} ${r[2] || r[4]}`.trim(), kind: 'symbol', level: 9, line: i, deep: /^\s*/.exec(l)[0].length }); continue; }
      for (const re of code) { const m = re.exec(head); if (m && !NOT.test(m[2])) { const deep = m[1].replace(/\t/g, '    ').length; if (deep > 12) break; while (inner.length && inner.at(-1).deep >= deep) inner.pop(); const up = inner.at(-1); marks.push({ i, line: i, name: m[2], label: up ? `${up.name}.${m[2]}` : m[2], kind: 'symbol', level: inner.length + 1, deep }); inner.push({ deep, name: m[2] }); break; } }
    }
    // A route written above its handler is one part with it, and so is the comment above a function.
    for (let k = marks.length - 1; k > 0; k--) if (marks[k - 1].level === 9 && /^\s*[@[]/.test(L[marks[k - 1].i]) && marks.slice(k - 1, k + 1).every((m, x) => !x || L.slice(marks[k - 1].i + 1, m.i).every(l => COMMENT.test(l)))) { marks[k].label = `${marks[k - 1].label} ${marks[k].label}`; marks[k].i = marks[k - 1].i; marks.splice(k - 1, 1); }
    for (let k = 0; k < marks.length; k++) { const least = k ? marks[k - 1].i : -1; while (marks[k].i - 1 > least && COMMENT.test(L[marks[k].i - 1])) marks[k].i--; }
  } else if (DOC.test(file) || !ext) {
    let fence = false; const tex = ext === 'tex', org = ext === 'org', soft = /^(txt|text|pdf|)$/.test(ext);
    for (let i = 0; i < L.length; i++) {
      const l = L[i]; if (/^\s*(```|~~~)/.test(l)) { fence = !fence; continue; } if (fence || !l.trim() || l.length > 300) continue; let m;
      if ((m = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/.exec(l))) marks.push({ i, label: m[2], level: m[1].length });
      else if (tex && (m = /\\(chapter|(?:sub)*section)\*?\{([^}]*)\}/.exec(l))) marks.push({ i, label: m[2], level: m[1] === 'chapter' ? 1 : m[1].split('sub').length + 1 });
      else if (org && (m = /^(\*+)\s+(.+)/.exec(l))) marks.push({ i, label: m[2], level: m[1].length });
      else if (l.length < 90 && /^\s*([=\-~^])\1{2,}\s*$/.test(L[i + 1] || '') && !/^[\s|:-]*$/.test(l) && !l.includes('|')) marks.push({ i, label: l.trim(), level: /=/.test(L[i + 1]) ? 1 : 2 });
      else if (soft && l.length < 80 && !(L[i - 1] || '').trim() && /^\s*(?:(?:chapter|section|part|lecture|week|unit|topic|appendix|bab|bahagian|bagian|kuliah|minggu|capítulo|capitolo|sección|seção|chapitre|partie|kapitel|abschnitt|teil|hoofdstuk|bölüm|rozdział|chương|глава|часть|अध्याय|บทที่)\s+[\divx]+\b.*|第\s?[\d一二三四五六七八九十百]+\s?[章节節部课課回].*|제\s?\d+\s?[장절].*|\d+(?:\.\d+)+\.?\s+\p{L}.*|[\p{Lu}\d][\p{Lu}\d\s,:&'()-]{5,}|[\p{Lu}][^.!?]{2,60}:)$/u.test(l)) marks.push({ i, label: l.trim().replace(/:$/, ''), level: 2 });
    }
    for (const m of marks) { m.kind = 'section'; m.label = m.label.replace(/[*_`]|!?\[([^\]]*)\]\([^)]*\)/g, '$1').trim(); }
  }
  // A function ends where the indentation says so, but a comment, a lone { or the last line of a long heading ends nothing. What follows belongs to the one around it again, and a short one is not taken apart.
  if (code) {
    const end = m => { let note = 0; for (let i = m.line + 1; i < L.length; i++) { const l = L[i]; if (!l.trim() || /^\s*(\{\s*$|[)\]].*[{:]\s*$)/.test(l)) continue; const deep = /^\s*/.exec(l)[0].replace(/\t/g, '    ').length; if (deep > m.deep) { note = 0; continue; } if (/^\s*(#|\/\/)/.test(l)) { note ||= i; continue; } return /^\s*([}\])]|end\b)/.test(l) ? i + 1 : note || i; } return L.length; }, size = (a, b) => { let n = 0; for (let i = a; i < b && n <= SMALL; i++) n += L[i].length + 1; return n; };
    const open = [], done = [], back = i => { while (open.length && open.at(-1).end <= i) { const x = open.pop(), o = open.at(-1); if (x.end < (o ? o.end : L.length)) done.push(o ? { ...o, i: x.end, rest: true } : { i: x.end, label: '', kind: '', level: 0 }); } };
    for (const m of marks) {
      back(m.i); const o = open.at(-1); if (o?.small) { o.also.push(m.label.slice(m.label.lastIndexOf('.') + 1)); continue; }
      m.end = Math.max(m.i + 1, end(m)); m.also = []; m.small = m.end - m.i <= 45 && size(m.i, m.end) <= SMALL; open.push(m); done.push(m);
    }
    back(L.length); marks.splice(0, marks.length, ...done.filter((m, k) => m.i < L.length && done[k + 1]?.i !== m.i));
  }
  const out = [], up = [];
  const put = (a, b, m) => { // lines a..b-1, cut where they get long, at an empty line if there is one
    while (b > a + 1 && !L[b - 1].trim()) b--;
    for (let from = a, n = 0, i = a, gap = -1; i <= b; i++) {
      if (i < b) { if (!L[i].trim()) gap = i; n += L[i].length + 1; }
      if (i === b || ((n > LONG || i - from >= LINES) && i > from)) { const cut = i === b ? b : gap > from + (i - from) / 2 ? gap : i; if (L.slice(from, cut).some(l => l.trim())) out.push({ a: from + 1, b: cut, label: m?.label || '', kind: m?.kind || '', level: m?.level || 0, up: m?.up || '', also: m?.also, all: m && !m.rest ? [a + 1, b] : null, first: from === a && !m?.rest }); from = cut; n = 0; gap = -1; if (i !== b) i = cut - 1; else break; }
    }
  };
  if (!marks.length || marks[0].i > 0) put(0, marks[0]?.i ?? L.length);
  marks.forEach((m, k) => { if (m.kind === 'section') { while (up.length && up.at(-1).level >= m.level) up.pop(); m.up = up.map(x => x.label).join(' > '); up.push(m); } put(m.i, marks[k + 1]?.i ?? L.length, m); });
  return { parts: out, L };
}

// What a file points at: import paths, links between notes.
function points(text, file) {
  const ext = path.extname(file).toLowerCase(), got = new Set(), take = re => { for (const m of text.matchAll(re)) { const x = m.slice(1).find(Boolean); if (x && x.length < 200 && !/^(\w+:|#|\/\/)/.test(x)) got.add(x.replace(/[?#].*$/, '')); if (got.size >= 80) return; } };
  if (/^\.([mc]?[jt]sx?|vue|svelte)$/.test(ext)) take(/(?:\bfrom\s*|\brequire\(\s*|\bimport\(?\s*|new URL\(\s*|join\(__dirname,\s*)['"`](\.?[\w@./-]+)['"`]/g);
  else if (ext === '.py') take(/^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm);
  else if (/^\.(c|h|cc|cpp|hpp|cxx|m|mm)$/.test(ext)) take(/^\s*#\s*include\s*"([^"]+)"/gm);
  else if (/^\.(java|kt|scala|cs|php|swift|dart|rs|go|rb)$/.test(ext)) take(/^\s*(?:import|using|use|require_relative|require)\s+(?:static\s+)?['"]?([\w./\\:]+)/gm);
  else if (/^\.(css|scss|less)$/.test(ext)) take(/@import\s+(?:url\()?['"]([^'"]+)/g);
  else if (ext === '.tex') take(/\\(?:input|include|bibliography|includegraphics)(?:\[[^\]]*\])?\{([^}]+)\}/g);
  else if (DOC.test(file)) take(/\]\(<?([^)>\s]+)>?(?:\s+"[^"]*")?\)|\[\[([^\]|#]+)/g);
  return [...got];
}

module.exports = { own, walk, counts, mask, terms, words, bag, stem, fold, read, split, points, rationale, WHY_RE, STOP, ASK, CJK, DOC, LANG };
