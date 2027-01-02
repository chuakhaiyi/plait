// Rules that used to be written in several places, each a little different. Now there is one of each.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), { execFileSync } = require('node:child_process');
const disk = require('../src/disk'), { near } = require('../src/address'), limits = require('../src/limits'), { tokens } = require('../src/words'), { find } = require('../src/find'), proc = require('../src/proc'), mention = require('../ui/mention');
const temp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-r-')); t.after(() => disk.drop(d)); return d; };

test('a path on a drive that is not there is refused and does not hang', { skip: process.platform !== 'win32' }, t => {
  const free = [...'QRSTUVWXYZ'].find(l => !fs.existsSync(l + ':\\')), dir = temp(t);
  const out = execFileSync(process.execPath, ['-e', `try { require(${JSON.stringify(path.resolve('src/disk.js'))}).inside(process.argv[1], process.argv[2]) } catch (e) { console.log(e.message) }`, dir, `${free}:/x/y.txt`], { timeout: 10000 }).toString();
  assert.match(out, /Only files in this folder/);
});
test('inside keeps to the folder, whatever the name looks like', t => {
  const dir = temp(t); fs.writeFileSync(path.join(dir, '..notes.txt'), 'x');
  assert.equal(path.basename(disk.inside(dir, '..notes.txt')), '..notes.txt'); assert.equal(path.basename(disk.inside(dir, 'new/file.txt')), 'file.txt');
  for (const f of ['../x', '..', os.homedir()]) assert.throws(() => disk.inside(dir, f), /Only files/); assert.throws(() => disk.inside(dir, 'a.txt:hidden'), /cannot be used/);
});
test('the home folder and a whole drive are too much at once', t => {
  assert.ok(disk.wide(os.homedir())); assert.ok(disk.wide(path.parse(process.cwd()).root)); assert.ok(!disk.wide(temp(t))); assert.ok(disk.holdsHome(path.dirname(os.homedir())));
});
test('file names never hit a name that Windows keeps', () => {
  assert.equal(disk.fileName('con'), 'con_'); assert.equal(disk.fileName('NUL.txt'), 'NUL_.txt'); assert.equal(disk.fileName(' a/b: c?. '), 'a b c'); assert.equal(disk.fileName('console notes'), 'console notes'); assert.equal(disk.fileName('...'), ''); assert.equal(disk.fileName('a/b', 120, '_'), 'a_b');
});
test('a finished file takes the place of the old one', t => { const d = temp(t), a = path.join(d, 'a'), b = path.join(d, 'b'); fs.writeFileSync(a, '2'); fs.writeFileSync(b, '1'); disk.swap(a, b); assert.equal(fs.readFileSync(b, 'utf8'), '2'); assert.throws(() => disk.swap(a, b), /ENOENT/); });
test('addresses of this computer and the home network', () => {
  for (const h of ['localhost', 'nas', 'nas.local', 'box.lan', 'x.internal', '192.168.1.5', '10.0.0.1', '100.64.0.1', '169.254.1.1', '[::1]', '[fe80::1]', '[::ffff:127.0.0.1]', 'localhost.']) assert.ok(near(h), h);
  for (const h of ['example.com', '8.8.8.8', 'localhost.example.com', '[2606:4700::1111]', '172.32.0.1']) assert.ok(!near(h), h);
});
test('a chat that is too long is not a plan that is used up', () => {
  for (const s of ['Context length limit exceeded: 210000 tokens', 'maximum context window limit reached']) assert.ok(!limits.spent(s), s);
  for (const s of ['Free usage exceeded, add credits', 'rate_limit_error', 'Your free tier limit is reached', 'Rate limit exceeded', 'You are rate limited']) assert.ok(limits.spent(s), s);
  for (const [s, ms] of [['Please try again in 1m2.5s', 62500], ['try again in 250ms', 250], ['try again in 2 minutes', 120000], ['retry after 3 days', 259200000]]) assert.equal(limits.resetsAt(s, 0), ms, s);
});
test('Chinese counts for more than its letters', () => { assert.equal(tokens('abcdefgh'), 2); assert.equal(tokens('你好世界'), 4); });
test('programs of Windows are never looked for by name alone', () => {
  for (const f of fs.readdirSync('src')) { const s = fs.readFileSync(path.join('src', f), 'utf8'); assert.doesNotMatch(s, /(?:spawn|execFile)\(\s*'(?:powershell|cmd|taskkill|tar|reg|node)(?:\.exe)?'/, f); }
  const codex = find('codex'); if (codex) assert.ok(path.isAbsolute(codex[0])); assert.ok(path.isAbsolute(proc.powershell()) || process.platform !== 'win32');
});
test('a link that leads to this computer is not followed, not even to see what it is', async t => {
  const browser = require('../src/browser'), s = http.createServer((q, r) => q.url === '/a' ? r.writeHead(302, { location: '/b.bin' }).end() : r.end('hello')); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close()); const u = `http://127.0.0.1:${s.address().port}/a`;
  await assert.rejects(browser.fetchFile(u), /not allowed/); const f = await browser.fetchFile(u, { local: true }); assert.equal(f.buffer.toString(), 'hello'); assert.match(f.url, /b\.bin$/);
});

test('a mention is a tag for you and a quote for the AI', () => {
  const L = [{ t: 'First line.\n\nSecond > line', by: 'Claude' }, { file: 'notes/week 3.md' }, { t: 'plain' }], all = mention.join('Is this right?', L);
  assert.match(all, /^Is this right\?\n\n> \(Mentioned passage, written by Claude\)\n> First line\.\n>\n> Second > line\n\n> \(Mentioned file\)\n> notes\/week 3\.md/);
  const x = mention.split(all); assert.equal(x.text, 'Is this right?'); assert.deepEqual(x.list, L); assert.equal(x.text + x.tail, all); assert.deepEqual(mention.split(mention.join('', L)).list, L);
  for (const own of ['hi', '', 'a\n\n> my own quote', '> (Mentioned something else)\n> x']) assert.deepEqual(mention.split(own), { text: own, list: [], tail: '' });
  assert.equal(mention.brief(all), 'Is this right? “First line. Second > line” “week 3.md” “plain”');
});
test('what moves without end only fades or moves as a layer', () => {
  // Anything else makes the window paint around the whole page 60 times a second. Beside a long chat one moving dash took 40% of a core (2027-01-02).
  const fs = require('node:fs'), path = require('node:path'), ui = path.join(__dirname, '../ui'), css = fs.readdirSync(ui).filter(f => f.endsWith('.css')).map(f => fs.readFileSync(path.join(ui, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), frames = new Map([...css.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(m => [m[1], m[2]]));
  const endless = new Set([...css.matchAll(/animation:([^;}]*\binfinite\b[^;}]*)/g)].flatMap(m => m[1].split(/[\s,]+/).filter(w => frames.has(w)))); assert.ok(endless.size >= 6);
  for (const k of endless) for (const [, body] of frames.get(k).matchAll(/\{([^{}]*)\}/g)) for (const d of body.split(';').filter(Boolean)) assert.match(d.split(':')[0].trim(), /^(opacity|transform|scale|translate|rotate)$/, `${k} animates ${d}`);
});
