const test = require('node:test'), assert = require('node:assert/strict'), http = require('node:http');
// Electron's part, played by a stand-in, so that both routes can be made to fail.
let route = null; const id = require.resolve('electron'); require.cache[id] = { id, filename: id, loaded: true, exports: { get net() { return route && { fetch: route }; }, app: { isReady: () => true } } };
const { reach, why } = require('../src/reach'), { keyIn } = require('../src/programs'), { createServers } = require('../src/mcp');
const fails = m => async () => { throw new Error(m); }, U = 'https://api.example.com/mcp';
async function node(f, go) { const was = globalThis.fetch; globalThis.fetch = f; try { return await go(); } finally { globalThis.fetch = was; route = null; } }

test('the internet is reached the way the browser does, and Node is the second way only when nothing was sent', async () => {
  let n = 0; const ok = async () => { n++; return new Response('node'); }; const sent = [];
  await node(ok, async () => { route = async (u, o) => { sent.push(o); return new Response('windows'); }; assert.equal(await (await reach(U, { headers: { authorization: 'Bearer t' } })).text(), 'windows'); assert.equal(n, 0); assert.equal(sent[0].credentials, 'omit'); assert.equal(sent[0].headers.authorization, 'Bearer t');
    assert.equal(await (await reach('http://127.0.0.1:9/x')).text(), 'node'); assert.equal(await (await reach('http://nas.local/x')).text(), 'node'); assert.equal(sent.length, 1, 'this computer and the home network stay direct');
    n = 0; route = fails('net::ERR_NAME_NOT_RESOLVED'); assert.equal(await (await reach(U)).text(), 'node');
    n = 0; route = fails('net::ERR_CONNECTION_RESET'); await assert.rejects(reach(U, { method: 'POST' }), /RESET/); assert.equal(n, 0, 'it may have arrived, so it is not sent twice'); });
  const cert = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'SELF_SIGNED_CERT_IN_CHAIN' } }); };
  await node(cert, async () => { route = async () => new Response('windows'); assert.equal(await (await reach(U, {}, true)).text(), 'windows'); });
});
test('a failure names its reason and address', async () => {
  const c = code => why(Object.assign(new TypeError('fetch failed'), { cause: { code } }), U);
  assert.match(c('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), /api\.example\.com was not trusted[\s\S]*antivirus/); assert.match(c('ENOTFOUND'), /was not found/); assert.match(c('UND_ERR_CONNECT_TIMEOUT'), /in time/); assert.match(c('ECONNREFUSED'), /was cut/); assert.match(why(new Error('net::ERR_CERT_AUTHORITY_INVALID'), U), /not trusted[\s\S]*ERR_CERT_AUTHORITY_INVALID/); assert.equal(why(new Error('odd'), U), 'api.example.com cannot be reached.');
  await node(fails('x'), async () => { route = fails('net::ERR_PROXY_CONNECTION_FAILED'); const s = createServers({ secret: () => ({}), cwd: '.' }); await assert.rejects(s.tools({ id: 'g', name: 'GitHub', url: U }), /^Error: GitHub could not be reached\. The proxy set in Windows/); });
});
test('only the key is taken from what GitHub’s program prints', () => {
  const k = 'gho_' + 'a'.repeat(36); assert.equal(keyIn(k + '\r\n'), k); assert.equal(keyIn(`A new release of gh is available: 2.1 to 2.2\n${k}\n`), k); assert.equal(keyIn('no oauth token found\n'), '');
});
