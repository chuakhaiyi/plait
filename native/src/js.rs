//! JavaScript's own idea of text, so that both engines give the same answer.
use regex::Regex;

pub fn is_space(c: char) -> bool {
    matches!(c, '\t'..='\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}')
}
pub fn trim(s: &str) -> &str { s.trim_matches(is_space) }
pub fn trim_start(s: &str) -> &str { s.trim_start_matches(is_space) }
pub fn blank(s: &str) -> bool { s.chars().all(is_space) }
/// Length as JavaScript counts it, in UTF-16 units.
pub fn len(s: &str) -> usize { if s.is_ascii() { s.len() } else { s.chars().map(char::len_utf16).sum() } }
/// s.slice(0, n)
pub fn head(s: &str, n: usize) -> &str {
    if s.len() <= n { return s; }
    let mut k = 0;
    for (i, c) in s.char_indices() { k += c.len_utf16(); if k > n { return &s[..i]; } }
    s
}
pub fn squash(s: &str) -> String {
    let mut out = String::with_capacity(s.len()); let mut gap = false;
    for c in s.chars() { if is_space(c) { gap = true; } else { if gap && !out.is_empty() { out.push(' '); } gap = false; out.push(c); } }
    out
}
pub fn clip(s: &str, n: usize) -> String {
    let s = squash(s); if len(&s) <= n { return s; }
    format!("{}…", head(&s, n - 1).trim_end_matches(is_space))
}
const SPACE: &str = r"\t-\r \u{a0}\u{1680}\u{2000}-\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}\u{feff}";
/// A pattern written for JavaScript, in the words of the regex crate. No look-around and no back references.
pub fn re(p: &str) -> Regex {
    let mut out = String::new(); let mut set = false; let mut it = p.chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '\\' => { let e = it.next().unwrap(); match e {
                's' | 'w' | 'd' => { let x = match e { 's' => SPACE, 'w' => "0-9A-Za-z_", _ => "0-9" }; if set { out.push_str(x) } else { out.push('['); out.push_str(x); out.push(']') } }
                'b' => out.push_str(r"(?-u:\b)"),
                '/' | '"' | '\'' | '`' => out.push(e),
                _ => { out.push('\\'); out.push(e) }
            } }
            '[' if !set => { set = true; out.push('['); if it.peek() == Some(&'^') { out.push('^'); it.next(); } }
            '[' | '&' | '~' if set => { out.push('\\'); out.push(c) }
            ']' if set => { set = false; out.push(']') }
            '.' if !set => out.push_str(r"[^\n\r\u{2028}\u{2029}]"),
            _ => out.push(c),
        }
    }
    regex::RegexBuilder::new(&out).size_limit(1 << 26).build().unwrap_or_else(|e| panic!("{p}: {e}"))
}
#[macro_export]
macro_rules! rx { ($p:expr) => {{ static R: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new(); R.get_or_init(|| $crate::js::re($p)) }}; }
/// path.extname in small letters
pub fn ext(p: &str) -> String {
    let b = &p[p.rfind('/').map_or(0, |i| i + 1)..];
    match b.rfind('.') { Some(i) if i > 0 && b[..i].bytes().any(|c| c != b'.') => b[i..].to_lowercase(), _ => String::new() }
}
pub fn base(p: &str) -> &str { &p[p.rfind('/').map_or(0, |i| i + 1)..] }
