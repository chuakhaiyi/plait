// Picture types of older Office files that a browser cannot show: Windows metafiles (EMF, WMF, also packed as EMZ and WMZ) and TIFF. Windows itself draws them, in one short process for all of them.
// On another system, or when it fails or takes too long, they stay out, and whoever asked says that they could not be shown.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { execFile } = require('node:child_process'), { unzip, ext, src } = require('./office'), { powershell } = require('./proc'), { drop } = require('./disk');
const OLD = /^(emf|wmf|emz|wmz|tiff?)$/, MOST = 2e7, LONG = 1568;
// A metafile is made of lines, so it may grow up to four times to be readable. One picture that is broken does not stop the others.
const DRAW = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Drawing
foreach ($f in Get-ChildItem -LiteralPath $env:PLAIT_PICTURES -Filter *.in) { $i=$null;$b=$null;$g=$null; try { $i=[Drawing.Image]::FromFile($f.FullName); $m=$i -is [Drawing.Imaging.Metafile]; $k=[Math]::Min($(if($m){4}else{1}), ${LONG}/[Math]::Max($i.Width,$i.Height))
$b=New-Object Drawing.Bitmap ([Math]::Max(1,[int]($i.Width*$k))),([Math]::Max(1,[int]($i.Height*$k))); $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White); $g.InterpolationMode='HighQualityBicubic'; $g.SmoothingMode='AntiAlias'; $g.DrawImage($i,0,0,$b.Width,$b.Height); $b.Save($f.FullName+'.png',[Drawing.Imaging.ImageFormat]::Png) } catch {} finally { foreach($x in $g,$b,$i){ if($x){$x.Dispose()} } } }`;
// Gives Map(name in the file -> PNG as bytes). want: which of them, all when left out.
async function convert(buf, want) {
  const out = new Map(); if (process.platform !== 'win32') return out; let dir;
  try {
    const get = unzip(buf), L = get.names.filter(n => OLD.test(ext(n)) && (!want || want.has(n))).slice(0, 100); if (!L.length) return out; dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-pics-')); let left = 1e8;
    L.forEach((n, i) => { try { let b = get(n); if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b, { maxOutputLength: MOST }); if (b.length <= MOST && (left -= b.length) > 0) fs.writeFileSync(path.join(dir, `${i}.in`), b); } catch { /* this one is broken */ } });
    await new Promise(done => execFile(powershell(), ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(DRAW, 'utf16le').toString('base64')], { windowsHide: true, timeout: 20000, env: { ...process.env, PLAIT_PICTURES: dir } }, done));
    L.forEach((n, i) => { try { out.set(n, fs.readFileSync(path.join(dir, `${i}.in.png`))); } catch { /* not drawn */ } });
  } catch { /* they stay out */ } finally { if (dir) drop(dir); }
  return out;
}
// The same for what office.scenes gave: puts the pictures where only a name stood.
async function fill(buf, L) {
  const all = []; const look = P => { for (const x of Object.values(P || {})) { if (x.old) all.push(x); look(x.parts); } }; for (const s of L) { look(s.parts); for (const i of s.items || []) look(i.parts); }
  if (all.length) { const got = await convert(buf, new Set(all.map(x => x.old))); for (const x of all) { const b = got.get(x.old); delete x.old; if (b) x.src = src('image/png', b); } } return L;
}
module.exports = { convert, fill };
