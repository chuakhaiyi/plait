// Services a person connects by signing in, such as Notion or GitHub. Every AI in Plait can then use them.
// The sign-in happens in the person's own browser, on the page of that service. Plait never sees a password.
// What comes back is a token for Plait alone. keys.js encrypts it, and it is only sent to the service it came from.
const http = require('node:http'), crypto = require('node:crypto'), { reach, why } = require('./reach');

// Only services that accepted Plait's own registration when tried on 2026-12-28. No banking or payment, where a mistake costs money.
// via: closed to new apps, but Zapier reaches it. closed: why it cannot be connected here at all.
const SERVICES = [
  ['consensus', 'Consensus', 'study', 'Find what research papers say', 'https://mcp.consensus.app/mcp'],
  ['raindrop', 'Raindrop.io', 'study', 'Search your saved bookmarks', 'https://api.raindrop.io/rest/v2/ai/mcp'],
  ['otter', 'Otter', 'study', 'Read notes of lectures and meetings', 'https://mcp.otter.ai/mcp'],
  ['granola', 'Granola', 'study', 'Read your meeting notes', 'https://mcp.granola.ai/mcp'],
  ['notion', 'Notion', 'notes', 'Find, read and write your pages', 'https://mcp.notion.com/mcp'],
  ['dropbox', 'Dropbox', 'notes', 'Find and read your files', 'https://mcp.dropbox.com/mcp'],
  ['evernote', 'Evernote', 'notes', 'Find and read your notes', 'https://mcp.evernote.com/mcp'],
  ['airtable', 'Airtable', 'notes', 'Work with your tables', 'https://mcp.airtable.com/mcp'],
  ['coda', 'Coda', 'notes', 'Read and change your docs', 'https://coda.io/apis/mcp'],
  ['canva', 'Canva', 'design', 'Make and find your designs', 'https://mcp.canva.com/mcp'],
  ['gamma', 'Gamma', 'design', 'Make slides and documents', 'https://mcp.gamma.app/mcp'],
  ['miro', 'Miro', 'design', 'Read and draw on your boards', 'https://mcp.miro.com'],
  ['framer', 'Framer', 'design', 'Work on your Framer sites', 'https://mcp.framer.com/mcp'],
  ['webflow', 'Webflow', 'design', 'Work on your Webflow sites', 'https://mcp.webflow.com/mcp'],
  ['wix', 'Wix', 'design', 'Work on your Wix sites', 'https://mcp.wix.com/mcp'],
  ['wordpress', 'WordPress.com', 'design', 'Read and write your posts', 'https://public-api.wordpress.com/wpcom/v2/mcp/v1'],
  ['todoist', 'Todoist', 'plan', 'See and add your tasks', 'https://ai.todoist.net/mcp'],
  ['ticktick', 'TickTick', 'plan', 'See and add your tasks', 'https://mcp.ticktick.com'],
  ['cal', 'Cal.com', 'plan', 'See and book your meetings', 'https://mcp.cal.com/mcp'],
  ['linear', 'Linear', 'plan', 'Follow issues and projects', 'https://mcp.linear.app/mcp'],
  ['clickup', 'ClickUp', 'plan', 'See and change your tasks', 'https://mcp.clickup.com/mcp'],
  ['monday', 'monday.com', 'plan', 'Work with your boards', 'https://mcp.monday.com/mcp'],
  ['atlassian', 'Jira and Confluence', 'plan', 'Read and write issues and pages', 'https://mcp.atlassian.com/v1/mcp'],
  ['basecamp', 'Basecamp', 'plan', 'Follow your projects', 'https://mcp.basecamp.com/mcp'],
  ['github', 'GitHub', 'code', 'Your projects, issues and changes', 'https://api.githubcopilot.com/mcp/', { gh: true }],
  ['gitlab', 'GitLab', 'code', 'Your projects, issues and changes', 'https://gitlab.com/api/v4/mcp'],
  ['vercel', 'Vercel', 'code', 'Your websites, and why one failed', 'https://mcp.vercel.com'],
  ['netlify', 'Netlify', 'code', 'Put websites online', 'https://netlify-mcp.netlify.app/mcp'],
  ['supabase', 'Supabase', 'code', 'Work with your databases', 'https://mcp.supabase.com/mcp'],
  ['neon', 'Neon', 'code', 'Work with your databases', 'https://mcp.neon.tech/mcp'],
  ['cloudflare', 'Cloudflare', 'code', 'Manage your sites and workers', 'https://mcp.cloudflare.com/mcp'],
  ['sentry', 'Sentry', 'code', 'Errors in your running apps', 'https://mcp.sentry.dev/mcp'],
  ['posthog', 'PostHog', 'code', 'How people use your app', 'https://mcp.posthog.com/mcp'],
  ['postman', 'Postman', 'code', 'Your saved requests', 'https://mcp.postman.com/mcp'],
  ['huggingface', 'Hugging Face', 'code', 'Find AI models and data', 'https://huggingface.co/mcp?login'],
  ['zapier', 'Zapier', 'more', 'Reaches thousands of other apps', 'https://mcp.zapier.com/api/v1/connect'],
  ['gmail', 'Gmail', 'more', 'Your email', '', { via: 'zapier' }],
  ['googledrive', 'Google Drive', 'more', 'Your files and docs', '', { via: 'zapier' }],
  ['googlecalendar', 'Google Calendar', 'more', 'Your calendar and events', '', { via: 'zapier' }],
  ['slack', 'Slack', 'more', 'Your team’s chat messages', '', { via: 'zapier' }],
  ['trello', 'Trello', 'more', 'Your boards', '', { via: 'zapier' }],
  ['asana', 'Asana', 'more', 'Your tasks', '', { via: 'zapier' }],
  ['figma', 'Figma', 'more', 'Your design files', '', { closed: 'Figma only lets in apps it has approved. You can add it to Claude or ChatGPT in their own tab.' }],
].map(([id, name, group, about, url, x]) => ({ id, name, group, about, url, ...x }));
const service = id => SERVICES.find(s => s.id === id);
// Apps the user added by address. They stand beside the others, so every part of Plait knows them.
const ownId = id => /^own-[a-z0-9-]{1,60}$/.test(id);
function useOwn(list) {
  for (let i = SERVICES.length; i--;) if (SERVICES[i].group === 'own') SERVICES.splice(i, 1);
  for (const a of Array.isArray(list) ? list : []) { try { if (ownId(a.id) && typeof a.name === 'string' && new URL(a.url).protocol === 'https:') SERVICES.push({ id: a.id, name: a.name.slice(0, 30), group: 'own', about: new URL(a.url).hostname, url: a.url }); } catch { /* not an address */ } }
}

const b64 = b => b.toString('base64url'), random = () => b64(crypto.randomBytes(32));
const safe = (u, what = 'address') => { let x; try { x = new URL(u); } catch { throw new Error(`The service gave no valid ${what}.`); } if (x.protocol !== 'https:' && !(x.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(x.hostname) && process.env.NODE_TEST_CONTEXT)) throw new Error(`The service gave an unsafe ${what}.`); return x.href; };
const PAGE = (title, text) => `<!doctype html><meta charset="utf-8"><title>Plait</title><style>body{font:17px/1.6 "Segoe UI Variable","Segoe UI",sans-serif;display:grid;place-content:center;min-height:90vh;margin:0;text-align:center;color:#1c2630;background:#e2e8ec}h1{font-size:24px;margin:0 0 6px}p{margin:0;color:#52606c}@media(prefers-color-scheme:dark){body{color:#e8edf1;background:#10151a}p{color:#9fadb8}}</style><h1>${title}</h1><p>${text}</p>`;

// get: fetch. open(url): shows a page in the person's browser. wait: how long they have to sign in.
function createConnect({ open, get = reach, wait = 5 * 60000 }) {
  const ask = async (url, o = {}) => { try { return await get(safe(url), { redirect: 'error', ...o, signal: AbortSignal.timeout(20000) }); } catch (e) { throw new Error(why(e, url)); } };
  const json = async (url, o) => { try { const r = await ask(url, o); return r.ok ? await r.json() : null; } catch { return null; } };

  // Where to sign in: the service names its sign-in server, and that one describes itself.
  async function discover(url) {
    const r = await ask(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'plait', version: '1' } } }) });
    if (r.ok) { r.body?.cancel().catch(() => {}); return { open: true }; } // it asks nobody to sign in
    const told = r.headers.get('www-authenticate') || '', part = k => told.match(new RegExp(`${k}="([^"]*)"`))?.[1] ?? told.match(new RegExp(`${k}=([^",\\s]+)`))?.[1]; r.body?.cancel().catch(() => {});
    const U = new URL(url), at = U.pathname.replace(/\/$/, ''), own = `${U.origin}/.well-known/oauth-protected-resource`; let about = null;
    for (const x of new Set([part('resource_metadata'), own + at, own])) if (x && !about) about = await json(x);
    const as = new URL(safe(about?.authorization_servers?.[0] || U.origin)), dir = as.pathname.replace(/\/$/, ''); let meta = null;
    for (const x of new Set([`${as.origin}/.well-known/oauth-authorization-server${dir}`, `${as.origin}${dir}/.well-known/oauth-authorization-server`, `${as.origin}/.well-known/openid-configuration${dir}`, `${as.origin}${dir}/.well-known/openid-configuration`])) if (!meta) { const m = await json(x); if (m?.authorization_endpoint && m.token_endpoint) meta = m; }
    if (!meta) throw new Error('The service did not say where to sign in. Try again later.');
    if (meta.code_challenge_methods_supported && !meta.code_challenge_methods_supported.includes('S256')) throw new Error('The service offers no safe way to sign in from an app.');
    if (!meta.registration_endpoint) throw new Error('This service does not let new apps sign in by themselves.');
    return { meta, resource: about?.resource || url, scope: part('scope') || (about?.scopes_supported || []).join(' ') };
  }
  async function register(meta, redirect) {
    const can = meta.token_endpoint_auth_methods_supported || ['client_secret_basic'], how = ['none', 'client_secret_post', 'client_secret_basic'].find(x => can.includes(x)) || 'none';
    const r = await ask(meta.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ client_name: 'Plait', client_uri: 'https://plait.convistudio.workers.dev', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: how }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.client_id) throw new Error(`The service did not accept Plait${j.error_description ? `: ${String(j.error_description).slice(0, 160)}` : ` (${r.status})`}.`);
    return { client: j.client_id, secret: j.client_secret || '', how: j.token_endpoint_auth_method || how };
  }
  async function token(x, form) {
    const body = new URLSearchParams({ ...form, ...(x.resource && { resource: x.resource }) }), headers = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
    if (x.how === 'client_secret_basic' && x.secret) headers.authorization = 'Basic ' + Buffer.from(`${encodeURIComponent(x.client)}:${encodeURIComponent(x.secret)}`).toString('base64'); else { body.set('client_id', x.client); if (x.secret) body.set('client_secret', x.secret); }
    const r = await ask(x.token, { method: 'POST', headers, body }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw Object.assign(new Error(`The sign-in was not accepted${j.error_description ? `: ${String(j.error_description).slice(0, 160)}` : ''}.`), { over: r.status >= 400 && r.status < 500 && r.status !== 429 });
    return { ...x, access: j.access_token, refresh: j.refresh_token || x.refresh || '', until: j.expires_in ? Date.now() + j.expires_in * 1000 : 0 };
  }

  // Resolves to what has to be kept. signal ends the wait when the person changes their mind.
  async function signIn(url, signal) {
    const d = await discover(url); if (d.open) return { open: true }; const state = random(), proof = random(); let server, timer, off;
    try {
      const back = new Promise((ok, no) => {
        server = http.createServer((req, res) => {
          if (!URL.canParse(req.url, 'http://127.0.0.1')) return res.writeHead(400).end();
          const u = new URL(req.url, 'http://127.0.0.1'), q = u.searchParams, say = (n, ...t) => res.writeHead(n, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', connection: 'close' }).end(PAGE(...t));
          if (u.pathname !== '/callback' || q.get('state') !== state) return say(404, 'Nothing here', 'Go back to Plait.'); // not the answer to our question
          if (q.get('iss') && d.meta.issuer && q.get('iss') !== d.meta.issuer) { say(400, 'That did not work', 'The answer came from somewhere else. Go back to Plait and try again.'); return no(new Error('The answer came from a different service, so it was not used.')); }
          if (!q.get('code')) { say(200, 'Not connected', 'You can close this page and go back to Plait.'); return no(Object.assign(new Error('You did not allow it in the browser.'), { no: true })); }
          say(200, 'Connected', 'You can close this page and go back to Plait.'); ok(q.get('code'));
        });
        timer = setTimeout(() => no(new Error('The sign-in was not finished in five minutes.')), wait);
        off = () => no(Object.assign(new Error('Stopped.'), { no: true })); signal?.addEventListener('abort', off);
      });
      back.catch(() => {}); if (signal?.aborted) throw Object.assign(new Error('Stopped.'), { no: true });
      await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
      const redirect = `http://127.0.0.1:${server.address().port}/callback`, app = await register(d.meta, redirect);
      const to = new URL(safe(d.meta.authorization_endpoint)); for (const [k, v] of Object.entries({ response_type: 'code', client_id: app.client, redirect_uri: redirect, state, code_challenge: b64(crypto.createHash('sha256').update(proof).digest()), code_challenge_method: 'S256', resource: d.resource, ...(d.scope && { scope: d.scope }) })) to.searchParams.set(k, v);
      if (!signal?.aborted) open(to.href);
      const code = await back;
      return await token({ ...app, token: d.meta.token_endpoint, revoke: d.meta.revocation_endpoint || '', resource: d.resource }, { grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: proof });
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', off); server?.close(); }
  }
  const renew = x => token(x, { grant_type: 'refresh_token', refresh_token: x.refresh });
  // The service is told as well, where it can be. If that fails, the token is still gone from here.
  async function forget(x) { if (!x?.revoke || !(x.refresh || x.access)) return; const f = new URLSearchParams({ token: x.refresh || x.access, client_id: x.client, ...(x.secret && { client_secret: x.secret }) }); try { await ask(x.revoke, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: f }); } catch { /* it ends by itself */ } }
  return { signIn, renew, forget, discover };
}
module.exports = { SERVICES, service, createConnect, useOwn };
