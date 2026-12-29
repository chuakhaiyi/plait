/* Colours for code. One pass from left to right that never looks back, so strange input cannot slow it down. The html it gives is always escaped. */
const { codeHtml, langOf, langName } = (() => {
  const set = s => new Set(s.split(' ')), safe = s => /[&<>"]/.test(s) ? s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`) : s;
  const C = 'break case continue default do else for goto if return switch while', TYPES = 'int long short char float double bool boolean byte void string unsigned signed size_t object decimal';
  const OOP = `${C} abstract catch class const enum extends final finally implements import in instanceof interface new null package private protected public static super this throw throws true false try volatile`;
  const slash = { line: ['//'], block: ['/*', '*/'], q: `"'`, esc: '\\', cap: true };
  // n name, x file endings and other names, kw words of the language, ty its types. The rest says how comments, text and names are written.
  const LANGS = {
    js: { n: 'JavaScript', x: 'mjs cjs jsx javascript node', ...slash, tick: true, re: true, at: true, kw: set(`${C} async await catch class const debugger delete export extends false finally from function get import in instanceof let new null of set static super this throw true try typeof undefined var void yield`) },
    ts: { n: 'TypeScript', x: 'tsx mts cts typescript', ...slash, tick: true, re: true, at: true, kw: set(`${C} abstract as async await catch class const declare delete enum export extends false finally from function get implements import in infer instanceof interface is keyof let namespace new null of private protected public readonly satisfies set static super this throw true try type typeof undefined var void yield`), ty: set('string number boolean any unknown never object symbol bigint') },
    py: { n: 'Python', x: 'python python3 pyw pyi ipynb', line: ['#'], q: `"'`, tri: true, esc: '\\', at: true, cap: true, kw: set('and as assert async await break case class continue def del elif else except False finally for from global if import in is lambda match None nonlocal not or pass raise return self True try while with yield'), ty: set('int str float bool list dict tuple set bytes') },
    c: { n: 'C', x: 'h', ...slash, pre: true, kw: set(`${C} const enum extern inline register restrict sizeof static struct typedef union volatile NULL`), ty: set(TYPES) },
    cpp: { n: 'C++', x: 'cc cxx hpp hh hxx c++ ino arduino', ...slash, pre: true, kw: set(`${C} auto catch class const constexpr const_cast delete dynamic_cast enum explicit extern false final friend inline mutable namespace new noexcept nullptr operator override private protected public sizeof static static_cast struct template this throw true try typedef typename union using virtual volatile`), ty: set(`${TYPES} vector map set pair`) },
    java: { n: 'Java', ...slash, tri: true, at: true, kw: set(`${OOP} assert record sealed synchronized transient var yield`), ty: set(TYPES) },
    cs: { n: 'C#', x: 'csharp c# csx', ...slash, pre: true, verb: true, kw: set(`${C} abstract as async await base catch class const delegate enum event explicit extern false finally fixed foreach get implicit in init interface internal is lock namespace new null operator out override params private protected public readonly record ref sealed set sizeof static struct this throw true try typeof using var virtual volatile when where yield`), ty: set(TYPES) },
    go: { n: 'Go', x: 'golang', ...slash, tick: true, raw: true, kw: set('break case chan const continue default defer else fallthrough false for func go goto if import interface iota map nil package range return select struct switch true type var'), ty: set('int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 float32 float64 string bool byte rune error any') },
    rs: { n: 'Rust', x: 'rust', ...slash, life: true, kw: set('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while'), ty: set('i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str') },
    kt: { n: 'Kotlin', x: 'kts kotlin', ...slash, tri: true, at: true, kw: set(`${C} as by catch class companion data false finally fun import in init interface internal is lateinit null object open override package private protected public sealed super suspend this throw true try typealias val var when where`) },
    swift: { n: 'Swift', ...slash, tri: true, at: true, kw: set(`${C} as async await catch class defer enum extension false fileprivate final func guard import in init inout internal is lazy let mutating nil override private protocol public repeat self static struct super throw throws true try var weak where`) },
    php: { n: 'PHP', ...slash, line: ['//', '#'], dollar: true, kw: set(`${OOP} as echo elseif endforeach endif fn foreach function global isset match namespace print require require_once include include_once trait use var yield array`), ty: set(TYPES) },
    dart: { n: 'Dart', ...slash, tri: true, at: true, kw: set(`${OOP} as async await dynamic factory is late mixin on required var with yield`), ty: set(`${TYPES} num`) },
    rb: { n: 'Ruby', x: 'ruby rake gemfile', line: ['#'], q: `"'`, esc: '\\', cap: true, at: true, kw: set('alias and begin break case class def do else elsif end ensure extend false for if in include module next nil not or private raise redo require rescue return self super then true unless until when while yield attr_accessor attr_reader') },
    lua: { n: 'Lua', line: ['--'], q: `"'`, esc: '\\', kw: set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while') },
    r: { n: 'R', line: ['#'], q: `"'`, esc: '\\', kw: set('if else for while repeat function break next return TRUE FALSE NULL NA Inf NaN in library') },
    sql: { n: 'SQL', x: 'mysql pgsql postgres postgresql sqlite psql tsql', line: ['--'], block: ['/*', '*/'], q: `"'`, multi: true, ci: true, kw: set('add all alter and any as asc begin between by cascade case check column commit constraint create cross database default delete desc distinct drop else end exists explain foreign from full group having if in index inner insert into is join key left like limit not null offset on or order outer over partition primary references returning right rollback select set table then to transaction trigger truncate union unique update using values view when where with'), ty: set('int integer bigint smallint serial text varchar char boolean date time timestamp timestamptz numeric decimal real float json jsonb uuid blob') },
    sh: { n: 'Shell', x: 'bash zsh shell console shellscript fish dockerfile makefile make docker', line: ['#'], gap: true, q: `"'`, multi: true, esc: '\\', dollar: true, flag: true, cmd: true, kw: set('if then else elif fi for while until do done case esac in function select sudo exec export local return exit set unset source FROM RUN COPY ADD WORKDIR ENV EXPOSE CMD ENTRYPOINT ARG USER VOLUME') },
    ps1: { n: 'PowerShell', x: 'powershell pwsh psm1 psd1', line: ['#'], block: ['<#', '#>'], q: `"'`, multi: true, esc: '`', dollar: true, flag: true, dash: true, ci: true, kw: set('begin break catch class continue data do else elseif end exit filter finally for foreach from function if in param process return switch throw trap try until using while -eq -ne -gt -ge -lt -le -like -notlike -match -notmatch -contains -and -or -not -in -is -as -replace -split -join') },
    bat: { n: 'Batch', x: 'cmd batch', line: ['::', 'rem ', 'REM '], q: '"', ci: true, flag: true, kw: set('if else for in do goto call set echo exit not exist defined setlocal endlocal shift pause') },
    json: { n: 'JSON', x: 'jsonc json5 webmanifest', line: ['//'], block: ['/*', '*/'], q: `"'`, esc: '\\', pair: true, kw: set('true false null') },
    yaml: { n: 'YAML', x: 'yml', run: conf, mark: ':' }, toml: { n: 'TOML', run: conf, mark: '=' }, ini: { n: 'INI', x: 'cfg conf env properties editorconfig gitconfig', run: conf, mark: '=' },
    html: { n: 'HTML', x: 'htm xhtml', run: tags }, xml: { n: 'XML', x: 'svg xsl xsd plist csproj xaml', run: tags }, vue: { n: 'Vue', run: tags }, svelte: { n: 'Svelte', run: tags },
    css: { n: 'CSS', run: css }, scss: { n: 'SCSS', x: 'sass', run: css, line: true }, less: { n: 'Less', run: css, line: true },
    md: { n: 'Markdown', x: 'markdown mdx', run: marks }, diff: { n: 'Changes', x: 'patch', run: diff },
    txt: { n: 'Text', x: 'text plain plaintext log', run: t => safe(t) }, tex: { n: 'LaTeX', x: 'latex bib', line: ['%'], q: '', slashes: true }, csv: { n: 'CSV', x: 'tsv', run: t => safe(t) },
  };
  const VALUE = { line: ['#'], gap: true, q: `"'`, esc: '\\', kw: set('true false null yes no on off') }, NONE = new Set, FIND = new Map, BARE = { __proto__: null, dockerfile: 'sh', makefile: 'sh', '.bashrc': 'sh', '.zshrc': 'sh', '.profile': 'sh', gemfile: 'rb', rakefile: 'rb' };
  for (const k in LANGS) for (const x of [k, ...(LANGS[k].x || '').split(' ')]) if (x) FIND.set(x, k);
  const lang = s => FIND.get(String(s ?? '').trim().toLowerCase().split(/[\s,{:]/)[0].replace(/^\./, ''));

  // Writes the result: text up to i is plain until a piece gets a colour.
  function pen(t) { let p = 0; const w = { i: 0, o: '', put(c, to) { if (to > t.length) to = t.length; if (p < w.i) w.o += safe(t.slice(p, w.i)); w.o += `<i class="k-${c}">${safe(t.slice(w.i, to))}</i>`; w.i = p = to; }, raw(h, to) { if (p < w.i) w.o += safe(t.slice(p, w.i)); w.o += h; w.i = p = to; }, end() { w.i = t.length; return w.o + safe(t.slice(p)); } }; return w; }
  const eol = (t, i) => { const e = t.indexOf('\n', i); return e < 0 ? t.length : e; }, after = (t, s, i) => { const e = t.indexOf(s, i); return e < 0 ? t.length : e + s.length; };
  function quote(t, i, esc, multi) { const q = t[i]; for (let j = i + 1; j < t.length; j++) { const c = t[j]; if (c === esc) j++; else if (c === q) return j + 1; else if (c === '\n' && !multi) return j; } return t.length; }
  const at = (re, t, i) => { re.lastIndex = i; return re.test(t) ? re.lastIndex : 0; };
  const NUM = /0[xXbBoO][\da-fA-F_]+\w*|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[\w%]*/y, WORD = /[\p{L}_$][\p{L}\p{N}_$]*/uy, CMD = /[\w./~][\w./~:@+-]*/y, VERB = /[A-Za-z_]\w*(?:-[A-Za-z]\w*)*/y, OPS = /[=+\-*/<>!&|^%?:~]+/y, VAR = /\$(?:\{[^}\n]{0,80}\}|[A-Za-z_][\w:]*|[\d?!@#*$-])/y, FLAG = /--?[A-Za-z][\w-]*/y, DIR = /#[ \t]*[a-z]+/y, NOTE = /@[A-Za-z_][\w.]*/y, CHAR = /'(?:\\[^\n]{1,8}?|[^\\'\n]{1,2})'/y, TEX = /\\(?:[A-Za-z]+|[^\nA-Za-z])/y;
  const BEFORE = set('return typeof case in of delete void throw else do yield await');

  function scan(t, L) {
    const w = pen(t), n = t.length, kw = L.kw || NONE, ty = L.ty || NONE, name = L.dash ? VERB : L.cmd ? CMD : WORD; let last = '', word = '', noRe = 0, first = true, e;
    while (w.i < n) {
      const i = w.i, c = t[i];
      if (c === '\n') { first = true; w.i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { w.i++; continue; }
      if (L.block && t.startsWith(L.block[0], i)) { w.put('com', after(t, L.block[1], i + 2)); continue; }
      if (L.line && (!L.gap || !i || /\s/.test(t[i - 1])) && L.line.some(x => t.startsWith(x, i))) { w.put('com', eol(t, i)); continue; }
      if (L.pre && c === '#' && (e = at(DIR, t, i))) { w.put('key', e); continue; }
      if (L.verb && c === '@' && t[i + 1] === '"') { w.i++; const to = quote(t, i + 1, '', true); w.i = i; w.put('str', to); last = '"'; continue; }
      if (L.slashes && c === '\\' && (e = at(TEX, t, i))) { w.put('key', e); continue; }
      if (L.life && c === "'") { if ((e = at(CHAR, t, i))) w.put('str', e); else w.i++; last = c; continue; }
      if (L.tri && (c === '"' || c === "'") && t[i + 1] === c && t[i + 2] === c) { w.put('str', after(t, c + c + c, i + 3)); last = c; continue; }
      if (L.q?.includes(c) || (L.tick && c === '`')) { e = quote(t, i, L.raw && c === '`' ? '' : L.esc, L.multi || c === '`'); if (L.pair) { let j = e; while (j < e + 4 && t[j] === ' ') j++; w.put(t[j] === ':' ? 'attr' : 'str', e); } else w.put('str', e); last = c; first = false; continue; }
      if (L.dollar && c === '$' && (e = at(VAR, t, i))) { w.put('attr', e); last = 'a'; word = ''; first = false; continue; }
      if (L.at && c === '@' && (e = at(NOTE, t, i))) { w.put('attr', e); continue; }
      if (L.flag && c === '-' && /\s/.test(t[i - 1] || ' ') && (e = at(FLAG, t, i))) { w.put(kw.has(t.slice(i, e).toLowerCase()) ? 'key' : 'attr', e); continue; }
      if (c >= '0' && c <= '9' && (!L.cmd || !first)) { w.put('num', at(NUM, t, i)); last = '0'; word = ''; continue; }
      if ((e = at(name, t, i))) {
        word = t.slice(i, e); const k = L.ci ? word.toLowerCase() : word, call = t[e] === '(';
        if (L.cmd) { if (t[e] === '=' && first) w.put('attr', e); else if (last === '=' && first) w.i = e; else if (kw.has(k)) w.put('key', e); else { if (first) w.put('fn', e); else w.i = e; first = false; } }
        else if (last !== '.' && kw.has(k) && (!L.ci || !call || k !== 'left')) w.put('key', e);
        else if (last !== '.' && ty.has(k)) w.put('type', e);
        else if (L.dash && word.includes('-')) w.put('fn', e);
        else if (call) w.put('fn', e);
        else if (L.cap && c >= 'A' && c <= 'Z' && /[a-z]/.test(word)) w.put('type', e);
        else w.i = e;
        last = 'a'; continue;
      }
      if (L.re && c === '/' && i >= noRe && (!last || '(,=:[!&|?{};+-*%~^<>'.includes(last) || (last === 'a' && BEFORE.has(word)))) {
        let j = i + 1, box = false; for (; j < n && t[j] !== '\n'; j++) { if (t[j] === '\\') j++; else if (t[j] === '[') box = true; else if (t[j] === ']') box = false; else if (t[j] === '/' && !box) break; }
        if (t[j] === '/') { j++; while (/[a-z]/.test(t[j] || '')) j++; w.put('str', j); last = '"'; continue; }
        noRe = j; // not a pattern, and nothing later on this line can be one
      }
      if ((e = at(OPS, t, i))) { if (L.cmd && /[|&]/.test(c)) first = true; w.put('op', e); last = t[e - 1]; continue; }
      if (L.cmd && (c === ';' || c === '(' || c === '`')) first = true;
      last = c; w.i++;
    }
    return w.end();
  }

  const TAG = /<\/?([\p{L}_][\p{L}\p{N}_:.-]*)/uy, ATTR = /[^\s=>"'/<]+/y;
  function tags(t) {
    const w = pen(t), n = t.length; let e;
    while ((e = t.indexOf('<', w.i)) >= 0) {
      w.i = e; if (t.startsWith('<!--', e)) { w.put('com', after(t, '-->', e + 4)); continue; }
      if (t[e + 1] === '!' || t[e + 1] === '?') { w.put('com', after(t, '>', e)); continue; }
      const to = at(TAG, t, e); if (!to) { w.i++; continue; }
      const name = t.slice(e + 1, to).toLowerCase(); w.put('tag', to); let end = false;
      while (w.i < n && !end) {
        const c = t[w.i];
        if (c === '>' || (c === '/' && t[w.i + 1] === '>')) { w.put('tag', w.i + (c === '/' ? 2 : 1)); end = c; } else if (c === '<') break;
        else if (c === '"' || c === "'") w.put('str', quote(t, w.i, '', true)); else { const a = at(ATTR, t, w.i); if (a) w.put('attr', a); else w.i++; }
      }
      if (end === '>' && (name === 'script' || name === 'style')) { const close = name === 'script' ? /<\/script/gi : /<\/style/gi; close.lastIndex = w.i; const m = close.exec(t), z = m ? m.index : n, part = t.slice(w.i, z); w.raw(name === 'script' ? scan(part, LANGS.js) : css(part), z); }
    }
    return w.end();
  }
  function css(t, L) {
    const w = pen(t), n = t.length, NAME = /-{0,2}[\p{L}_][\p{L}\p{N}_-]*/uy, SEL = /[.#&]?-{0,2}[\p{L}_][\p{L}\p{N}_-]*/uy, HEX = /#[\da-fA-F]{3,8}(?![\w-])/y, AT = /@[\w-]+/y, VAL = /\.?\d[\d.]*[a-z%]*/y; let deep = 0, value = false, e;
    while (w.i < n) {
      const i = w.i, c = t[i];
      if (c === '/' && t[i + 1] === '*') w.put('com', after(t, '*/', i + 2)); else if (L?.line && c === '/' && t[i + 1] === '/') w.put('com', eol(t, i));
      else if (c === '"' || c === "'") w.put('str', quote(t, i, '\\')); else if (c === '{') { deep++; value = false; w.i++; } else if (c === '}') { deep = Math.max(0, deep - 1); value = false; w.i++; } else if (c === ';') { value = false; w.i++; }
      else if (c === ':' && deep) { value = true; w.i++; } else if (c === '@' && (e = at(AT, t, i))) { w.put('key', e); value = true; }
      else if (value && c === '#' && (e = at(HEX, t, i))) w.put('num', e); else if ((e = at(VAL, t, i))) w.put('num', e);
      else if (value && (e = at(NAME, t, i))) { if (t[e] === '(') w.put('fn', e); else w.i = e; } else if ((e = at(SEL, t, i))) w.put(deep && t[e] === ':' && c !== '&' && c !== '.' && c !== '#' ? 'attr' : 'tag', e); else w.i++;
    }
    return w.end();
  }
  // Line by line: a name, a mark, then a value.
  function conf(t, L) {
    let o = ''; for (let a = 0; a < t.length;) {
      const b = eol(t, a), s = t.slice(a, b), k = s.search(/[^\s]/), w = pen(s); w.i = Math.max(0, k);
      if (s[k] === '#' || (s[k] === ';' && L.mark === '=')) w.put('com', s.length); else if (s[k] === '[' && L.mark === '=') w.put('type', s.length);
      else { while (L.mark === ':' && s[w.i] === '-' && s[w.i + 1] === ' ') { w.put('op', w.i + 1); while (s[w.i] === ' ') w.i++; }
        let m = s.indexOf(L.mark, w.i); while (m >= 0 && L.mark === ':' && m + 1 < s.length && s[m + 1] !== ' ') m = s.indexOf(':', m + 1); // a colon in an address is not the end of a name
        if (m >= 0) { w.put('attr', m); w.i++; } w.raw(scan(s.slice(w.i), VALUE), s.length); }
      o += w.end() + (b < t.length ? '\n' : ''); a = b + 1;
    } return o;
  }
  function marks(t) {
    let o = '', fence = false; for (let a = 0; a < t.length;) {
      const b = eol(t, a), s = t.slice(a, b), k = s.search(/[^\s]/), w = pen(s); w.i = Math.max(0, k);
      if (s.startsWith('```', k) || s.startsWith('~~~', k)) { fence = !fence; w.put('com', s.length); } else if (fence) w.i = s.length; else if (s[k] === '#') w.put('key', s.length); else if (s[k] === '>') w.put('com', s.length);
      else { const m = /^\s*(?:[-*+]|\d{1,9}[.)])(?=\s)/.exec(s); if (m) w.put('op', m[0].length); for (let i; (i = s.indexOf('`', w.i)) >= 0;) { const e = s.indexOf('`', i + 1); if (e < 0) break; w.i = i; w.put('str', e + 1); } }
      o += w.end() + (b < t.length ? '\n' : ''); a = b + 1;
    } return o;
  }
  function diff(t) { return t.split('\n').map(l => { const c = /^(?:@@|diff |index |\+\+\+ |--- )/.test(l) ? 'com' : l[0] === '+' ? 'str' : l[0] === '-' ? 'tag' : ''; return c ? `<i class="k-${c}">${safe(l)}</i>` : safe(l); }).join('\n'); }

  const LABEL = new Set(['Changes', 'Text', 'Batch', 'Shell']);
  return {
    codeHtml(text, l) { const txt = String(text ?? ''), L = LANGS[lang(l)]; return L ? L.run ? L.run(txt, L) : scan(txt, L) : safe(txt); },
    langOf(file) { const f = String(file ?? '').split(/[\\/]/).pop().toLowerCase(); return BARE[f] || (f.includes('.') && FIND.get(f.split('.').pop())) || ''; },
    langName(l) { const n = LANGS[lang(l)]?.n; return n ? (LABEL.has(n) && typeof t === 'function' ? t(n) : n) : String(l ?? '').trim().split(/[\s,{:]/)[0].slice(0, 24); },
  };
})();
if (typeof module !== 'undefined') module.exports = { codeHtml, langOf, langName };
