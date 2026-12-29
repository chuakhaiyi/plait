//! Words of a text and what they stand for. The same as terms(), stem() and bag() in vault-read.js; test/native.test.js compares them.
use rustc_hash::{FxHashMap, FxHashSet};
use std::sync::OnceLock;
use unicode_normalization::UnicodeNormalization;

pub fn is_word(c: char) -> bool {
    matches!(c, '0'..='9' | 'A'..='Z' | 'a'..='z' | '_' | '\u{aa}' | '\u{b5}' | '\u{ba}'..='\u{2af}' | '\u{300}'..='\u{1fff}' | '\u{2c00}'..='\u{2dff}' | '\u{3040}'..='\u{9fff}' | '\u{a000}'..='\u{d7ff}' | '\u{f900}'..='\u{fdff}' | '\u{ff10}'..='\u{ffdc}')
}
fn is_far(c: char) -> bool { matches!(c, '\u{e00}'..='\u{e7f}' | '\u{3040}'..='\u{30ff}' | '\u{3400}'..='\u{9fff}' | '\u{ac00}'..='\u{d7af}' | '\u{f900}'..='\u{faff}') }
fn stop() -> &'static FxHashSet<&'static str> { static S: OnceLock<FxHashSet<&'static str>> = OnceLock::new(); S.get_or_init(|| include_str!("stop.txt").split(' ').collect()) }

pub fn each_word<'a>(text: &'a str, mut f: impl FnMut(&'a str)) {
    const PLAIN: [bool; 128] = { let mut t = [false; 128]; let mut i = 0; while i < 128 { t[i] = (i as u8).is_ascii_alphanumeric() || i == b'_' as usize; i += 1 } t };
    let b = text.as_bytes(); let (mut i, mut from) = (0, usize::MAX);
    while i < b.len() {
        let (yes, n) = if b[i] < 128 { (PLAIN[b[i] as usize], 1) } else { let c = text[i..].chars().next().unwrap(); (is_word(c), c.len_utf8()) };
        if yes { if from == usize::MAX { from = i } } else if from != usize::MAX { f(&text[from..i]); from = usize::MAX }
        i += n;
    }
    if from != usize::MAX { f(&text[from..]) }
}

pub fn stem(word: &str) -> String {
    let mut w = word.to_string(); if w.len() < 4 || !w.bytes().all(|c| c.is_ascii_lowercase()) { return w; }
    if w.len() > 5 {
        let b = w.as_bytes();
        if let Some(p) = (4..b.len()).find(|&p| b[p] == b'z' && matches!(b[p - 1], b'i' | b'y') && matches!(&w[p + 1..], "e" | "es" | "ed" | "er" | "ers" | "ing" | "able" | "ation" | "ations")) { w.replace_range(p..p + 1, "s"); }
        if let Some(p) = (0..w.len().saturating_sub(2)).find(|&p| w[p..].starts_with("our") && matches!(&w[p + 3..], "" | "s" | "ed" | "ing" | "al" | "ful")) { w.replace_range(p..p + 3, "or"); }
    }
    let cut = |w: &mut String, n: usize| { let l = w.len() - n; w.truncate(l) };
    if w.ends_with("ies") && w.len() > 4 { cut(&mut w, 3); w.push('y') } else if w.ends_with("sses") { cut(&mut w, 2) } else if w.ends_with('s') && !w.ends_with("ss") && !w.ends_with("us") && !w.ends_with("is") { cut(&mut w, 1) }
    if w.ends_with("ied") && w.len() > 4 { cut(&mut w, 3); w.push('y') } else {
        let n = if w.ends_with("ing") { 3 } else if w.ends_with("ed") { 2 } else { 0 };
        if n > 0 && w.len() - n > 2 && w[..w.len() - n].bytes().any(|c| matches!(c, b'a' | b'e' | b'i' | b'o' | b'u' | b'y')) {
            cut(&mut w, n); let b = w.as_bytes(); let l = b.len(); if b[l - 1] == b[l - 2] && b"bdfgmnprt".contains(&b[l - 1]) { cut(&mut w, 1) }
        }
    }
    let l = w.len();
    if l > 8 && w.ends_with("isation") { cut(&mut w, 5) } else if l > 7 && w.ends_with("able") { cut(&mut w, 4) } else if l > 6 && w.ends_with("ation") { cut(&mut w, 3) } else if l > 5 && (w.ends_with("sion") || w.ends_with("tion")) { cut(&mut w, 3) } else if l > 6 && w.ends_with("ment") { cut(&mut w, 4) } else if l > 6 && w.ends_with("ness") { cut(&mut w, 4) }
    if w.len() > 5 && w.ends_with("ly") { cut(&mut w, 2) }
    if w.len() > 3 && w.ends_with('e') { cut(&mut w, 1) }
    w
}
pub fn fold(w: &str) -> String { if w.is_ascii() { w.to_ascii_lowercase() } else { w.nfkd().filter(|c| !('\u{300}'..='\u{36f}').contains(c)).nfc().collect::<String>().to_lowercase() } }

fn pieces<'a>(x: &'a str, out: &mut Vec<&'a str>) {
    let b = x.as_bytes(); let mut i = 0; let run = |mut j: usize, f: fn(&u8) -> bool| { while j < b.len() && f(&b[j]) { j += 1 } j };
    while i < b.len() {
        let j = if b[i].is_ascii_uppercase() {
            let up = run(i, u8::is_ascii_uppercase); if up < b.len() && b[up].is_ascii_lowercase() { if up - i > 1 { up - 1 } else { run(up, u8::is_ascii_lowercase) } } else { up }
        } else if b[i].is_ascii_lowercase() { run(i, u8::is_ascii_lowercase) } else if b[i].is_ascii_digit() { run(i, u8::is_ascii_digit) } else { i + 1 };
        out.push(&x[i..j]); i = j;
    }
}
pub fn terms(word: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![]; fn add(out: &mut Vec<String>, t: String) { if !t.is_empty() && !out.contains(&t) { out.push(t) } }
    if !word.is_ascii() && word.chars().any(is_far) {
        let c: Vec<char> = word.chars().collect(); let mut i = 0; let mut had = FxHashSet::default();
        while i < c.len() {
            let far = is_far(c[i]); let mut j = i; while j < c.len() && is_far(c[j]) == far { j += 1 }
            if !far { for t in terms(&c[i..j].iter().collect::<String>()) { if had.insert(t.clone()) { out.push(t) } } }
            else if j - i == 1 { let t = c[i].to_string(); if had.insert(t.clone()) { out.push(t) } }
            else { for k in i..j - 1 { let t: String = c[k..k + 2].iter().collect(); if had.insert(t.clone()) { out.push(t) } } }
            i = j;
        }
        return out;
    }
    if word.chars().count() > 48 { return out; }
    let w = word.trim_matches('_'); let n = w.chars().count();
    if !w.is_empty() && w.bytes().all(|c| c.is_ascii_digit()) { if n < 7 { out.push(w.to_string()) } return out; }
    let b = w.as_bytes(); let digits = (0..b.len()).filter(|&i| b[i].is_ascii_digit() && (i == 0 || !b[i - 1].is_ascii_digit())).count();
    if n < 2 || (n > 18 && digits > 3) { return out; }
    let split = w.is_ascii() && (digits > 0 || b.contains(&b'_') || b.windows(2).any(|p| p[0].is_ascii_lowercase() && p[1].is_ascii_uppercase()) || b.windows(3).any(|p| p[0].is_ascii_uppercase() && p[1].is_ascii_uppercase() && p[2].is_ascii_lowercase()));
    let whole = fold(w).replace('_', ""); if !stop().contains(whole.as_str()) { add(&mut out, stem(&whole)) }
    if split { let mut p = vec![]; for x in w.split('_') { pieces(x, &mut p) } if p.len() > 1 { for x in p { let l = x.to_ascii_lowercase(); if l.len() > 1 && !stop().contains(l.as_str()) && !(l.len() > 6 && l.bytes().all(|c| c.is_ascii_digit())) { add(&mut out, stem(&l)) } } } }
    out
}

/// Words met before in this batch are taken apart once.
#[derive(Default)]
pub struct Dict { ids: FxHashMap<Box<str>, u32>, known: FxHashMap<Box<str>, (u32, u32)>, flat: Vec<u32>, pub names: Vec<Box<str>>, n: Vec<u32>, hit: Vec<u32> }
fn is_end(e: &[u8]) -> bool {
    let mut x = [0u8; 6]; if e.len() > 6 { return false } for (a, b) in x.iter_mut().zip(e) { *a = b.to_ascii_lowercase() }
    matches!(&x[..e.len()], b"md" | b"txt" | b"js" | b"ts" | b"jsx" | b"tsx" | b"mjs" | b"cjs" | b"py" | b"java" | b"kt" | b"cs" | b"go" | b"rs" | b"rb" | b"php" | b"c" | b"h" | b"cpp" | b"hpp" | b"htm" | b"html" | b"css" | b"json" | b"yml" | b"yaml" | b"toml" | b"sql" | b"sh" | b"ps1" | b"docx" | b"pptx" | b"xlsx" | b"pdf" | b"csv" | b"tex" | b"bib" | b"ipynb" | b"vue" | b"svelte" | b"r" | b"swift" | b"dart")
}
impl Dict {
    pub fn id(&mut self, t: &str) -> u32 { if let Some(&i) = self.ids.get(t) { return i } let i = self.names.len() as u32; self.names.push(t.into()); self.ids.insert(t.into(), i); self.n.push(0); i }
    fn count(&mut self, word: &str, times: u32) {
        let (a, z) = match self.known.get(word) { Some(&x) => x, None => { let a = self.flat.len() as u32; for t in terms(word) { let i = self.id(&t); self.flat.push(i) } let x = (a, self.flat.len() as u32); self.known.insert(word.into(), x); x } };
        for &i in &self.flat[a as usize..z as usize] { if self.n[i as usize] == 0 { self.hit.push(i) } self.n[i as usize] += times; }
    }
    /// After a fault in the middle of a block nothing half counted may stay.
    pub fn clear(&mut self) { self.hit.clear(); self.n.iter_mut().for_each(|n| *n = 0) }
    /// The words of one block, packed as in vault-rank.js: id * 8 + how often, in eight steps.
    pub fn forward(&mut self, text: &str, extra: &[(&str, u32)], own: &str, out: &mut Vec<u32>) {
        each_word(text, |w| self.count(w, 1));
        let b = text.as_bytes(); let mut i = 0;
        while let Some(p) = memchr::memchr(b'.', &b[i..]) {
            let dot = i + p; let mut z = dot + 1; while z < b.len() && (b[z].is_ascii_alphanumeric() || b[z] == b'_') { z += 1 }
            i = dot + 1; if !is_end(&b[dot + 1..z]) { continue }
            let mut a = dot; for (k, c) in text[..dot].char_indices().rev() { if c.is_ascii_alphanumeric() || c == '_' || c == '-' || (c >= '\u{c0}' && (c <= '\u{ffdc}' || c > '\u{ffff}')) { a = k } else { break } }
            i = z; if a == dot { continue }
            let id = self.id(&text[a..z].to_lowercase()); if self.n[id as usize] == 0 { self.hit.push(id) } self.n[id as usize] += 1;
        }
        for (t, n) in extra { each_word(t, |w| self.count(w, *n)); }
        let me = self.id(own); if self.n[me as usize] == 0 { self.hit.push(me) } self.n[me as usize] = 4;
        for i in self.hit.drain(..) { let n = std::mem::take(&mut self.n[i as usize]); out.push(i * 8 + match n { 1..=4 => n - 1, 5..=7 => 4, 8..=11 => 5, 12..=17 => 6, _ => 7 }); }
    }
}
