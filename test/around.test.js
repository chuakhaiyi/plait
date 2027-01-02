// Code that is there already, and files that change together: what the memory says before an answer ends.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const M = require('../src/vault-around'), D = require('../src/vault-digest'), V = require('../src/vault-rank'), { impact } = require('../src/vault-graph');
const custom = require('../src/custom'), { createEngine } = require('../src/engine'), { createHub } = require('../src/hub'), { createStore } = require('../src/store'), { createVault } = require('../src/vault');

function project(files, chats = []) {
  const S = { docs: new Map(), dict: new Map(), names: [] };
  for (const [p, text] of Object.entries(files)) S.docs.set('f:' + p, D.fileDoc(S, p, { size: text.length, mtimeMs: 1000 }, { text }));
  for (const c of chats) S.docs.set('c:' + c.id, { t: 'c', p: c.id, title: c.id, at: 1000, turns: c.turns.map((t, i) => ({ i, at: 1000 + i, q: '', d: '', f: t.f || [], s: [] })), fw: c.turns.map(() => new Uint32Array(0)) });
  return { S, ix: V.build(S), head: p => (files[p] || '').slice(0, 1500), read: p => files[p] || '' };
}

test('twins: finds copied function with renamed variables and same-name twin with right lines', () => {
  const existing = [
    '// Parses CSV rows.',
    'export function parseCsvLine(line) {',
    '  const out = [];',
    '  let cur = "";',
    '  let quoted = false;',
    '  for (let i = 0; i < line.length; i++) {',
    '    const ch = line[i];',
    '    if (ch === \'"\') { quoted = !quoted; continue; }',
    '    if (ch === "," && !quoted) { out.push(cur.trim()); cur = ""; continue; }',
    '    cur += ch;',
    '  }',
    '  out.push(cur.trim());',
    '  return out;',
    '}',
  ].join('\n');
  const otherSameName = [
    'export function normalizePhone(raw) {',
    '  const digits = String(raw || "").replace(/\\D+/g, "");',
    '  if (digits.length === 10) return "+1" + digits;',
    '  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;',
    '  return digits;',
    '}',
  ].join('\n');
  const newFile = [
    '// New helper file.',
    'export function splitRow(text) {',
    '  const cols = [];',
    '  let buf = "";',
    '  let inQ = false;',
    '  for (let k = 0; k < text.length; k++) {',
    '    const c = text[k];',
    '    if (c === \'"\') { inQ = !inQ; continue; }',
    '    if (c === "," && !inQ) { cols.push(buf.trim()); buf = ""; continue; }',
    '    buf += c;',
    '  }',
    '  cols.push(buf.trim());',
    '  return cols;',
    '}',
    '',
    'export function normalizePhone(input) {',
    '  const cleaned = String(input || "").replace(/\\D+/g, "");',
    '  if (cleaned.length === 10) return "+1" + cleaned;',
    '  if (cleaned.length === 11 && cleaned.startsWith("1")) return "+" + cleaned;',
    '  return cleaned;',
    '}',
  ].join('\n');
  const files = {
    'src/csv.js': existing,
    'src/phone.js': otherSameName,
    'src/import.js': newFile,
    'src/a.js': 'export const a = 1;\n',
    'src/b.js': 'export const b = 2;\n',
    'src/c.js': 'export const c = 3;\n',
  };
  const { S, ix, read } = project(files);
  const got = M.twins(S, ix, [{ p: 'src/import.js', before: '', after: newFile }], { read });
  assert.ok(got.length >= 2);
  const byBody = got.find(x => x.name === 'splitRow');
  assert.ok(byBody);
  assert.equal(byBody.why, 'body');
  assert.equal(byBody.line, 2);
  assert.equal(byBody.other.p, 'src/csv.js');
  assert.equal(byBody.other.name, 'parseCsvLine');
  assert.equal(byBody.other.line, 2);

  const byName = got.find(x => x.name === 'normalizePhone');
  assert.ok(byName);
  assert.equal(byName.line, 16);
  assert.equal(byName.other.p, 'src/phone.js');
  assert.equal(byName.other.line, 1);
});

test('twins: all Not cases return []', () => {
  const genericOther = 'export function init(cfg) {\n  const a = cfg.host;\n  const b = cfg.port;\n  return a + ":" + b;\n}\n';
  const genericNew = 'export function init(opts) {\n  if (!opts) return null;\n  return { ready: true, time: Date.now() };\n}\n';
  const shortBody = 'export function ok(x) { return Boolean(x); }\n';
  const wrapperTarget = 'export function formatMoney(n) {\n  const sign = n < 0 ? "-" : "";\n  const abs = Math.abs(n).toFixed(2);\n  return sign + "$" + abs;\n}\n';
  const wrapperNew = 'export function formatMoney(n) {\n  return baseFormatMoney(n);\n}\n';
  const sharedBeforeA = [
    'export function alpha(x) { const a = x + 1; const b = a * 2; return b - 3; }',
    'export function beta(x) { const a = x + 2; const b = a * 3; return b - 4; }',
    'export function gamma(x) { const a = x + 3; const b = a * 4; return b - 5; }',
  ].join('\n');
  const sharedBeforeB = sharedBeforeA + '\nexport function delta(x) { const a = x + 4; const b = a * 5; return b - 6; }\n';
  const movedFn = 'export function uniqueMover(items) {\n  const seen = new Set();\n  for (const x of items) seen.add(x);\n  return [...seen];\n}\n';

  const files = {
    'src/generic.js': genericOther,
    'src/short.js': shortBody,
    'src/money.js': wrapperTarget,
    'src/sharedA.js': sharedBeforeA + '\nexport function delta(x) { const a = x + 4; const b = a * 5; return b - 6; }\n',
    'src/sharedB.js': sharedBeforeA,
    'src/oldPlace.js': movedFn,
    'src/newPlace.js': '',
  };
  const { S, ix, read } = project(files);

  assert.deepEqual(M.twins(S, ix, [{ p: 'src/g2.js', before: '', after: genericNew }], { read }), [], 'generic name');
  assert.deepEqual(M.twins(S, ix, [{ p: 'src/s2.js', before: '', after: shortBody }], { read }), [], 'very short');
  assert.deepEqual(M.twins(S, ix, [{ p: 'src/m2.js', before: '', after: wrapperNew }], { read }), [], 'wrapper');
  assert.deepEqual(M.twins(S, ix, [{ p: 'test/money.test.js', before: '', after: wrapperTarget }], { read }), [], 'test file');
  assert.deepEqual(M.twins(S, ix, [{ p: 'src/sharedB.js', before: sharedBeforeA, after: sharedBeforeB }], { read }), [], 'already shared twins');
  assert.deepEqual(M.twins(S, ix, [
    { p: 'src/oldPlace.js', before: movedFn, after: '' },
    { p: 'src/newPlace.js', before: '', after: movedFn },
  ], { read }), [], 'moved in same change');
});

test('files that change together are named, and only with good evidence', () => {
  const { S, ix } = project({ 'a.js': 'export const a = 1;', 'b.js': 'export const b = 2;', 'c.js': 'export const c = 3;', 'd.js': 'export const d = 4;' }, [{ id: 'c1', turns: [{ f: ['a.js', 'b.js'] }, { f: ['a.js', 'b.js', 'c.js'] }, { f: ['d.js'] }] }]);
  assert.deepEqual(M.together(ix, ['a.js']), [{ p: 'b.js', n: 2, with: 'a.js' }]); assert.deepEqual(M.together(ix, ['a.js', 'b.js']), []); assert.deepEqual(M.together(ix, ['d.js']), []);
  assert.match(impact(S, ix, 'a.js').text, /Usually changed with: b\.js \(2 times\)/);
});

const FN = (name, v) => `function ${name}(list) {\n  const ${v} = new Map();\n  for (const item of list) {\n    const key = item.owner.toLowerCase().trim();\n    if (!${v}.has(key)) ${v}.set(key, []);\n    ${v}.get(key).push(item.amount * item.rate);\n  }\n  return [...${v}].sort((a, b) => b[1].length - a[1].length).slice(0, 20);\n}\nmodule.exports = { ${name} };\n`;
async function chat(script, files, works = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-a-')), cwd = path.join(dir, 'code'), runs = []; fs.mkdirSync(cwd); for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(cwd, f), t);
  const store = createStore(path.join(dir, 't.db')); store.set('settings', { spaces: [{ id: 'k', name: 'Code', folder: cwd }] }); for (const w of works) store.save({ sp: 'k', label: '', created: 1, at: 1, due: '', files: [], sessions: {}, ...w });
  const ais = { info: async () => ({ state: 'ready', windows: [], commands: [], models: [], mcp: [], plugins: [] }), connect(ai, o) { return { dead: true, close() {}, turn: async (text, on) => { runs.push(text); on.session('s'); on.text('done ' + runs.length); await script(cwd, on, runs.length, o); return { ok: true, tokens: { in: 1, cached: 0, out: 1 }, model: 'm' }; } }; } };
  const engine = createEngine({ store, ais, custom, createHub, createVault, patience: 60000, keys: { get: () => '', set() {} }, data: dir, root: path.join(dir, 'files'), emit() {} });
  for (let i = 0; (await engine.memory('k', i === 0))?.stats.files !== Object.keys(files).length || (await engine.memory('k')).stats.chats < works.length; i++) { if (i > 500) throw new Error('no memory'); await new Promise(r => setTimeout(r, 20)); }
  await engine.send({ ai: 'claude', sp: 'k', text: 'add totals for each owner' });
  for (let i = 0; engine.state().busy.length; i++) { if (i > 1500) throw new Error('stuck'); await new Promise(r => setTimeout(r, 10)); }
  const steps = store.get('work:' + engine.state().works.find(w => !works.some(x => x.id === w.id)).id).segs[0].m.filter(m => m.name === 'plait: around'); await engine.close(); await new Promise(r => setTimeout(r, 100)); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); return { runs, steps };
}
const put = (cwd, on, f, t) => { fs.writeFileSync(path.join(cwd, f), t); on.tool({ name: 'Write', path: path.join(cwd, f) }); };
test('an AI that writes what is there already hears it once, before its answer ends', async () => {
  const { runs, steps } = await chat((cwd, on, n) => put(cwd, on, n === 1 ? 'report.js' : 'more.js', FN(n === 1 ? 'byOwner' : 'third', 'sums')), { 'totals.js': FN('ownerTotals', 'groups') });
  assert.equal(runs.length, 2, 'one more turn, and never a third'); assert.match(runs[1], /byOwner in report\.js:1 is much like ownerTotals in totals\.js:1/); assert.equal(steps.length, 1); assert.match(steps[0].t, /byOwner \(totals\.js\)/);
});
test('new code of its own costs no further turn', async () => {
  const { runs, steps } = await chat((cwd, on) => put(cwd, on, 'greet.js', 'function greet(name) {\n  const hour = new Date().getHours();\n  const part = hour < 12 ? "morning" : "evening";\n  return `Good ${part}, ${name}`;\n}\n'), { 'totals.js': FN('ownerTotals', 'groups') });
  assert.equal(runs.length, 1); assert.equal(steps.length, 0);
});

/* ---------- paragraphs ---------- */
const BREAD = 'The price of bread rose sharply after the harvest failed in two regions, and bakers in the larger towns passed the whole cost on to families who had already spent their savings on fuel.';
const OWN = ['Trade between the coast and the hills had always depended on salt, which was carried inland by mule and exchanged for timber, wool and cheese at the spring markets.', 'Historians once blamed the council for acting slowly, yet its letters show that grain was ordered weeks before the first shops closed and that storms held the ships in harbour.', 'What followed was a long argument about who should be paid first, and it shaped how the town kept its accounts for the rest of the century.'];
const OTHER = ['A second essay begins with the railway, because nothing changed the valley more than the day when milk could reach the capital before it turned sour.', 'Farmers who had sold butter to neighbours now signed contracts with dairies, and a bad contract could ruin a family as surely as a bad summer.'];
const essay = (...P) => '# An essay\n\n' + P.join('\n\n') + '\n', hold = (p, after, before = '', more = {}) => M.drafts([{ p, before, after, ...more }]), other = (p, ...P) => ({ p, text: essay(...P) });
test('a paragraph from another document is found, also when some words were changed', () => {
  const text = essay(OWN[0], BREAD.replace('sharply', 'quickly').replace('larger', 'biggest'), ...OWN.slice(1)), got = M.copies(hold('new.md', text), [other('old.md', ...OTHER, BREAD)]);
  assert.equal(got.length, 1); assert.equal(got[0].line, 5); assert.deepEqual(got[0].other, { p: 'old.md', title: undefined, line: 7 }); assert.match(got[0].name, /^The price of bread/);
});
test('versions, quotations, standard texts, old paragraphs and short lines are no copies', () => {
  const no = (t, O, b) => assert.deepEqual(M.copies(hold('new.md', t, b), O), []), old = other('old.md', ...OTHER, BREAD);
  no(essay(...OTHER, BREAD, OWN[0]), [old]); // a second version of it
  no(essay(BREAD, ...OWN), [{ p: 'notes.md', text: BREAD }]); // notes that became part of an essay
  no(essay('> ' + BREAD, ...OWN), [old]); no(essay(`As one writer puts it, \u201c${BREAD}\u201d`, ...OWN), [old]); no(essay('The price of bread rose sharply.', ...OWN), [old]);
  assert.deepEqual(M.drafts([{ p: 'new.md', before: '', after: essay(BREAD) }], 'Use this: ' + BREAD), []); // the user gave it
  no(essay(BREAD, ...OWN), [old, { ...old, p: 'b.md' }, { ...old, p: 'c.md' }]); no(essay(BREAD, ...OWN, OTHER[0]), [other('old.md', BREAD, OTHER[1], ...OWN.map(x => x.split(' ').reverse().join(' ')))], essay(BREAD, ...OWN)); // it stood there before
});
test('a paragraph that an answer repeats in the same document is found, and Chinese counts by character', () => {
  const got = M.copies(hold('new.md', essay(BREAD, ...OWN, BREAD)), []); assert.equal(got.length, 1); assert.equal(got[0].line, 11); assert.equal(got[0].other.line, 3);
  const zh = '歉收之后两个地区的面包价格急剧上涨，大城镇的面包师把全部成本转嫁给已经把积蓄花在燃料上的家庭，这引发了一场持续多年的争论。', A = ['海岸与山区之间的贸易一直依赖食盐，商人用骡子把盐运到内陆，在春季的集市上换取木材羊毛和奶酪，这种做法延续了几个世纪之久。', '铁路改变了山谷的一切，因为牛奶可以在变酸之前送到首都，农民开始与乳品厂签订合同，而一份糟糕的合同足以毁掉一个家庭的生活。'];
  assert.equal(M.copies(hold('新.md', essay(A[0], zh, A[0].split('').reverse().join(''))), [other('旧.md', A[1], zh, A[1].split('').reverse().join(''))]).length, 1);
});
const BOOK = essay(...OTHER, BREAD);
test('an essay that takes a paragraph from a Word file in the folder is told once', async () => {
  const P = require('../src/pages'), docx = await P.save({ title: 'Old essay', t: BOOK }, 'docx'), put2 = await P.save({ title: 'New', t: essay(BREAD, ...OWN) }, 'docx');
  const { runs, steps } = await chat((cwd, on, n) => { if (n === 1) { fs.writeFileSync(path.join(cwd, 'new.docx'), put2); on.tool({ name: 'Write', path: path.join(cwd, 'new.docx') }); } }, { 'old.docx': docx });
  assert.equal(runs.length, 2); assert.match(runs[1], /The paragraph "The price of bread[^"]*" in new\.docx:\d+ is nearly word for word in old\.docx:\d+/); assert.doesNotMatch(runs[1], /pieces of code/); assert.equal(steps.length, 1);
});
const page = async (o, a) => { const x = await fetch(o.hub.url, { method: 'POST', headers: { authorization: 'Bearer ' + o.hub.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'page', arguments: a } }) }); return x.text(); };
test('a page is held against the pages of other conversations and the files of the folder', async () => {
  const w = { id: 'w-old', t: 'Bread', segs: [{ ai: 'claude', m: [{ r: 'you', t: 'write the essay', at: 1 }, { r: 'page', id: 'p1', title: 'Bread prices', t: BOOK, at: 2, by: 'claude' }, { r: 'ai', t: 'Done.', at: 3 }] }] };
  const a = await chat((cwd, on, n, o) => n === 1 && page(o, { title: 'Town history', text: essay(BREAD, ...OWN) }), { 'x.txt': 'nothing here' }, [w]);
  assert.equal(a.runs.length, 2); assert.match(a.runs[1], /in the page "Town history" is nearly word for word in the page "Bread prices" of another conversation \(read_work w-old\)/);
  const b = await chat((cwd, on, n, o) => n === 1 && page(o, { title: 'Town history', text: essay(BREAD, ...OWN) }), { 'old.md': BOOK }); assert.equal(b.runs.length, 2); assert.match(b.runs[1], /word for word in old\.md:7/);
  const c = await chat((cwd, on, n, o) => n === 1 && page(o, { title: 'Town history', text: essay(...OWN) }), { 'old.md': BOOK }, [w]); assert.equal(c.runs.length, 1); assert.equal(c.steps.length, 0);
});
test('the memory finds what stands on a page, as the page is now', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-p-')), m = (t, at) => ({ r: 'page', id: 'p1', title: 'Bread prices', t, at, by: 'claude' }), w = { id: 'w1', t: 'Essay', at: 5, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'write it', at: 1 }, m('An early draft about zeppelins.', 2), { r: 'you', t: 'again', at: 3 }, m(BOOK, 4)] }] };
  const v = createVault({ dir, read: () => w }); try { await v.update({ id: 's', name: 'S', works: [w] }); assert.match(await v.ask('s', 'harvest bakers fuel savings'), /bakers/); assert.doesNotMatch(await v.ask('s', 'zeppelins'), /early draft/); } finally { await v.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});
