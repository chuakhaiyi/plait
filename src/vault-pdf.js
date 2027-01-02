// The text of PDFs, in a thread of its own: a PDF that hangs or eats memory is ended with the thread, and the rest goes on.
const { parentPort } = require('node:worker_threads'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const PAGES = 400, MOST = 3e6;
// The installed app has only these two files of pdf.js. Plain Node, in the tests, needs the older build.
const [LIB, WORK] = process.versions.electron ? ['pdfjs-dist/build/pdf.min.mjs', 'pdfjs-dist/build/pdf.worker.min.mjs'] : ['pdfjs-dist/legacy/build/pdf.mjs', 'pdfjs-dist/legacy/build/pdf.worker.mjs'];
let lib; const load = () => lib ||= (async () => {
  const p = await import(pathToFileURL(require.resolve(LIB)).href);
  p.GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve(WORK)).href; return p;
})();
// Notes the user typed onto a page with a PDF reader. They are text, but not part of the text of the page.
const typed = async pg => { try { return (await pg.getAnnotations()).filter(a => /^(Text|FreeText|Highlight|Underline|StrikeOut|Squiggly|Caret)$/.test(a.subtype)).map(a => String(a.contentsObj?.str || '').replace(/\s+/g, ' ').trim()).filter(Boolean).map(t => `\n(Note on this page: ${t.slice(0, 2000)})`).join(''); } catch { return ''; } };
// What each page paints, for src/sights.js. One page at a time, so that what was seen is kept when the time is up.
const MARKS = /^(Ink|Stamp|Line|Square|Circle|Polygon|PolyLine|FreeText|Highlight|FileAttachment)$/, letters = T => T.items.reduce((k, x) => k + (x.str || '').trim().length, 0);
async function look(p, doc, of, had) {
  const { painted } = require('./sights');
  for (let n = 1; n <= of; n++) {
    let page = { n, text: 0, pics: [], strokes: [], marks: 0 };
    try { const pg = await doc.getPage(n), text = had[n] ?? letters(await pg.getTextContent()), marks = (await pg.getAnnotations()).filter(a => MARKS.test(a.subtype)).length; page = { n, text, marks, ...painted(await pg.getOperatorList(), p.OPS, pg.view) }; pg.cleanup(); } catch { page.marks = 1; } // not understood: better shown than left out
    parentPort.postMessage({ page });
  }
}
// First the text of the whole file, then, only when asked, what its pages paint.
parentPort.on('message', async ({ id, file, look: eye }) => {
  let doc, told = false; try {
    const p = await load(); doc = await p.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false }).promise;
    const out = [], had = [], of = Math.min(doc.numPages, PAGES); let n = 0;
    for (let i = 1; i <= of && n < MOST; i++) try {
      const pg = await doc.getPage(i), T = await pg.getTextContent(), t = T.items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('').replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2').replace(/[ \t]+/g, ' ').trim() + await typed(pg); pg.cleanup(); n += t.length; had[i] = letters(T);
      out.push(`# Page ${i}\n${t}`);
    } catch (e) { if (!eye) throw e; out.push(`# Page ${i}\n`); }
    told = true; parentPort.postMessage({ id, of, text: n ? out.join('\n') : null }); // no text: a scan
    if (eye) await look(p, doc, of, had);
  } catch { if (!told) parentPort.postMessage({ id, text: null }); } finally { if (eye) parentPort.postMessage({ end: true }); doc?.destroy?.(); }
});
