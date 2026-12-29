//! Which files count, and their text without secrets. The same as walk(), mask() and read() in vault-read.js.
use crate::{js, rx};
use rayon::prelude::*;
use regex::{Captures, Regex};
use std::{borrow::Cow, fs, io, path::Path, time::UNIX_EPOCH};

const NEVER: &str = r"^(node_modules|bower_components|\.?venv|__pycache__|site-packages|dist|coverage|Pods|DerivedData|graphify-out|\$RECYCLE\.BIN|System Volume Information)$";
const MADE: &str = r"(\.min\.(js|css|mjs)|\.map|\.lock|-lock\.(json|yaml)|\.lockb|\.snap|\.log)$";
const HIDDEN: &str = r"^(.*\.(pem|key|p12|pfx|jks|keystore|kdbx?|ppk|ovpn|gpg|asc|der|crt|cer|env|tfvars)|id_(rsa|dsa|ecdsa|ed25519)\b.*|(?:.*[^a-z0-9])?(credentials?|secrets?|passwords?|passwd|api[-_ ]?keys?|tokens?|recovery[-_ ]codes?|seed[-_ ]phrase|contraseña|mot de passe|passwort|kennwort|kata (?:laluan|sandi)|senha|wachtwoord|parola|şifre|hasło|mật khẩu|пароль|पासवर्ड|密码|密碼|口令|パスワード|暗証番号|비밀번호|암호|รหัสผ่าน|كلمة (?:المرور|السر))(\.(json|txt|ya?ml|toml|ini|csv|xml|cfg|conf|properties|md|docx?|xlsx?|pdf|rtf|html?))?|(service[-_]?account|client[-_]secret).*\.json|_?netrc|htpasswd)$";
const BINARY: &str = r"\.(png|jpe?g|gif|webp|bmp|ico|icns|tiff?|psd|ai|sketch|fig|heic|avif|mp[34]|m4[av]|wav|ogg|flac|aac|avi|mov|mkv|webm|zip|7z|rar|gz|tgz|bz2|xz|zst|tar|jar|war|apk|ipa|aab|exe|dll|so|dylib|lib|a|o|obj|class|pyc|pyd|node|wasm|bin|dat|db|sqlite3?|mdb|parquet|npy|npz|pkl|pt|onnx|gguf|safetensors|h5|ttf|otf|woff2?|eot|iso|img|dmg|msi|cab|blockmap|pak|asar|blend|fbx|glb|stl)$";
fn i(p: &str) -> String { format!("(?i){p}") }
macro_rules! rxi { ($p:expr) => { rx!(&i($p)) }; }

struct Rule { re: Regex, not: bool, dir: bool }
fn quote(c: char, out: &mut String) { if !c.is_alphanumeric() && c != '_' && c.is_ascii() { out.push('\\') } out.push(c) }
fn rules(text: &str, base: &str) -> Vec<Rule> {
    text.split('\n').filter_map(|l| {
        let l = l.strip_suffix('\r').unwrap_or(l);
        let t = l.trim_end_matches(js::is_space); let mut l = if t.ends_with('\\') && t.len() < l.len() { let c = l[t.len()..].chars().next().unwrap(); &l[..t.len() + c.len_utf8()] } else { t };
        if l.is_empty() || l.starts_with('#') { return None }
        let not = l.starts_with('!'); if not { l = &l[1..] } let dir = l.ends_with('/'); if dir { l = &l[..l.len() - 1] }
        let fixed = l.contains('/'); let l = l.strip_prefix('/').unwrap_or(l);
        let c: Vec<char> = l.chars().collect(); let mut out = String::from(if cfg!(windows) { "(?i)^" } else { "^" }); for x in base.chars() { quote(x, &mut out) } if !fixed { out.push_str("(?:.*/)?") }
        let mut k = 0;
        while k < c.len() {
            let rest = &c[k..];
            if rest[0] == '\\' && rest.len() > 1 { quote(rest[1], &mut out); k += 2 }
            else if rest.starts_with(&['*', '*', '/']) { out.push_str("(?:.*/)?"); k += 3 }
            else if rest == ['/', '*', '*'] { out.push_str("/.*"); k += 3 }
            else if rest.starts_with(&['*', '*']) { out.push_str(".*"); k += 2 }
            else if rest[0] == '*' { out.push_str("[^/]*"); k += 1 }
            else if rest[0] == '?' { out.push_str("[^/]"); k += 1 }
            else if let (true, Some(z)) = (rest[0] == '[', rest.iter().skip(1).position(|&x| x == ']').filter(|&z| z > 0)) { let set: String = rest[1..=z].iter().collect(); out.push('['); match set.strip_prefix('!') { Some(s) => { out.push('^'); out.push_str(&s.replace('[', "\\[")) } None => out.push_str(&set.replace('[', "\\[")) } out.push(']'); k += z + 2 }
            else { quote(rest[0], &mut out); k += 1 }
        }
        out.push('$'); Regex::new(&out).ok().map(|re| Rule { re, not, dir })
    }).collect()
}
type Rules = std::sync::Arc<Vec<std::sync::Arc<Vec<Rule>>>>;
fn ignored(list: &Rules, rel: &str, dir: bool) -> bool { let mut no = false; for r in list.iter().flat_map(|x| x.iter()) { if (dir || !r.dir) && no == r.not && r.re.is_match(rel) { no = !r.not } } no }
fn skip_dir(name: &str, rel: &str, list: &Rules) -> bool { name.starts_with('.') || rxi!(NEVER).is_match(name) || (list.iter().all(|x| x.is_empty()) && rxi!(r"^(build|out|target|obj|bin|vendor)$").is_match(name)) || ignored(list, rel, true) }
fn skip_file(name: &str, rel: &str, list: &Rules) -> bool { name.starts_with('.') || rxi!(MADE).is_match(name) || rxi!(HIDDEN).is_match(name) || rxi!(BINARY).is_match(name) || ignored(list, rel, false) }

#[cfg(windows)]
fn linked(f: &fs::DirEntry) -> bool { use std::os::windows::fs::MetadataExt; f.metadata().map_or(true, |m| m.file_attributes() & 0x400 != 0) }
#[cfg(not(windows))]
fn linked(f: &fs::DirEntry) -> bool { f.file_type().map_or(true, |t| t.is_symlink()) }

pub struct Found { pub files: Vec<String>, pub lost: Vec<String>, pub more: bool }
/// Every file that counts, nearest first, in the order the system names them. Links are never followed.
pub fn walk(root: &Path, max: usize) -> Found {
    let mut out = Found { files: vec![], lost: vec![], more: false }; let mut level: Vec<(String, Rules)> = vec![(String::new(), Default::default())];
    while !level.is_empty() && !out.more {
        let got: Vec<_> = level.par_iter().map(|(dir, list)| {
            let L = fs::read_dir(root.join(dir)).and_then(|r| r.collect::<io::Result<Vec<_>>>()).ok()?; let mut list = list.clone(); let (mut files, mut dirs) = (vec![], vec![]);
            if L.iter().any(|f| f.file_name() == ".gitignore" && f.file_type().is_ok_and(|t| t.is_file())) { if let Ok(b) = fs::read(root.join(dir).join(".gitignore")) { let mut x = (*list).clone(); x.push(rules(&String::from_utf8_lossy(&b), &if dir.is_empty() { String::new() } else { format!("{dir}/") }).into()); list = x.into() } }
            for f in &L {
                let name = f.file_name().to_string_lossy().into_owned(); let rel = if dir.is_empty() { name.clone() } else { format!("{dir}/{name}") }; let Ok(t) = f.file_type() else { continue };
                if t.is_symlink() || linked(f) { continue }
                if t.is_dir() { if !skip_dir(&name, &rel, &list) { dirs.push((rel, list.clone())) } } else if t.is_file() && !skip_file(&name, &rel, &list) { files.push(rel) }
            }
            Some((files, dirs))
        }).collect();
        let mut next = vec![];
        for (k, g) in got.into_iter().enumerate() {
            let Some((files, dirs)) = g else { out.lost.push(level[k].0.clone()); continue }; if out.more { break }
            for f in files { if out.files.len() >= max { out.more = true; break } out.files.push(f) } next.extend(dirs);
        }
        level = next;
    }
    out
}
/// Size and time as Node gives them, and whether reading would bring the file down from the cloud.
pub fn stat(f: &Path) -> io::Result<(u64, f64, bool)> {
    let m = fs::metadata(f)?; let t = m.modified()?; let ms = match t.duration_since(UNIX_EPOCH) { Ok(d) => d.as_secs() as f64 * 1000.0 + d.subsec_nanos() as f64 / 1e6, Err(e) => -(e.duration().as_secs_f64() * 1000.0) };
    #[cfg(windows)] let away = { use std::os::windows::fs::MetadataExt; m.file_attributes() & (0x1000 | 0x40000 | 0x400000) != 0 };
    #[cfg(not(windows))] let away = { use std::os::unix::fs::MetadataExt; m.len() > 4096 && m.blocks() == 0 };
    Ok((m.len(), (ms + 0.5).floor(), away))
}

fn gaps(s: &str) -> String { "\n".repeat(s.bytes().filter(|&c| c == b'\n').count()) }
fn swap<'a>(re: &Regex, s: Cow<'a, str>, f: impl Fn(&Captures) -> String) -> Cow<'a, str> { match re.replace_all(&s, |c: &Captures| f(c)) { Cow::Borrowed(_) => s, Cow::Owned(x) => Cow::Owned(x) } }
pub fn mask(t: Cow<str>) -> Cow<str> {
    let keys = rx!(r"-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)|\b(?:sk|pk|rk)[-_](?:[a-z]+[-_])*[A-Za-z0-9_-]{16,}|\b(?:gh[opusr]_|github_pat_|glpat-|npm_|hf_|xox[abeoprs]-|ya29\.|dop_v1_|AIza)[\w.-]{16,}|\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\beyJ[\w-]{10,}\.[\w-]{10,}(?:\.[\w-]*)?");
    let pair = rxi!(r#"((?:api[_-]?key|secret(?:[_-]?(?:access[_-]?)?key)?|passw(?:or)?d|passphrase|pwd|token|private[_-]?key|credential|contraseña|mot de passe|passwort|kennwort|kata (?:laluan|sandi)|senha|wachtwoord|parola|şifre|hasło|mật khẩu|пароль|पासवर्ड|密码|密碼|口令|パスワード|暗証番号|비밀번호|암호|รหัสผ่าน|كلمة (?:المرور|السر))s?["']?(?:\s*(?:[:：]|=>?|:=)\s*|\s+(?:is|ialah|adalah|es|est|ist|é|è)\s+|は|是|为))(?:"([^\s"'`<>{}$]{6,})"|'([^\s"'`<>{}$]{6,})'|`([^\s"'`<>{}$]{6,})`|([^\s"'`,;(){}<>[\]]{8,}))"#);
    let url = rx!(r"(\w://[^\s/:@]+:)[^\s/@]{3,}@");
    let t = swap(keys, t, |c| format!("[hidden]{}", gaps(&c[0])));
    let t = swap(pair, t, |c| { let k = &c[1]; match c.get(5) { None => { let q = &c[0][k.len()..k.len() + 1]; format!("{k}{q}[hidden]{q}") } Some(b) => { let b = b.as_str().as_bytes(); if b.iter().any(u8::is_ascii_digit) && b.iter().any(u8::is_ascii_alphabetic) { format!("{k}[hidden]") } else { c[0].to_string() } } } });
    swap(url, t, |c| format!("{}[hidden]@", &c[1]))
}
fn plain(s: Cow<str>) -> Cow<str> {
    swap(rxi!(r"&(?:#(\d+)|#x([\da-f]+)|(\w+));"), s, |c| {
        let code = |n: Option<u32>| match n { Some(n) if n <= 0x10ffff => char::from_u32(n).unwrap_or('\u{fffd}').to_string(), _ => " ".into() };
        if let Some(d) = c.get(1) { code(d.as_str().parse().ok()) } else if let Some(h) = c.get(2) { code(u32::from_str_radix(h.as_str(), 16).ok()) } else { match c[3].to_ascii_lowercase().as_str() { "amp" => "&", "lt" => "<", "gt" => ">", "quot" => "\"", "apos" => "'", "nbsp" => " ", _ => &c[0] }.to_string() }
    })
}
fn html(t: Cow<str>) -> Cow<str> {
    let t = swap(rxi!(r"<script\b[\s\S]*?</script\s*>|<style\b[\s\S]*?</style\s*>|<svg\b[\s\S]*?</svg\s*>|<noscript\b[\s\S]*?</noscript\s*>|<!--[\s\S]*?-->"), t, |c| gaps(&c[0]));
    let t = swap(rxi!(r"<h1\b[^>]*>([\s\S]*?)</h1\s*>|<h2\b[^>]*>([\s\S]*?)</h2\s*>|<h3\b[^>]*>([\s\S]*?)</h3\s*>|<h4\b[^>]*>([\s\S]*?)</h4\s*>|<h5\b[^>]*>([\s\S]*?)</h5\s*>|<h6\b[^>]*>([\s\S]*?)</h6\s*>"), t, |c| { let n = (1..=6).find(|&n| c.get(n).is_some()).unwrap(); format!("{} {}{}", "#".repeat(n), js::squash(&rx!("<[^>]*>").replace_all(&c[n], " ")), gaps(&c[0])) });
    plain(swap(rx!("<[^>]*>"), t, |c| format!(" {}", gaps(&c[0]))))
}

pub struct Text { pub text: Option<String>, pub unit: &'static str, pub hash: String, pub rows: usize }
pub enum Got { Text(Text), Same, Binary, Other }
fn b64(b: &[u8]) -> String { const A: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; let n = u64::from_be_bytes([0, 0, b[0], b[1], b[2], b[3], b[4], b[5]]); (0..8).map(|i| A[(n >> (42 - 6 * i)) as usize & 63] as char).collect() }
pub fn read(full: &Path, p: &str, size: u64, away: bool, known: &str) -> io::Result<Got> {
    use sha1::{Digest, Sha1}; let ext = js::ext(p); let none = |hash| Ok(Got::Text(Text { text: None, unit: "", hash, rows: 0 }));
    let doc = matches!(ext.as_str(), ".docx" | ".pptx" | ".pdf"); if rxi!(r"\.(doc|xlsx?|ppt|odt|ods|odp|epub|rtf|pages|numbers|mobi)$").is_match(p) || (!doc && size > 1_500_000) || away { return none(String::new()) }
    if doc { return Ok(Got::Other) }
    let b = fs::read(full)?; let hash = b64(&Sha1::digest(&b)); if hash == known { return Ok(Got::Same) }
    if b.starts_with(&[0xff, 0xfe]) { return Ok(Got::Other) } if b[..b.len().min(8000)].contains(&0) { return Ok(Got::Binary) }
    let raw = String::from_utf8_lossy(&b); let raw = raw.strip_prefix('\u{feff}').unwrap_or(&raw);
    let mut t: Cow<str> = if raw.contains('\r') { raw.replace("\r\n", "\n").replace('\r', "\n").into() } else { raw.into() };
    if ext == ".csv" || ext == ".tsv" { let rows = t.matches('\n').count(); let end = t.match_indices('\n').nth(39).map_or(t.len(), |x| x.0); return Ok(Got::Text(Text { text: Some(mask(t[..end].into()).into_owned()), unit: "line", hash, rows })) }
    if ext == ".html" || ext == ".htm" { t = html(t) } else { let n = js::len(&t); if n > 50000 && n as f64 / (t.matches('\n').count() + 1) as f64 > 1500.0 { return none(hash) } }
    Ok(Got::Text(Text { text: Some(mask(t).into_owned()), unit: "line", hash, rows: 0 }))
}
