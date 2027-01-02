// Opens a PDF in a thread of its own, once, for everything that needs one: its text, and with look what each page paints. See vault-pdf.js for the thread.
// The memory of a space keeps its own thread alive between files, because it reads many in a row.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { Worker } = require('node:worker_threads');
// Gives { text: null for a scan or when it cannot be opened, of: how many pages, seen: [what sights.painted gives for each page] }. What was seen is kept when the time is up.
const pdf = (file, { look = false } = {}) => new Promise(done => {
  const w = new Worker(path.join(__dirname, 'vault-pdf.js'), { resourceLimits: { maxOldGenerationSizeMb: look ? 768 : 512 }, stdout: true, stderr: true }), got = { text: null, of: 0, seen: [] };
  const end = () => { clearTimeout(timer); w.terminate(); done(got); }, timer = setTimeout(end, look ? 60000 : 30000);
  w.on('message', m => { if (m.of) got.of = m.of; if (m.text) got.text = m.text; if (m.page) got.seen.push(m.page); if (m.end || (!look && 'text' in m)) end(); }).on('error', end).on('exit', end); w.postMessage({ id: 1, file, look });
});
// A file that is only in memory, such as one from a link, stands on the disk as long as `use` takes.
async function briefly(buf, name, use) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-web-')), f = path.join(dir, name); try { fs.writeFileSync(f, buf); return await use(f); } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Windows clears it */ } } }
module.exports = { pdf, briefly };
