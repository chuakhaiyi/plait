// The harness for AIs at an address: which model, what providers do differently, the tools, and long work.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const custom = require('../src/custom'), T = require('../src/tools'), { settingsFrom } = require('../src/restore');

async function server(models, answer, run) {
  const seen = [], tools = [], asks = [], out = []; let text = '', say = () => ({ ok: true });
  const srv = http.createServer((q, a) => { let b = ''; q.on('data', d => { b += d; }).on('end', async () => {
    if (q.url.endsWith('/models')) return a.end(JSON.stringify({ data: models })); const j = JSON.parse(b); seen.push(j); const r = await answer(j, seen.length);
    if (r.status) { a.writeHead(r.status, r.headers || {}); return a.end(JSON.stringify({ error: { message: r.error, code: r.code } })); }
    if (r.headers) a.writeHead(200, r.headers); if (r.json) return a.end(JSON.stringify(r.json));
    if (r.think) a.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: r.think } }] })}\n\n`); for (const t of [].concat(r.text || [])) a.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`);
    (r.calls || []).forEach(([name, args, extra], i) => a.write(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: i, id: `c${seen.length}_${i}`, ...(extra && { extra_content: extra }), function: { name, arguments: JSON.stringify(args) } }] } }] })}\n\n`));
    a.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: r.end || 'stop' }] })}\n\ndata: [DONE]\n\n`); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-c-')), provider = { name: 'Groq', url: `http://127.0.0.1:${srv.address().port}/v1`, key: 'k' };
  const start = (o = {}) => custom.run({ provider, cwd, text: 'go', ...o }, { text: d => { text += d; }, tool: t => tools.push(t.name), result: (id, ok, t) => out.push([ok, t]), session(id) { m.session = id; }, ask: async q => { asks.push(q); return say(q); } });
  const m = { cwd, seen, tools, asks, out, provider, start, go: o => start(o).done, said: () => text, answer(f) { say = f; } };
  try { await run(m); } finally { srv.closeAllConnections(); srv.close(); fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 5 }); }
}
const last = j => j.messages.at(-1).content;
const GROQ = ['meta-llama/llama-prompt-guard-2-22m', 'whisper-large-v3', 'canopylabs/orpheus-v1-english', 'groq/compound', 'llama-3.1-8b-instant', 'openai/gpt-oss-safeguard-20b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'].map(id => ({ id, context_window: 131072 }));

test('models that cannot chat are never offered, and an able one is chosen', async () => {
  await server(GROQ, () => ({ text: 'a poem' }), async m => { const x = await custom.info(m.provider); assert.deepEqual(x.models.map(y => y.id), ['groq/compound', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']); assert.equal(x.best, 'openai/gpt-oss-120b'); assert.equal((await m.go()).model, 'openai/gpt-oss-120b'); assert.equal(m.said(), 'a poem'); });
  await server([], () => ({ status: 400, error: 'text classification models do not support streaming' }), async m => { const r = await m.go({ model: 'x-guard', room: 9000 }); assert.ok(r.refused && !r.ok); assert.equal(r.model, 'x-guard'); });
  assert.equal(custom.best([{ id: 'a-70b' }, { id: 'b-8b' }], ['a-70b']).id, 'b-8b');
});
test('what a provider does not take is left out, and asked for only once', async () => {
  await server([], j => j.stream_options ? { status: 422, error: 'Extra inputs are not permitted: stream_options' } : j.reasoning_effort ? { status: 400, error: '`reasoning_effort` is not supported with this model' } : { text: ['<thi', 'nk>secret plan</th', 'ink>\n\nHello'] }, async m => {
    const o = { model: 'q', room: 50000, effort: 'low' }; assert.ok((await m.go(o)).ok); assert.equal(m.said(), 'Hello'); assert.equal(m.seen.length, 3); await m.go(o); assert.equal(m.seen.length, 4); assert.ok(m.seen[3].tools);
  });
  await server([], () => ({ headers: { 'content-type': 'application/json' }, json: { choices: [{ message: { content: 'whole' }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 2 } } }), async m => { const r = await m.go({ model: 'w', room: 50000 }); assert.equal(m.said(), 'whole'); assert.equal(r.tokens.in, 5); });
});
test('a tool call that could not be read is sent again, and the tools stay', async () => {
  await server([], (j, n) => n < 3 ? { status: 400, code: 'tool_use_failed', error: "Failed to call a function. Please adjust your prompt." } : { text: 'fine' }, async m => { assert.ok((await m.go({ model: 'q', room: 50000 })).ok); assert.ok(m.seen[2].tools); assert.match(last(m.seen[2]), /could not be read/); });
});
test('thinking and signatures go back with a tool call, and leave when the answer is done', async () => {
  await server([], (j, n) => n === 1 ? { think: 'hm', calls: [['list_files', {}, { google: { thought_signature: 'sig' } }]] } : { text: 'ok' }, async m => {
    await m.go({ model: 'q', room: 50000 }); const a = m.seen[1].messages.at(-2); assert.equal(a.reasoning_content, 'hm'); assert.equal(a.tool_calls[0].extra_content.google.thought_signature, 'sig');
    await m.go({ model: 'q', room: 50000, session: m.session, text: 'again' }); assert.ok(!JSON.stringify(m.seen[2].messages).includes('reasoning_content')); assert.equal(last(m.seen[2]), 'again');
  });
});
test('a limit per minute is respected and waited out, a limit per day is reported', async () => {
  await server([], (j, n) => n === 1 ? { status: 413, error: 'Request too large for model `x` on tokens per minute (TPM): Limit 8000, Requested 12894, please reduce your message size and try again.' } : n === 2 ? { status: 429, error: 'Rate limit reached on tokens per minute (TPM). Please try again in 220ms.' } : { text: 'ok' }, async m => {
    const more = Array.from({ length: 12 }, (_, i) => ({ type: 'function', function: { name: 'big' + i, description: 'z'.repeat(900), parameters: { type: 'object', properties: {} } } }));
    assert.ok((await m.go({ model: 'x', room: 131072, text: 'x'.repeat(30000), tools: more })).ok); assert.equal(m.seen.length, 3); assert.ok(JSON.stringify(m.seen[2]).length < 8000 * 3.5, String(JSON.stringify(m.seen[2]).length)); assert.ok(m.seen[2].tools.some(t => t.function.name === 'edit_file'));
  });
  await server([], () => ({ status: 429, headers: { 'retry-after': '20' }, error: 'Rate limit reached on tokens per day (TPD)' }), async m => { const r = await m.go({ model: 'x', room: 50000 }); assert.ok(r.limit.resets > Date.now()); assert.equal(m.seen.length, 1); });
});
test('tools that alone fill the minute are made smaller, and the message still goes', async () => {
  const tools = Array.from({ length: 12 }, (_, i) => ({ type: 'function', function: { name: 'big' + i, description: 'z'.repeat(2500), parameters: { type: 'object', properties: {} } } }));
  await server([], j => JSON.stringify(j).length > 20000 ? { status: 413, error: 'Request too large for model `x` on tokens per minute (TPM): Limit 8000, Requested 9100, please reduce your message size and try again.' } : { text: 'hi' }, async m => { const r = await m.go({ model: 'x', room: 131072, text: 'Hello', tools }); assert.ok(r.ok, r.error); assert.equal(m.seen.length, 2); });
});
test('Google: a model outside the free plan is refused, a day ends at its midnight, a minute is waited out', async () => {
  const no = (n, id, s) => ({ status: 429, error: `You exceeded your current quota.\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: ${n}, model: g\nPlease retry in ${s}s. ${id}` });
  await server([], () => no(0, '', 30), async m => { const r = await m.go({ model: 'pro', room: 50000 }); assert.ok(r.refused && r.unpaid && !r.limit); assert.equal(r.model, 'pro'); assert.equal(m.seen.length, 1); });
  await server([], () => no(20, 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', 30), async m => { const r = await m.go({ model: 'flash', room: 50000 }), at = new Date(r.limit.resets + 2000).toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' }); assert.match(at, /^0[01]:00:0/); assert.match(r.limit.said, /limit: 20/); assert.equal(m.seen.length, 1); });
  await server([], (j, n) => n < 3 ? no(5, 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', 0.2) : { text: 'ok' }, async m => { assert.ok((await m.go({ model: 'flash', room: 50000 })).ok); assert.equal(m.seen.length, 3); });
  await server(['big', 'small'].map(id => ({ id })), () => ({ text: 'ok' }), async m => { assert.equal((await m.go({ no: ['big'] })).model, 'small'); });
});
test('Google: a limit of tokens a minute makes the request smaller instead of sending it again as it was', async () => {
  const error = 'You exceeded your current quota.\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_input_token_count, limit: 16000, model: gemma-4-26b, description: Generate content input tokens per minute limit exceeded on Free Tier.\nPlease retry in 289.281775ms.';
  const tools = Array.from({ length: 65 }, (_, i) => ({ type: 'function', function: { name: 'big' + i, description: 'z'.repeat(900), parameters: { type: 'object', properties: {} } } })).concat({ type: 'function', function: { name: 'recall', description: 'Search.', parameters: { type: 'object', properties: {} } } });
  await server([], j => JSON.stringify(j).length > 16000 * 3.5 ? { status: 429, error } : { text: 'ok' }, async m => {
    const r = await m.go({ model: 'gemma', room: 131072, text: 'what model is this', tools }); assert.ok(r.ok, r.error); assert.equal(m.seen.length, 2);
    const names = m.seen[1].tools.map(x => x.function.name); assert.ok(names.includes('recall') && names.includes('edit_file') && !names.includes('big0'));
  });
});
test('Gemini is not taken for a mini model, and its ordinary model goes before Gemma', () => {
  const L = ['gemma-4-26b-a4b-it', 'gemma-4-31b-it', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-pro-latest', 'gemini-4-neon'].map(x => ({ id: 'models/' + x }));
  assert.equal(custom.best(L).id, 'models/gemini-flash-latest'); assert.match(custom.best(L, ['models/gemini-flash-latest']).id, /gemini-4-neon/);
});
test('a conversation goes on where it was, and one that is gone says so', async () => {
  await server([], (j, n) => ({ text: 'answer ' + n }), async m => {
    const o = { model: 'q', room: 50000 }; await m.go({ ...o, text: 'first' }); await m.go({ ...o, text: 'second', session: m.session }); assert.deepEqual(m.seen[1].messages.slice(1).map(x => x.content.split('\n')[0]), ['first', 'answer 1', 'second']);
    assert.match((await m.go({ ...o, session: 'nope' })).error, /Session not found/); assert.equal(m.seen.length, 2);
  });
});
test('a message during the work is read before the next step, or right after the answer', async () => {
  let job, heard = 0; await server([], async (j, n) => { if (n === 1) { await job.steer('use blue', () => heard++); return { calls: [['list_files', {}]] }; } if (n === 2) await job.steer('and bold', () => heard++); return { text: 'done ' + n }; }, async m => {
    job = m.start({ model: 'q', room: 50000 }); assert.ok((await job.done).ok); assert.equal(last(m.seen[1]), 'use blue'); assert.equal(last(m.seen[2]), 'and bold'); assert.equal(heard, 2); assert.equal(await job.steer('late'), false);
  });
});
test('an AI that only promises, or says nothing, is asked to go on once', async () => {
  await server([], (j, n) => n === 1 ? { text: 'Let me look at the files.' } : n === 2 ? { calls: [['list_files', {}]] } : n === 3 ? {} : { text: 'All good. Let me know if you need more.' }, async m => { await m.go({ model: 'q', room: 50000 }); assert.equal(m.seen.length, 4); assert.match(last(m.seen[1]), /do that now/); assert.match(last(m.seen[3]), /was empty/); });
});
test('changed code that nobody ran is checked once, and text is left alone', async () => {
  await server([], (j, n) => n === 1 ? { calls: [['write_file', { path: 'a.js', content: 'let a = 1;' }]] } : { text: 'Done.' }, async m => { await m.go({ model: 'q', room: 50000 }); assert.equal(m.seen.length, 3); assert.match(last(m.seen[2]), /You changed a\.js and have run nothing/); });
  await server([], (j, n) => n === 1 ? { calls: [['write_file', { path: 'a.md', content: 'x' }]] } : { text: 'Done.' }, async m => { await m.go({ model: 'q', room: 50000 }); assert.equal(m.seen.length, 2); });
});
test('long work is kept as notes when the room runs out', async () => {
  let notes = 0; await server([], (j, n) => { if (/Write notes/.test(last(j))) { notes++; return { text: 'NOTES: rule is never red' }; } return n < 14 && !notes ? { text: 'w'.repeat(2500), calls: [['search_files', { text: 'zz' + n }]] } : { text: 'end' }; }, async m => {
    assert.ok((await m.go({ model: 'q', room: 8000, text: 'Never use red.' })).ok); assert.equal(notes, 1); const L = m.seen.at(-1).messages; assert.match(L[1].content, /Never use red/); assert.match(JSON.stringify(L), /NOTES: rule/); assert.ok(m.seen.every(j => JSON.stringify(j).length < 8000 * 3.5));
  });
});
test('commands ask first, report failure, and stop with the work', { skip: process.platform !== 'win32' }, async () => {
  await server([], (j, n) => n === 1 ? { calls: [['run_command', { command: 'Write-Output "héllo"; cmd /c exit 3' }]] } : { text: 'ok' }, async m => { await m.go({ model: 'q', room: 50000 }); assert.match(last(m.seen[1]), /It failed\.[\s\S]*héllo[\s\S]*code 3/); assert.equal(m.asks[0].name, 'PowerShell'); assert.equal(m.out[0][0], false); });
  await server([], (j, n) => n === 1 ? { calls: [['run_command', { command: 'echo no > x.txt' }]] } : { text: 'ok' }, async m => { m.answer(() => ({ ok: false })); await m.go({ model: 'q', room: 50000 }); assert.match(last(m.seen[1]), /user said no/); assert.ok(!fs.existsSync(path.join(m.cwd, 'x.txt'))); });
  await server([], () => ({ calls: [['run_command', { command: 'Start-Sleep 60' }]] }), async m => { const job = m.start({ model: 'q', room: 50000 }), t = Date.now(); setTimeout(() => job.stop(), 1500); assert.equal((await job.done).error, 'Stopped.'); assert.ok(Date.now() - t < 9000); });
  await server([], (j, n) => n === 1 ? { calls: [['run_command', { command: 'echo x' }]] } : { text: 'ok' }, async m => { await m.go({ model: 'q', room: 50000, consult: 'ask' }); assert.match(last(m.seen[1]), /no tool called run_command/); assert.equal(m.asks.length, 0); });
});
test('files are found, read by line, and changed even when the spaces are off', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plait-t-')), read = new Map(), asks = []; let yes = true; const on = { ask: async q => { asks.push(q); return { ok: yes }; } }, use = (n, a, o = {}) => T.useTool(n, a, { cwd, ...o }, on, read), put = (f, t) => { fs.mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true }); fs.writeFileSync(path.join(cwd, f), t); }, get = f => fs.readFileSync(path.join(cwd, f), 'utf8');
  put('src/a.js', 'function a() {\r\n    return 1;\r\n}\r\n'); put('src/deep/b.test.js', 'x'); put('.env', 'KEY=needle'); put('long.txt', Array.from({ length: 50 }, (_, i) => 'line ' + (i + 1)).join('\n')); put('node_modules/z.js', 'needle');
  assert.equal(await use('list_files', { pattern: 'src/**/*.test.js' }), 'src/deep/b.test.js'); assert.equal(await use('list_files', { pattern: '*.{js,ts}' }), 'src/a.js\nsrc/deep/b.test.js'); assert.equal(await use('search_files', { text: 'needle' }), 'Not found in any text file here.'); assert.equal(await use('search_files', { text: 'return \\d', regex: 'true' }), 'src/a.js:2: return 1;');
  assert.match(await use('read_file', { path: 'long.txt', start: '10', lines: '2' }), /^line 10\nline 11\n\n\[Lines 10 to 11 of 50\. Read on with start 12\.\]$/);
  await assert.rejects(use('write_file', { path: 'long.txt', content: 'x' }), /only part/); await assert.rejects(use('write_file', { path: 'src/a.js', content: 'x' }), /not read it/);
  assert.match(await use('edit_file', { path: 'src/a.js', find: 'return 1;', replace: 'return 2;' }), /Lines 1 to \d are now[\s\S]*return 2/); assert.match(await use('edit_file', { path: 'src/a.js', find: 'function a() {\n  return 2;\n}', replace: 'function a() {\n  return 3;\n}' }), /without them/); assert.equal(get('src/a.js'), 'function a() {\r\n    return 3;\r\n}\r\n');
  await assert.rejects(use('edit_file', { path: 'src/a.js', find: 'function a() {\n return 9', replace: 'x' }), /closest place is near line 1/); assert.ok(asks[0].edit.now.includes('return 2'));
  yes = false; await assert.rejects(use('read_file', { path: '.env' }), /not allowed/); await assert.rejects(use('write_file', { path: 'n.txt', content: 'x' }), /user said no/); assert.ok(!fs.existsSync(path.join(cwd, 'n.txt'))); await assert.rejects(use('read_file', { path: '../x' }), /Only files in this folder/); fs.rmSync(cwd, { recursive: true, force: true });
});
test('a picture goes to a model that can see, and is left out for one that cannot', async () => {
  const png = Buffer.from('iVBORw0KGgo=', 'base64'), look = (j, n) => n === 1 ? { calls: [['view_image', { path: 'a.png' }]] } : null;
  await server([], (j, n) => look(j, n) || { text: 'a cat' }, async m => { fs.writeFileSync(path.join(m.cwd, 'a.png'), png); await m.go({ model: 'q', room: 50000, sees: true }); assert.match(last(m.seen[1])[1].image_url.url, /^data:image\/png;base64,/); });
  await server([], (j, n) => look(j, n) || (JSON.stringify(j).includes('image_url') ? { status: 400, error: 'This model does not support image input' } : { text: 'sorry' }), async m => { fs.writeFileSync(path.join(m.cwd, 'a.png'), png); assert.ok((await m.go({ model: 'q', room: 50000, sees: true })).ok); assert.match(last(m.seen[2]), /cannot see pictures/); });
});
test('symbols from a backup are kept only when they are names', () => { const usual = { custom: [], hues: {}, marks: {}, off: {}, mcp: [], spaces: [], skills: [], labels: [], order: [], keep: [] }; assert.deepEqual(settingsFrom({ marks: { claude: 'cat', chatgpt: '"><script>', gemini: 4 } }, usual).marks, { claude: 'cat' }); });
