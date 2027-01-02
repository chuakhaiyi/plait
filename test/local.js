// Loaded before every test file (npm test). Calls to Plait's own server go straight to it here, with real HTTP but no network connection.
// Why: on Windows, Node 24 now and then ends itself while it opens a connection to 127.0.0.1 (a damaged stack check in uv_tcp_connect, about 3 in 1,000 starts under load, seen 2026-12-30),
// and then a whole test file counts as failed. unit.test.js keeps one call over a real connection. The option --no-wasm-dynamic-tiering in package.json is for a second fault:
// ending a program right after a fetch, while Node still compiles its own HTTP reader in the background.
const http = require('node:http'), { duplexPair } = require('node:stream'), { isMainThread } = require('node:worker_threads');
// Plait's own server, and the sign-in addresses of the made-up services. Other addresses may stream or redirect, which needs the real fetch.
const INSIDE = /^\/(mcp|token|register|revoke|\.well-known\/.+)$/;
if (isMainThread) {
  const servers = new Map(), listen = http.Server.prototype.listen, real = globalThis.fetch;
  http.Server.prototype.listen = function (...a) { this.once('listening', () => { const p = this.address()?.port; if (p) { servers.set(p, this); this.once('close', () => servers.delete(p)); } }); return listen.apply(this, a); };
  globalThis.fetch = function (url, o = {}) {
    let u; try { u = new URL(url); } catch { return real(url, o); } const to = u.hostname === '127.0.0.1' && INSIDE.test(u.pathname) && typeof (o.body ?? '') === 'string' && servers.get(+u.port); if (!to) return real(url, o);
    return new Promise((ok, no) => {
      const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: o.method || 'GET', headers: Object.fromEntries(new Headers(o.headers)), signal: o.signal, createConnection() { const [mine, its] = duplexPair(); to.emit('connection', its); return mine; } }, res => {
        const L = []; res.on('data', d => L.push(d)).on('error', no).on('end', () => ok(new Response([204, 304].includes(res.statusCode) ? null : Buffer.concat(L), { status: res.statusCode, headers: Object.entries(res.headers).map(([k, v]) => [k, String(v)]) })));
      }); req.on('error', no).end(o.body);
    });
  };
}
