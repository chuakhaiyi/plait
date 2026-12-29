//! The heavy part of Plait's memory. JavaScript asks for a list of files and gets back what each is about; it keeps the memory and answers questions.
//! vault-read.js does the same work and stays the reference: it is used where this library cannot be loaded, and test/native.test.js compares both.
#![allow(non_snake_case, clippy::type_complexity)]
#[global_allocator] static ALLOC: mimalloc::MiMalloc = mimalloc::MiMalloc;
mod js; mod read; mod split; mod words;
use napi::{bindgen_prelude::*, Task};
use napi_derive::napi;
use rayon::prelude::*;
use serde_json::json;
use std::{io::ErrorKind, panic::{catch_unwind, AssertUnwindSafe}, path::PathBuf, sync::OnceLock};
use words::Dict;

const BLOCK: usize = 6000;
/// Node lets go of a library when the worker that loaded it ends. The threads below live on in it, so it must stay until the program ends.
fn stay() {
    #[cfg(windows)] unsafe { use windows_sys::Win32::System::LibraryLoader::*; let mut h = std::ptr::null_mut(); GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_PIN | GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS, stay as *const u16, &mut h); }
}
/// Works on the cores that are free, below the app and everything else the person does.
fn pool() -> &'static rayon::ThreadPool {
    static P: OnceLock<rayon::ThreadPool> = OnceLock::new();
    P.get_or_init(|| { stay(); let n = std::thread::available_parallelism().map_or(2, |n| n.get()); rayon::ThreadPoolBuilder::new().num_threads(n.saturating_sub(1).max(1)).thread_name(|i| format!("memory-{i}")).start_handler(|_| {
        #[cfg(windows)] unsafe { use windows_sys::Win32::System::Threading::*; SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL); }
    }).build().expect("threads") })
}

pub struct Scan { root: PathBuf, max: usize }
#[napi(object)]
pub struct Scanned { /** JSON: path, size, time, one after another; -1 as size when it cannot be read now */ pub files: String, pub lost: Vec<String>, pub more: bool }
impl Task for Scan {
    type Output = Scanned; type JsValue = Scanned;
    fn compute(&mut self) -> Result<Scanned> {
        catch_unwind(AssertUnwindSafe(|| pool().install(|| {
            let f = read::walk(&self.root, self.max); let st: Vec<_> = f.files.par_iter().map(|p| read::stat(&self.root.join(p)).map_or((-1.0, 0.0), |s| (s.0 as f64, s.1))).collect();
            let mut L = Vec::with_capacity(f.files.len() * 3); for (p, s) in f.files.into_iter().zip(st) { L.push(json!(p)); L.push(json!(s.0 as i64)); L.push(json!(s.1 as i64)) }
            Scanned { files: serde_json::Value::from(L).to_string(), lost: f.lost, more: f.more }
        }))).map_err(|_| Error::from_reason("scan"))
    }
    fn resolve(&mut self, _: Env, o: Scanned) -> Result<Scanned> { Ok(o) }
}
#[napi(ts_return_type = "Promise<Scanned>")]
pub fn scan(root: String, max: u32) -> AsyncTask<Scan> { AsyncTask::new(Scan { root: root.into(), max: max as usize }) }

/// 0 read, 1 gone, 2 cannot be read now, 3 a kind of file only JavaScript reads, 4 not text, 5 the same as before
struct Doc { state: u8, size: u64, time: f64, hash: String, unit: &'static str, rows: usize, to: Vec<String>, labels: Vec<String>, at: Vec<usize>, blocks: Vec<usize>, lens: Vec<usize> }
fn digest_one(root: &std::path::Path, p: &str, known: &str, dict: &mut Dict, out: &mut Vec<u32>) -> Doc {
    let mut d = Doc { state: 0, size: 0, time: 0.0, hash: String::new(), unit: "", rows: 0, to: vec![], labels: vec![], at: vec![], blocks: vec![], lens: vec![] };
    let fail = |mut d: Doc, e: std::io::Error| { d.state = if e.kind() == ErrorKind::NotFound { 1 } else { 2 }; d }; let full = root.join(p);
    let away; (d.size, d.time, away) = match read::stat(&full) { Ok(s) => s, Err(e) => return fail(d, e) };
    let r = match read::read(&full, p, d.size, away, known) { Ok(read::Got::Text(t)) => t, Ok(o) => { d.state = match o { read::Got::Same => 5, read::Got::Binary => 4, _ => 3 }; return d } Err(e) => return fail(d, e) };
    (d.hash, d.unit, d.rows) = (r.hash, r.unit, r.rows); let own = js::base(p).to_lowercase(); let start = out.len();
    let mut block = |a: usize, b: usize, chunk: &str, extra: &[(&str, u32)]| { let n = out.len(); dict.forward(chunk, extra, &own, out); d.blocks.extend([a, b]); d.lens.push(out.len() - n) };
    let Some(text) = r.text else { block(0, 0, "", &[(p, 2)]); return d };
    let mut starts = vec![0]; starts.extend(text.match_indices('\n').map(|x| x.0 + 1)); let L: Vec<&str> = text.split('\n').collect(); let parts = split::split(&L, p); d.to = split::points(&text, p);
    for x in &parts { if x.label.is_empty() { continue } let l = js::clip(&x.label, 90); if x.first { d.labels.push(l); d.at.extend([if x.sect { 1 } else { 2 }, x.a, x.b]) } else if d.labels.last() == Some(&l) { *d.at.last_mut().unwrap() = x.b } }
    let cut = |a: usize, b: usize| &text[starts[a - 1]..starts[b - 1] + L[b - 1].len()]; let mut i = 0;
    while i < parts.len() {
        let from = i; let mut n = 0; let mut extra: Vec<(&str, u32)> = vec![(p, 2)];
        loop { n += js::len(cut(parts[i].a, parts[i].b)); if !parts[i].label.is_empty() { extra.push((&parts[i].label, 2)) } i += 1; if i >= parts.len() || n >= BLOCK { break } }
        let (a, b) = (parts[from].a, parts[i - 1].b); let chunk = cut(a, b); let why = split::whys(chunk); extra.extend(why.iter().map(|w| (w.as_str(), 2))); block(a, b, chunk, &extra);
    }
    if out.len() == start { let n = out.len(); dict.forward("", &[(p, 2)], &own, out); d.blocks.extend([1, 1]); d.lens.push(out.len() - n) }
    d
}
pub struct Digest { root: PathBuf, paths: Vec<String>, known: Vec<String> }
#[napi(object)]
pub struct Digested { /** JSON, one list for each file */ pub docs: String, /** the words, one on a line */ pub names: String, /** place in names * 8 + how often, for all blocks one after another */ pub words: Buffer }
pub struct Raw { docs: String, names: String, words: Vec<u8> }
impl Task for Digest {
    type Output = Raw; type JsValue = Digested;
    fn compute(&mut self) -> Result<Raw> {
        catch_unwind(AssertUnwindSafe(|| pool().install(|| {
            let jobs: Vec<_> = self.paths.iter().zip(&self.known).collect();
            let got: Vec<_> = jobs.par_chunks(48).map(|L| {
                let mut dict = Dict::default(); let mut out = vec![];
                let docs: Vec<Doc> = L.iter().map(|(p, k)| { let n = out.len(); catch_unwind(AssertUnwindSafe(|| digest_one(&self.root, p, k, &mut dict, &mut out))).unwrap_or_else(|_| { out.truncate(n); dict.clear(); Doc { state: 3, size: 0, time: 0.0, hash: String::new(), unit: "", rows: 0, to: vec![], labels: vec![], at: vec![], blocks: vec![], lens: vec![] } }) }).collect();
                (dict.names, docs, out)
            }).collect();
            let mut all = Dict::default(); let mut docs = vec![]; let mut words = Vec::with_capacity(got.iter().map(|g| g.2.len() * 4).sum());
            for (names, L, out) in got { let to: Vec<u32> = names.iter().map(|n| all.id(n)).collect(); for x in out { words.extend_from_slice(&(to[(x >> 3) as usize] * 8 + (x & 7)).to_le_bytes()) } for d in L { docs.push(json!([d.state, d.size, d.time as i64, d.hash, d.unit, d.rows, d.to, d.labels, d.at, d.blocks, d.lens])) } }
            Raw { docs: serde_json::Value::from(docs).to_string(), names: all.names.join("\n"), words }
        }))).map_err(|_| Error::from_reason("digest"))
    }
    fn resolve(&mut self, _: Env, o: Raw) -> Result<Digested> { Ok(Digested { docs: o.docs, names: o.names, words: o.words.into() }) }
}
#[napi(ts_return_type = "Promise<Digested>")]
pub fn digest(root: String, paths: Vec<String>, known: Vec<String>) -> AsyncTask<Digest> { AsyncTask::new(Digest { root: root.into(), paths, known }) }
/// The words of all blocks as they are kept in the file: how many, then the steps from one to the next, seven bits a byte.
pub struct Pack { words: Vec<u32>, lens: Vec<u32> }
impl Task for Pack {
    type Output = Vec<u8>; type JsValue = Buffer;
    fn compute(&mut self) -> Result<Vec<u8>> {
        if self.lens.iter().map(|&n| n as usize).sum::<usize>() != self.words.len() { return Err(Error::from_reason("pack")) }
        let mut rest = &mut self.words[..]; let mut L = Vec::with_capacity(self.lens.len()); for &n in &self.lens { let (a, b) = std::mem::take(&mut rest).split_at_mut(n as usize); L.push(a); rest = b }
        let parts: Vec<Vec<u8>> = pool().install(|| L.par_chunks_mut(512).map(|c| {
            let mut out = vec![]; let mut num = |mut n: u32| { while n > 127 { out.push((n & 127 | 128) as u8); n >>= 7 } out.push(n as u8) };
            for f in c { f.sort_unstable(); num(f.len() as u32); let mut was = 0; for &x in f.iter() { num(x - was); was = x } } out
        }).collect());
        Ok(parts.concat())
    }
    fn resolve(&mut self, _: Env, o: Vec<u8>) -> Result<Buffer> { Ok(o.into()) }
}
#[napi(ts_return_type = "Promise<Buffer>")]
pub fn pack(words: Uint32Array, lens: Uint32Array) -> AsyncTask<Pack> { AsyncTask::new(Pack { words: words.to_vec(), lens: lens.to_vec() }) }
#[napi(object)]
pub struct Unpacked { pub words: Uint32Array, pub lens: Uint32Array }
#[napi]
pub fn unpack(b: Buffer) -> Result<Unpacked> {
    let (mut words, mut lens) = (Vec::with_capacity(b.len()), vec![]); let mut i = 0; let bad = || Error::from_reason("damaged");
    let mut num = || { let (mut v, mut s) = (0u32, 0); loop { let c = *b.get(i)?; i += 1; if s > 28 { return None } v |= ((c & 127) as u32) << s; s += 7; if c < 128 { return Some(v) } } };
    while let Some(n) = num() { let mut was = 0u32; for _ in 0..n { was = was.wrapping_add(num().ok_or_else(bad)?); words.push(was) } lens.push(n) }
    Ok(Unpacked { words: words.into(), lens: lens.into() })
}
/// The places of these lines when put in the order JavaScript puts them.
#[napi]
pub fn order(lines: String) -> Uint32Array {
    let L: Vec<&str> = lines.split('\n').collect(); let mut at: Vec<u32> = (0..L.len() as u32).collect();
    pool().install(|| at.par_sort_unstable_by(|&a, &b| { let (a, b) = (L[a as usize], L[b as usize]); if a.is_ascii() && b.is_ascii() { a.cmp(b) } else { a.encode_utf16().cmp(b.encode_utf16()) } })); at.into()
}
#[cfg(test)]
mod speed {
    use super::*; use std::time::Instant;
    /// cargo test --release -- --ignored --nocapture, with FOLDER set: what each step costs on one core.
    #[test] #[ignore]
    fn stages() {
        let root = PathBuf::from(std::env::var("FOLDER").unwrap()); let f = read::walk(&root, 3000); let mut t = [0f64; 7]; let mut d = Dict::default(); let mut out = vec![]; let mut n = 0;
        for p in &f.files {
            let s = Instant::now(); let b = std::fs::read(root.join(p)).unwrap(); t[0] += s.elapsed().as_secs_f64(); n += b.len();
            let s = Instant::now(); let x = String::from_utf8_lossy(&b).replace("\r\n", "\n"); t[1] += s.elapsed().as_secs_f64();
            let s = Instant::now(); let x = read::mask(x.into()); t[2] += s.elapsed().as_secs_f64();
            let s = Instant::now(); let L: Vec<&str> = x.split('\n').collect(); let q = split::split(&L, p); t[3] += s.elapsed().as_secs_f64();
            let s = Instant::now(); split::points(&x, p); t[4] += s.elapsed().as_secs_f64();
            let s = Instant::now(); split::whys(&x); t[5] += s.elapsed().as_secs_f64();
            let s = Instant::now(); out.clear(); d.forward(&x, &[], "a", &mut out); t[6] += s.elapsed().as_secs_f64(); std::hint::black_box(q);
        }
        println!("{} files, {} MB; read, text, mask, split, points, whys, words: {t:.2?}", f.files.len(), n / 1_000_000);
    }
}
