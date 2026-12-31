const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
const { sniff, named, key, createShots, serve, acpPictures } = require('../src/shots'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), custom = require('../src/custom');
// A real PNG of one colour.
function png(w, h, c = 90) { const part = (t, d) => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]), n = Buffer.alloc(4), s = Buffer.alloc(4); n.writeUInt32BE(d.length); s.writeUInt32BE(zlib.crc32(b)); return Buffer.concat([n, b, s]); }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; const rows = Buffer.alloc((w + 1) * h, c); for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0; return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))]); }
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-shots-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };

test('a picture is known by its bytes, with its size, and nothing else passes', () => {
  assert.deepEqual(sniff(png(40, 30)), { ext: 'png', w: 40, h: 30 }); assert.equal(sniff(Buffer.from('<!doctype html><script>alert(1)</script> and more text')), null); assert.equal(sniff(Buffer.alloc(3)), null);
  assert.deepEqual(sniff(Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"></svg>')), { ext: 'svg', w: 24, h: 12 });
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 11, 8, 0, 20, 0, 50, 1]), Buffer.alloc(20)]); assert.deepEqual(sniff(jpg), { ext: 'jpg', w: 50, h: 20 });
});
test('kept once, per chat, and gone with the chat', t => {
  const s = createShots(path.join(tmp(t), 'shots')), b = png(4, 4).toString('base64'), a = s.keep('w1', { data: b }); assert.deepEqual(s.keep('w1', { data: b }), a); assert.ok(fs.existsSync(s.file('w1', a.s))); assert.ok(!fs.existsSync(s.file('w2', a.s)));
  assert.throws(() => s.file('w1', '../../plait.db')); assert.equal(s.keep('w1', { data: Buffer.from('no picture at all, only words').toString('base64') }), null); assert.equal(s.keep('w1', { path: '\\\\server\\share\\a.png' }), null); s.drop('w1'); assert.ok(!fs.existsSync(s.file('w1', a.s)));
});
test('the pictures a text shows', () => {
  assert.deepEqual(named('![a](x.png) ![b](<my shots/y.png> "t") ![c](https://x.com/z.png) ![d](data:image/png;base64,AA) ![e](D:/t/q.png) [f](n.png) ![h](D:\\My Work\\.tmp\\r s.png) ![g](file:///C:/a%20b.png)'), ['x.png', 'my shots/y.png', 'D:/t/q.png', 'D:\\My Work\\.tmp\\r s.png', 'file:///C:/a%20b.png']);
  assert.equal(key('file:///C:/a%20b.png'), 'C:/a b.png'); assert.equal(key('plait-file/D:/t/q.png'), 'D:/t/q.png'); assert.equal(key('a\\b.png'), 'a/b.png');
  assert.deepEqual(acpPictures({ content: [{ type: 'content', content: { type: 'image', data: 'AA', mimeType: 'image/png' } }], locations: [{ path: 'x.png' }] }), [{ data: 'AA', mimeType: 'image/png' }]); assert.deepEqual(acpPictures({ locations: [{ path: 'C:/x.png' }, { path: 'C:/x.js' }] }), [{ path: 'C:/x.png' }]);
});
test('only pictures are served', async t => {
  const d = tmp(t); fs.writeFileSync(path.join(d, 'a.png'), png(4, 4)); fs.writeFileSync(path.join(d, 'a.txt'), 'x'); const go = serve((w, x) => path.join(d, x.f || x.s)), ask = q => go({ url: `plait-pic://p/?w=1&${q}` });
  const r = ask('f=a.png'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png'); assert.equal(ask('f=a.txt').status, 404); assert.equal(ask('f=none.png').status, 404);
});
test('a pasted picture stays out of the folder of the user, and a chosen one is copied as before', async t => {
  const dir = tmp(t), root = path.join(dir, 'files'), store = createStore(path.join(dir, 't.db')), src = path.join(dir, 'pastes', 'Pasted picture.png'), own = path.join(dir, 'mine.png'); fs.mkdirSync(path.dirname(src)); for (const f of [src, own]) fs.writeFileSync(f, png(4, 4));
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect: () => ({ dead: true, async turn(text, on) { on.session('s'); on.text('ok'); return { ok: true, tokens: { in: 1, cached: 0, out: 1 } }; }, close() {} }) };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root, emit() {} }), id = await engine.send({ ai: 'claude', text: 'look', files: [src, own] }); for (let i = 0; engine.state().busy.length && i < 400; i++) await new Promise(r => setTimeout(r, 10));
  const w = store.get('work:' + id), at = path.dirname(w.files.find(f => f.name === 'mine.png').path); assert.deepEqual(fs.readdirSync(at).filter(f => /png$/.test(f)), ['mine.png']); assert.ok(fs.existsSync(path.join(at, '.plait', 'pictures', 'Pasted picture.png'))); assert.equal(fs.readFileSync(path.join(at, '.plait', '.gitignore'), 'utf8'), '*\n'); assert.ok(!w.segs[0].m.some(m => m.r === 'files'), 'it is not a change of the AI'); engine.close();
});
test('an answer keeps the pictures of its tools, its text and its folder, each once', async t => {
  const dir = tmp(t), store = createStore(path.join(dir, 't.db')), root = path.join(dir, 'files'), one = png(8, 6, 10), two = png(8, 6, 20), three = png(8, 6, 30);
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect: (ai, o) => ({ dead: true, async turn(text, on) {
    on.session('s'); on.tool({ id: 'a', name: 'Browser', detail: '' }); on.result('a', true, '', [{ data: one.toString('base64') }, { data: one.toString('base64') }]);
    on.tool({ id: 'b', name: 'Command', detail: 'shoot' }); fs.writeFileSync(path.join(o.cwd, 'shot.png'), two); fs.writeFileSync(path.join(o.cwd, 'left.png'), three);
    on.tool({ id: 'c', name: 'Read', detail: 'shot.png' }); on.result('c', true, '', [{ data: two.toString('base64') }]); on.text('Done.\n\n![The page](shot.png)'); return { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' };
  }, close() {} }) };
  const engine = createEngine({ store, ais, custom, createHub, keys: { get: () => '', set() {} }, data: dir, root, emit() {} }), id = await engine.send({ ai: 'claude', text: 'go' }); for (let i = 0; engine.state().busy.length && i < 400; i++) await new Promise(r => setTimeout(r, 10));
  const M = store.get('work:' + id).segs[0].m, steps = M.filter(m => m.r === 'tool'), said = M.find(m => m.r === 'ai'), card = M.find(m => m.r === 'files'); assert.equal(steps[0].pics.length, 1); assert.deepEqual([steps[0].pics[0].w, steps[0].pics[0].h], [8, 6]);
  assert.ok(said.shown['shot.png'].s, 'the text shows its picture'); assert.equal(steps[2].pics, undefined, 'so its step does not'); const of = n => card.files.find(f => f.f === n).pic; assert.equal(of('shot.png'), 1); assert.ok(of('left.png').s);
  fs.writeFileSync(path.join(root, 'x'), ''); assert.deepEqual(fs.readFileSync(engine.picture(id, said.shown['shot.png'].s)), two, 'kept as it was'); assert.throws(() => engine.picture(id, '..\\t.db'));
  assert.equal(engine.context('', 'claude').guess, 'new'); assert.equal(engine.context(id, 'claude').guess, 'old'); assert.equal(engine.context(id, 'gemini').guess, 'new'); engine.close();
});
