// How answers are shown: colours for code, shape without changed words, and nothing an AI writes becomes a control of ours.
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), ui = process.env.PLAIT_UI || path.join(__dirname, '../ui');

// Runs inside the page.
function inPage() {
  const out = {}, dom = (t, o) => { const d = document.createElement('div'); d.innerHTML = md(t, o); return d; }, bare = s => s.replace(/\s+/g, ' ').trim();
  const hostile = ['<button class="b" data-a="del" id="ask" onclick="alert(1)">x</button>', '<p class="rd-call" id="toc" data-a="undoFiles" style="position:fixed">x</p>', '```"><img src=x onerror=alert(1)>\n</code></pre><button data-a="del">\n```', '```js data-a="del"\n"</i><script>window.bad=1</script>"\n```', '| <button data-a="del">a</button> | b |\n|--|--|\n| <img src=x onerror="window.bad=1"> | 2 |\n| 1 | 2 |\n| 1 | 2 |', '==<button data-a="del">x</button>==', '> [!NOTE]<svg onload="window.bad=1"></svg>\n> <a href="javascript:window.bad=1">x</a>', '&#xe002;"><button data-a=del>&#xe003;', '- [x] <input type=checkbox id=ask>', '<details><summary data-a="del">x</summary><dialog open>y</dialog></details>', '**Note:** <b class="rd-tag" id="x">y</b>', '# <span id="main" class="rd-fb">h</span>', '\ue002js\ue003 \ue005', '[x](https://a.b/"onmouseover="alert(1))'];
  const ours = new Set(['copyCode', 'wrapCode', 'openCode', 'sortTable', 'copyTable', 'copyQuote', 'foldPart']);
  out.bad = hostile.flatMap(t => [t, `${t}\n\nText after it.`]).flatMap(t => { const d = dom(t), wrong = []; for (const e of d.querySelectorAll('*')) { if (e.id) wrong.push('id'); if (/^(?:SCRIPT|INPUT|DIALOG|FORM|STYLE|IFRAME)$/.test(e.nodeName)) wrong.push(e.nodeName); for (const a of e.attributes) if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) wrong.push(a.name); if (e.dataset.a && !(e.nodeName === 'BUTTON' && ours.has(e.dataset.a) && !e.textContent)) wrong.push(`data-a ${e.dataset.a}`); if (e.nodeName === 'BUTTON' && !ours.has(e.dataset.a) && !(e.classList.contains('shot') && e.firstChild?.nodeName === 'IMG')) wrong.push('button'); } return wrong.map(w => [w, t]); });
  out.ran = !!window.bad;
  out.paths = ['![a](D:\\My Work\\.tmp\\r s.png)', '![a](D:/My Work/.tmp/r%20s.png)', '![a](file:///D:/My Work/.tmp/r s.png)', '![a](my shots/x.png)'].map(t => dom(t).querySelector('.shot')?.dataset.pf); out.code = dom('`![a](D:\\x y\\z.png)`').textContent.trim();
  const long = 'The first part of it says one thing, and it says it at some length so that it counts. '.repeat(14), text = [`Short answer first.\n\n${long}\n\n# One\n\n1. **A.** b\n2. c\n   - [ ] d\n   - [x] e\n\n> quoted\n\nNote: mind *this*.\n\n**Label**\n\n- **K:** v\n- **L:** w\n\n| a | b |\n|--|--|\n| x | 1,200 |\n| y | 30 |\n| z | 4 |\n\n## Two\n\n\`\`\`js\n${'let a = "<b>"; // c\n'.repeat(40)}\`\`\`\n\n### Three\n\nPress \`Ctrl+C\` and see [this](https://example.org/x). ${long}\n\n- [A page](https://www.example.org/y)`][0];
  const whole = dom(text), plain = document.createElement('div'); plain.innerHTML = marked.parse(text, { gfm: true, breaks: true }); out.same = bare(whole.textContent) === bare(plain.textContent.replace(/[\ue002][^\ue003]*\ue003|[\ue004\ue005]/g, ''));
  out.made = ['.rd-gap', '.rd-steps', '.rd-call.rd-note', '.rd-h', '.rd-terms', 'td.rd-n', '.cb.long', '.rd-key', '.rd-done', '.rd-fb', 'a[data-t]', '.k-str', 'blockquote>.rd-qcopy'].filter(s => !whole.querySelector(s));
  out.nestedQuote = dom('- item\n\n  > quoted inside list').querySelectorAll('li blockquote > .rd-qcopy').length === 1 && dom('> outer\n>> inner').querySelectorAll('.rd-qcopy').length === 1;
  // Written block by block or drawn at once, an answer looks the same.
  const tidy = d => { d.querySelectorAll('.rd-fb,.rd-sort').forEach(x => x.remove()); d.querySelectorAll('[aria-sort]').forEach(x => x.removeAttribute('aria-sort')); return d.innerHTML.replace(/>\s+</g, '><').trim(); }, parts = marked.lexer(text, { gfm: true, breaks: true }).filter(t => t.type !== 'space').map(t => md(t.raw, { live: true })).join(''), d2 = document.createElement('div'); d2.innerHTML = parts; out.steady = tidy(dom(text)) === tidy(d2);
  // A gap never moves while a paragraph grows.
  const gaps = t => { const d = dom(t, { live: true }), L = []; let n = 0; const w = document.createTreeWalker(d, 5); while (w.nextNode()) if (w.currentNode.nodeType === 3) n += w.currentNode.data.length; else if (w.currentNode.className === 'rd-gap') L.push(n); return L; }; let was = []; out.jumps = 0; for (let i = 5; i <= long.length; i += 5) { const now = gaps(long.slice(0, i)); if (was.some((x, j) => now[j] !== x)) out.jumps++; was = now; } out.gaps = was.length;
  out.mend = [['a **bo', 'a **bo**'], ['a `co', 'a `co`'], ['a **b** c', 'a **b** c'], ['see [the page](https://exa', 'see the page'], ['```js\na ** b', '```js\na ** b'], ['a **', 'a ']].filter(([a, b]) => reading.mend(a) !== b);
  // Sorting, folding and a copy for other programs.
  const main = document.getElementById('main'); main.replaceChildren(whole); const press = s => { const b = main.querySelector(s); reading.act[b.dataset.a](b.dataset.v || '', b); }, col = () => [...main.querySelectorAll('tbody tr')].map(r => r.cells[1].textContent).join(); out.sort = [col()]; for (let i = 0; i < 3; i++) { press('th:nth-child(2) .rd-sort'); out.sort.push(col()); }
  const raw = () => main.textContent.replace(/\s/g, ''), words = raw(); press('.rd-fb'); out.folded = !!main.querySelector('.rd-fold:not([open])') && raw() === words; const c = reading.bare(whole.cloneNode(true)); out.bare = [...c.querySelectorAll('button,svg,[class],pre i')].map(e => e.outerHTML.slice(0, 90)); if (!c.querySelector('ol>li>strong')) out.bare.push('bold is lost');
  const at = (t, o) => { let best = 1e9; for (let i = 0; i < 3; i++) { const s = performance.now(); md(t, o); best = Math.min(best, performance.now() - s); } return Math.round(best * 10) / 10; }; const big = (text + '\n\n').repeat(Math.ceil(1e5 / text.length)); out.ms = { '100 KB': at(big), '200 blocks': at(Array.from({ length: 200 }, (_, i) => `Paragraph ${i} with **some** words. And more of them here.`).join('\n\n')), 'nasty 100 KB': at('. '.repeat(25e3) + '=='.repeat(12e3) + '"'.repeat(25e3)) };
  // A page that is drawn again around the message box leaves it alone, and changes what is new.
  const page = (k, title, rows, ph = 'Ask') => `<div data-k="${k}"><h1>${title}</h1><form class="comp" data-k="${ph}"><div id="aiB"></div><textarea id="box"></textarea></form>${rows.map(r => `<button data-v="${r[0]}">${r[1]}</button>`).join('')}</div>`, box = () => main.querySelector('#box');
  main.innerHTML = page('a', 'One', [[1, 'x'], [2, 'y']]); main.querySelector('#aiB').textContent = 'Claude'; const mine = box(); mine.focus(); mine.value = 'my own words'; mine.setSelectionRange(3, 6); blend(main, page('a', 'Two', [[3, 'z'], [1, 'x2'], [2, 'y']]));
  out.typing = [box() === mine, document.activeElement === mine, mine.value, mine.selectionStart, mine.selectionEnd, main.textContent]; blend(main, page('b', 'Two', [])); out.typing.push(box() === mine); const next = box(); blend(main, page('b', 'Two', [], 'Tanya')); out.typing.push(box() === next);
  return out;
}

if (process.versions.electron) {
  const { app, BrowserWindow } = require('electron'), dir = process.env.PLAIT_PAGE; app.setPath('userData', path.join(dir, 'profile'));
  app.whenReady().then(async () => {
    const file = path.join(dir, 'page.html'), src = f => `<script src="file:///${f.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace('%3A', ':')}"></script>`, lib = f => src(path.join(__dirname, '../node_modules', f));
    fs.writeFileSync(file, `<!DOCTYPE html><meta charset="utf-8"><div id="stage"><main id="main"></main></div><div id="win"></div>${lib('marked/lib/marked.umd.js')}${lib('dompurify/dist/purify.min.js')}${lib('temml/dist/temml.min.js')}<script>const reduced = matchMedia('(prefers-reduced-motion:reduce)'); let R = { id: 'x' };</script>${['math.js', 'i18n.js', 'shared.js', 'doing.js', 'shots.js', 'code.js', 'reading.js', 'extras.js'].map(f => src(path.join(ui, f))).join('')}`);
    const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } }); await w.loadFile(file);
    const r = await w.webContents.executeJavaScript(`(${inPage})()`).catch(e => ({ error: String(e) })); fs.writeFileSync(path.join(dir, 'out.json'), JSON.stringify(r)); app.exit(0);
  });
} else {
  const test = require('node:test'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process'), { codeHtml, langOf, langName } = require(path.join(ui, 'code.js')), { SHAPE } = require('../src/style');
  const back = s => s.replace(/<i class="k-\w+">|<\/i>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));

  test('code keeps every character, escaped, in every language', () => {
    const odd = 'const a = /[/]x"/g; `x ${y}` // <b>\n"open\n<a href="x" y=\'z\'><!-- <script>let a=1</script> # {k: 1} --c /* un';
    for (const l of ['js', 'tsx', 'python', 'c', 'c++', 'java', 'c#', 'go', 'rust', 'sql', 'bash', 'powershell', 'yaml', 'toml', 'json', 'html', 'css', 'scss', 'md', 'diff', 'tex', 'php', 'ruby', 'none', '', '__proto__', 'constructor']) { const h = codeHtml(odd, l); assert.equal(back(h), odd, l); assert.ok(!/<(?!i class="k-(?:key|str|num|com|fn|type|op|tag|attr)">|\/i>)/.test(h), l); }
    assert.match(codeHtml('def f(x): return "a" # b', 'py'), /k-key">def<.*k-fn">f<.*k-str.*k-com/); assert.match(codeHtml('SELECT * FROM t', 'sql'), /k-key">SELECT/); assert.match(codeHtml('a: 1 # b', 'yml'), /k-attr">a<.*k-num">1<.*k-com/); assert.match(codeHtml('+a\n-b', 'diff'), /k-str">\+a.*\n.*k-tag">-b/);
    assert.deepEqual(['a/B.TSX', 'x.py', 'Dockerfile', 'C:\\x\\y.h', 'notes', '.env', 'constructor'].map(langOf), ['ts', 'py', 'sh', 'c', '', 'ini', '']); assert.equal(langName('csharp'), 'C#');
  });
  test('strange code cannot slow the colours down', () => {
    const slow = [];
    for (const l of ['js', 'py', 'rs', 'sql', 'sh', 'ps1', 'json', 'yaml', 'html', 'css', 'md', 'diff', 'tex']) for (const p of ['a', '/[', '/ ', '"', "'\\", '`', '<', '<!', '<a ', '${', '-', '1.', ':', '/*', '"""', '{', '\n', '# ', '  ']) { const t = p.repeat(1e5 / p.length), s = performance.now(); codeHtml(t, l); const ms = performance.now() - s; if (ms > 1500) slow.push([l, p, Math.round(ms)]); }
    assert.deepEqual(slow, []);
  });
  test('what every AI is told about shape stays short', () => { assert.ok(SHAPE.length < 640, String(SHAPE.length)); assert.match(SHAPE, /unless the user or a skill/); });

  const joined = /reading\(box/.test(fs.readFileSync(path.join(ui, 'extras.js'), 'utf8'));
  test('answers get their shape, safely', { skip: joined ? false : 'md() does not call reading() yet', timeout: 60000 }, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-read-')), env = { ...process.env, PLAIT_PAGE: dir, PLAIT_UI: ui }; delete env.ELECTRON_RUN_AS_NODE; t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
    execFileSync(require('electron'), [__filename], { env, stdio: 'ignore', timeout: 50000 }); const r = JSON.parse(fs.readFileSync(path.join(dir, 'out.json'), 'utf8')); t.diagnostic(JSON.stringify(r.ms || r.error));
    assert.equal(r.error, undefined); assert.deepEqual(r.bad, []); assert.equal(r.ran, false); assert.deepEqual(r.paths, ['D:/My Work/.tmp/r s.png', 'D:/My Work/.tmp/r s.png', 'D:/My Work/.tmp/r s.png', 'my shots/x.png']); assert.equal(r.code, '![a](D:\\x y\\z.png)'); assert.equal(r.same, true, 'the words are the same'); assert.deepEqual(r.made, []); assert.equal(r.nestedQuote, true); assert.equal(r.steady, true, 'block by block looks like all at once'); assert.equal(r.jumps, 0); assert.ok(r.gaps > 1); assert.deepEqual(r.mend, []);
    assert.deepEqual(r.typing, [true, true, 'my own words', 3, 6, 'TwoClaudezx2y', false, false]);
    assert.deepEqual(r.sort, ['1,200,30,4', '4,30,1,200', '1,200,30,4', '1,200,30,4']); assert.equal(r.folded, true); assert.deepEqual(r.bare, []); assert.ok(r.ms['100 KB'] < 1500 && r.ms['nasty 100 KB'] < 3000, JSON.stringify(r.ms));
  });
}
