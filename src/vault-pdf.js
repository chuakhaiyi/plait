// The text of PDFs, in a thread of its own: a PDF that hangs or eats memory is ended with the thread, and the rest goes on.
const { parentPort } = require('node:worker_threads'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const PAGES = 400, MOST = 3e6;
// The installed app has only these two files of pdf.js. Plain Node, in the tests, needs the older build.
const [LIB, WORK] = process.versions.electron ? ['pdfjs-dist/build/pdf.min.mjs', 'pdfjs-dist/build/pdf.worker.min.mjs'] : ['pdfjs-dist/legacy/build/pdf.mjs', 'pdfjs-dist/legacy/build/pdf.worker.mjs'];
let lib; const load = () => lib ||= (async () => {
  const p = await import(pathToFileURL(require.resolve(LIB)).href);
  p.GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve(WORK)).href; return p;
})();
parentPort.on('message', async ({ id, file }) => {
  let doc; try {
    const p = await load(); doc = await p.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false }).promise;
    const out = []; let n = 0;
    for (let i = 1; i <= Math.min(doc.numPages, PAGES) && n < MOST; i++) {
      const pg = await doc.getPage(i), t = (await pg.getTextContent()).items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join('').replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2').replace(/[ \t]+/g, ' ').trim(); pg.cleanup(); n += t.length;
      out.push(`# Page ${i}\n${t}`);
    }
    parentPort.postMessage({ id, text: n ? out.join('\n') : null }); // no text: a scan
  } catch { parentPort.postMessage({ id, text: null }); } finally { doc?.destroy?.(); }
});
