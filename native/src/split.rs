//! The parts of a text (headings, functions), and what a file points at. The same as split() and points() in vault-read.js.
use crate::{js, js::{blank, len, trim}, rx};
use regex::Regex;
use std::sync::OnceLock;

const LONG: usize = 3600; const LINES: usize = 60; const SMALL: usize = 1800;
const JS: &[&str] = &[r"^(\s*)(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|interface|enum|namespace)\s+([\w$]+)", r"^(\s*)(?:export\s+)?(?:const|let|var)\s+([\w$]+)[^=\n]*=\s*(?:async\s*)?(?:function\b|class\b|\([^\n]*?\)\s*(?::[^=\n]+)?=>|[\w$]+\s*=>)", r"^()(?:export\s+)?(?:const|let|var|type)\s+([\w$]+)[^=\n]*=", r"^(\s+)(?:(?:static|async|get|set|public|private|protected|readonly|override)\s+)*\*?([\w$#]+)\s*\([^\n]*\)\s*(?::[^{\n]+)?\{", r"^(\s*)(?:module\.)?exports\.([\w$]+)\s*="];
const PY: &[&str] = &[r"^(\s*)(?:async\s+)?(?:def|class)\s+(\w+)", r"^()([A-Z][A-Z0-9_]{2,})\s*(?::[^=]+)?="];
const BRACE: &[&str] = &[r#"^(\s*)(?:[\w@()."]+\s+)*?(?:class|interface|enum|struct|record|trait|protocol|object|namespace|mod|union)\s+(\w+)"#, r"^(\s*)(?:[\w()]+\s+)*?(?:func|fun|fn|function|macro_rules!)\s+(?:\([^)]*\)\s*)?(?:<[^>]*>\s*)?(?:\w+\.)?(\w+)", r"^(\s*)(?:[\w<>[\],.?:*&]+\s+)+[*&]*(?:\w+::)*(~?\w+)\s*\([^;]*(?:\)\s*(?:const|noexcept|override|throws [\w., ]+)*\s*\{?\s*|,)$", r"^()type\s+(\w+)"];
const OTHER: &[(&str, &[&str])] = &[("rb", &[r"^(\s*)(?:def|class|module)\s+(?:self\.)?([\w:?!]+)"]), ("lua", &[r"^(\s*)(?:local\s+)?function\s+([\w.:]+)"]), ("sh", &[r"^(\s*)(?:function\s+)?([\w-]+)\s*\(\)"]), ("ps1", &[r"(?i)^(\s*)function\s+([\w-]+)"]), ("sql", &[r#"(?i)^(\s*)create\s+(?:or\s+replace\s+)?(?:temp\w*\s+)?(?:unique\s+)?(?:table|view|function|procedure|index|trigger|type)\s+(?:if\s+not\s+exists\s+)?["`[]?([\w.]+)"#]), ("r", &[r"^(\s*)([\w.]+)\s*(?:<-|=)\s*function"]), ("jl", &[r"^(\s*)(?:function|struct|module|macro)\s+([\w!.]+)"]), ("ex", &[r"^(\s*)(?:defp?|defmodule|defmacro)\s+([\w.?!]+)"]), ("exs", &[r"^(\s*)(?:defp?|defmodule)\s+([\w.?!]+)"])];
struct Lang { res: Vec<Regex>, py: bool }
fn lang(ext: &str) -> Option<&'static Lang> {
    static L: OnceLock<Vec<(&str, Lang)>> = OnceLock::new();
    let all = L.get_or_init(|| { let mk = |p: &[&str], py| Lang { res: p.iter().map(|x| js::re(x)).collect(), py }; let mut v = vec![("js", mk(JS, false)), ("py", mk(PY, true)), ("java", mk(BRACE, false))]; for (e, p) in OTHER { v.push((e, mk(p, false))) } v });
    let e = match ext { "ts" | "jsx" | "tsx" | "mjs" | "cjs" | "vue" | "svelte" => "js", "pyi" => "py", "bash" => "sh", "kt" | "kts" | "cs" | "go" | "rs" | "c" | "h" | "cc" | "cpp" | "hpp" | "cxx" | "php" | "swift" | "scala" | "dart" | "m" | "mm" => "java", e => e };
    all.iter().find(|x| x.0 == e).map(|x| &x.1)
}
fn is_doc(p: &str) -> bool { matches!(p.rfind('.').map(|i| p[i + 1..].to_ascii_lowercase()).as_deref(), Some("md" | "mdx" | "markdown" | "txt" | "text" | "rst" | "tex" | "org" | "adoc" | "html" | "htm" | "docx" | "pptx" | "pdf" | "csv" | "tsv" | "bib" | "srt" | "vtt")) }
fn banned(n: &str) -> bool { matches!(n, "if" | "for" | "while" | "switch" | "catch" | "return" | "else" | "new" | "function" | "do" | "try" | "await" | "throw" | "typeof" | "using" | "lock" | "when" | "sizeof" | "constructor" | "describe" | "it" | "test" | "delete" | "case" | "default" | "in" | "of" | "super") }
fn wordy(c: Option<char>) -> bool { c.is_some_and(|c| c.is_ascii_alphanumeric() || c == '_') }
fn comment(l: &str) -> bool { let t = js::trim_start(l); ["//", "/*", "*", "--", "\"\"\"", "<!--"].iter().any(|x| t.starts_with(x)) || (t.starts_with('#') && !t.starts_with("#!")) || ((t.starts_with('@') || t.starts_with('[')) && wordy(t[1..].chars().next())) }
fn indent(l: &str) -> usize { l.chars().take_while(|&c| js::is_space(c)).map(|c| if c == '\t' { 4 } else { 1 }).sum() }

#[derive(Clone, Default)]
struct Mark { i: usize, line: usize, label: String, sect: bool, level: usize, deep: usize, end: usize, small: bool, rest: bool }
pub struct Part { pub a: usize, pub b: usize, pub label: String, pub sect: bool, pub first: bool }

fn code_marks(L: &[&str], code: &Lang) -> Vec<Mark> {
    let mut marks: Vec<Mark> = vec![]; let mut inner: Vec<(usize, String)> = vec![]; let mut doc = false;
    let route = rx!(r#"(?i)(?:^|[\s@])(?:app|router|api|server|routes?|blueprint|bp|r|e|mux|http)\.(get|post|put|patch|delete|route|HandleFunc|MapGet|MapPost)\(\s*['"`](/[^'"`]*)|@(Get|Post|Put|Patch|Delete|Request)Mapping\(\s*(?:value\s*=\s*)?"([^"]*)""#);
    for (i, &l) in L.iter().enumerate() {
        if l.len() < 4 || len(l) < 4 { continue }
        if code.py && (l.matches("\"\"\"").count() + l.matches("'''").count()) % 2 == 1 { doc = !doc; continue }
        let t0 = trim(l).chars().next(); if doc || (comment(l) && t0 != Some('@') && t0 != Some('[')) { continue }
        let head = js::head(l, 400);
        if head.contains('(') { if let Some(r) = route.captures(head) {
            let g = |n| r.get(n).map(|m: regex::Match| m.as_str()).filter(|s| !s.is_empty()); let label = format!("{} {}", g(1).or(g(3)).unwrap_or("").to_uppercase(), g(2).or(g(4)).unwrap_or(""));
            marks.push(Mark { i, line: i, label: trim(&label).into(), level: 9, deep: l.chars().take_while(|&c| js::is_space(c)).count(), ..Default::default() }); continue
        } }
        for re in &code.res {
            if !re.is_match(head) { continue } let Some(m) = re.captures(head) else { continue }; let name = &m[2]; if banned(name) { continue }
            let deep = indent(&m[1]); if deep > 12 { break }
            while inner.last().is_some_and(|x| x.0 >= deep) { inner.pop(); }
            let label = match inner.last() { Some(u) => format!("{}.{name}", u.1), None => name.into() };
            marks.push(Mark { i, line: i, label, level: inner.len() + 1, deep, ..Default::default() }); inner.push((deep, name.into())); break
        }
    }
    // A route written above its handler is one part with it, and so is the comment above a function.
    let mut k = marks.len().saturating_sub(1);
    while k > 0 {
        let p = &marks[k - 1]; let t = js::trim_start(L[p.i]);
        if p.level == 9 && (t.starts_with('@') || t.starts_with('[')) && L.get(p.i + 1..marks[k].i).is_none_or(|x| x.iter().all(|l| comment(l))) { marks[k].label = format!("{} {}", marks[k - 1].label, marks[k].label); marks[k].i = marks[k - 1].i; marks.remove(k - 1); }
        k -= 1;
    }
    for k in 0..marks.len() { let least = if k > 0 { marks[k - 1].i as isize } else { -1 }; while marks[k].i as isize - 1 > least && comment(L[marks[k].i - 1]) { marks[k].i -= 1 } }
    marks
}
fn doc_marks(L: &[&str], ext: &str) -> Vec<Mark> {
    let mut marks: Vec<Mark> = vec![]; let mut fence = false; let soft = matches!(ext, "txt" | "text" | "pdf" | "");
    let mut add = |i, label: &str, level| { let label = rx!(r"[*_`]|!?\[([^\]]*)\]\([^)]*\)").replace_all(label, "$1"); marks.push(Mark { i, label: trim(&label).into(), level, sect: true, ..Default::default() }) };
    for (i, &l) in L.iter().enumerate() {
        let t = js::trim_start(l); if t.starts_with("```") || t.starts_with("~~~") { fence = !fence; continue } if fence || t.is_empty() || (l.len() > 300 && len(l) > 300) { continue }
        if t.starts_with('#') { if let Some(m) = rx!(r"^\s{0,3}(#{1,6})\s+(.+?)\s*#*$").captures(l) { add(i, &m[2], m[1].len()); continue } }
        if ext == "tex" { if let Some(m) = rx!(r"\\(chapter|(?:sub)*section)\*?\{([^}]*)\}").captures(l) { add(i, &m[2], if &m[1] == "chapter" { 1 } else { m[1].matches("sub").count() + 2 }); continue } }
        if ext == "org" { if let Some(m) = rx!(r"^(\*+)\s+(.+)").captures(l) { add(i, &m[2], m[1].len()); continue } }
        let under = L.get(i + 1).map_or("", |x| trim(x)); let line = under.len() >= 3 && "=-~^".contains(&under[..under.chars().next().unwrap().len_utf8()]) && under.bytes().all(|c| c == under.as_bytes()[0]);
        if line && len(l) < 90 && !l.contains('|') && !l.chars().all(|c| js::is_space(c) || c == ':' || c == '-') { add(i, trim(l), if under.starts_with('=') { 1 } else { 2 }); continue }
        if soft && len(l) < 80 && (i == 0 || blank(L[i - 1])) && rx!(r"^\s*(?:(?:chapter|section|part|lecture|week|unit|topic|appendix|bab|bahagian|bagian|kuliah|minggu|capítulo|capitolo|sección|seção|chapitre|partie|kapitel|abschnitt|teil|hoofdstuk|bölüm|rozdział|chương|глава|часть|अध्याय|บทที่)\s+[\divx]+\b.*|第\s?[\d一二三四五六七八九十百]+\s?[章节節部课課回].*|제\s?\d+\s?[장절].*|\d+(?:\.\d+)+\.?\s+\p{L}.*|[\p{Lu}\d][\p{Lu}\d\s,:&'()-]{5,}|[\p{Lu}][^.!?]{2,60}:)$").is_match(l) { let t = trim(l); add(i, t.strip_suffix(':').unwrap_or(t), 2) }
    }
    marks
}
/// Parts in order and without gaps, lines counted from 1.
pub fn split(L: &[&str], file: &str) -> Vec<Part> {
    let e = js::ext(file); let ext = e.trim_start_matches('.'); let code = lang(ext); let n = L.len(); let size: Vec<usize> = L.iter().map(|l| len(l)).collect();
    let mut marks = match code { Some(c) => code_marks(L, c), None if is_doc(file) || ext.is_empty() => doc_marks(L, ext), None => vec![] };
    if code.is_some() {
        // A function ends where the indentation says so, but a comment, a lone { or the last line of a long heading ends nothing.
        let end = |m: &Mark| { let mut note = 0; for i in m.line + 1..n { let l = L[i]; let t = trim(l); if t.is_empty() || t == "{" || ((t.starts_with(')') || t.starts_with(']')) && t.len() > 1 && (t.ends_with('{') || t.ends_with(':'))) { continue }
            if indent(l) > m.deep { note = 0; continue } if t.starts_with('#') || t.starts_with("//") { if note == 0 { note = i } continue }
            return if t.starts_with(['}', ']', ')']) || (t.starts_with("end") && !wordy(t[3..].chars().next())) { i + 1 } else if note > 0 { note } else { i } } n };
        let big = |a: usize, b: usize| { let mut s = 0; for x in &size[a..b] { s += x + 1; if s > SMALL { return true } } false };
        let mut open: Vec<Mark> = vec![]; let mut done: Vec<Mark> = vec![];
        let back = |i: usize, open: &mut Vec<Mark>, done: &mut Vec<Mark>| while open.last().is_some_and(|x| x.end <= i) { let x = open.pop().unwrap(); match open.last() { Some(o) => if x.end < o.end { done.push(Mark { i: x.end, rest: true, ..o.clone() }) }, None => if x.end < n { done.push(Mark { i: x.end, ..Default::default() }) } } };
        for mut m in marks {
            back(m.i, &mut open, &mut done); if open.last().is_some_and(|o| o.small) { continue }
            m.end = (m.i + 1).max(end(&m)); m.small = m.end - m.i <= 45 && !big(m.i, m.end); open.push(m.clone()); done.push(m);
        }
        back(n, &mut open, &mut done); let at: Vec<usize> = done.iter().map(|m| m.i).collect(); marks = done.into_iter().enumerate().filter(|(k, m)| m.i < n && at.get(k + 1) != Some(&m.i)).map(|x| x.1).collect();
    }
    let mut out = vec![]; let empty: Vec<bool> = L.iter().map(|l| blank(l)).collect();
    // Lines a..b-1, cut where they get long, at an empty line if there is one.
    let mut put = |a: usize, mut b: usize, m: Option<&Mark>| {
        while b > a + 1 && empty[b - 1] { b -= 1 }
        let (mut from, mut s, mut i, mut gap) = (a, 0, a, None::<usize>);
        while i <= b {
            if i < b { if empty[i] { gap = Some(i) } s += size[i] + 1 }
            if i == b || ((s > LONG || i - from >= LINES) && i > from) {
                let cut = if i == b { b } else { match gap { Some(g) if 2 * g > from + i => g, _ => i } };
                if empty[from..cut].iter().any(|x| !x) { out.push(Part { a: from + 1, b: cut, label: m.map_or(String::new(), |m| m.label.clone()), sect: m.is_some_and(|m| m.sect), first: from == a && !m.is_some_and(|m| m.rest) }) }
                from = cut; s = 0; gap = None; if i == b { break } i = cut; continue
            }
            i += 1
        }
    };
    if marks.first().is_none_or(|m| m.i > 0) { put(0, marks.first().map_or(n, |m| m.i), None) }
    for k in 0..marks.len() { put(marks[k].i, marks.get(k + 1).map_or(n, |m| m.i), Some(&marks[k])) }
    out
}
/// Comments that say why.
pub fn whys(chunk: &str) -> Vec<String> {
    chunk.split('\n').filter(|l| { let t = js::trim_start(l); t.starts_with(['/', '*', '#', '-', '<']) && t.contains(':') }).filter_map(|l| rx!(r"(?i)^\s*(?://+|/\*+|\*|#|--|<!--)\s*(WHY|NOTE|RATIONALE|CAVEAT|IMPORTANT)\s*:\s*(.+)").captures(l).map(|m| trim(&rx!(r"\s*(?:\*/|-->)\s*$").replace(&m[2], "")).to_string())).collect()
}
pub fn points(text: &str, file: &str) -> Vec<String> {
    let e = js::ext(file);
    let re = match e.trim_start_matches('.') {
        "js" | "mjs" | "cjs" | "ts" | "mts" | "cts" | "jsx" | "mjsx" | "cjsx" | "tsx" | "mtsx" | "ctsx" | "vue" | "svelte" => rx!(r#"(?:\bfrom\s*|\brequire\(\s*|\bimport\(?\s*|new URL\(\s*|join\(__dirname,\s*)['"`](\.?[\w@./-]+)['"`]"#),
        "py" => rx!(r"(?m)^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))"),
        "c" | "h" | "cc" | "cpp" | "hpp" | "cxx" | "m" | "mm" => rx!(r#"(?m)^\s*#\s*include\s*"([^"]+)""#),
        "java" | "kt" | "scala" | "cs" | "php" | "swift" | "dart" | "rs" | "go" | "rb" => rx!(r#"(?m)^\s*(?:import|using|use|require_relative|require)\s+(?:static\s+)?['"]?([\w./\\:]+)"#),
        "css" | "scss" | "less" => rx!(r#"@import\s+(?:url\()?['"]([^'"]+)"#),
        "tex" => rx!(r"\\(?:input|include|bibliography|includegraphics)(?:\[[^\]]*\])?\{([^}]+)\}"),
        _ if is_doc(file) => rx!(r#"\]\(<?([^)>\s]+)>?(?:\s+"[^"]*")?\)|\[\[([^\]|#]+)"#),
        _ => return vec![],
    };
    let mut out: Vec<String> = vec![];
    for m in re.captures_iter(text) {
        if let Some(x) = m.iter().skip(1).flatten().map(|x| x.as_str()).find(|x| !x.is_empty()) { if len(x) < 200 && !rx!(r"^(\w+:|#|//)").is_match(x) { let x = rx!(r"[?#].*$").replace(x, "").into_owned(); if !out.contains(&x) { out.push(x) } } }
        if out.len() >= 80 { break }
    }
    out
}
