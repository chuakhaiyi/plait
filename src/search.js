// Searching the web with a key of the user's own, for AIs at an address. Without one, Plait reads DuckDuckGo in browser.js.
const { isLocal } = require('./custom'), { reach } = require('./reach');
const json = (url, headers, body) => [url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }];
const KINDS = {
  tavily: { name: 'Tavily', url: 'https://api.tavily.com/search', ask: (u, q, n, key) => json(u, { authorization: 'Bearer ' + key }, { query: q, max_results: n, search_depth: 'basic' }), read: j => j.results },
  // Brave takes at most 50 words.
  brave: { name: 'Brave Search', url: 'https://api.search.brave.com/res/v1/web/search', ask: (u, q, n, key) => [`${u}?${new URLSearchParams({ q: q.split(' ').slice(0, 50).join(' '), count: n, text_decorations: 'false' })}`, { headers: { accept: 'application/json', 'x-subscription-token': key } }], read: j => j.web?.results || (j.type === 'search' ? [] : null) },
  exa: { name: 'Exa', url: 'https://api.exa.ai/search', ask: (u, q, n, key) => json(u, { 'x-api-key': key }, { query: q, numResults: n, contents: { highlights: true } }), read: j => j.results },
  serper: { name: 'Serper', url: 'https://google.serper.dev/search', ask: (u, q, n, key) => json(u, { 'x-api-key': key }, { q, num: n }), read: j => j.organic },
  own: { ask: (u, q, n, key) => [u.replaceAll('{query}', () => encodeURIComponent(q)).replaceAll('{key}', () => encodeURIComponent(key)), { headers: { accept: 'application/json', ...(key && !u.includes('{key}') && { authorization: 'Bearer ' + key, 'x-api-key': key }) } }], read: findList },
};
const link = x => [x?.url, x?.link, x?.href].find(u => typeof u === 'string' && /^https?:\/\//.test(u));
// Results of a service Plait does not know: the list under a usual name, or else the longest list of links.
function findList(j) {
  const L = [], walk = (x, name, deep) => { if (!x || typeof x !== 'object' || deep > 3) return; if (Array.isArray(x)) { if (/^(results|organic|organic_results|items|webPages|value|data)$/.test(name) && !x.length) L.push([x, 0]); else if (x.some(link)) L.push([x, (/^(results|organic|organic_results|items|value|data)$/.test(name) ? 1000 : 0) + x.length]); return; } for (const k in x) walk(x[k], k, deep + 1); };
  walk(j, Array.isArray(j) ? 'results' : '', 0); return L.sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ' };
const plain = (s, n) => { s = String(s || '').replace(/<\/?[a-z][^>]*>/gi, '').replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, e) => ENT[e]).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const nameOf = s => KINDS[s.kind]?.name || (() => { try { return new URL(s.url).host; } catch { return 'Search'; } })();

// What the user typed, checked: { kind, url }.
function place({ kind, url }) {
  if (!Object.hasOwn(KINDS, kind)) throw new Error('Unknown search service.'); if (kind !== 'own') return { kind, url: KINDS[kind].url };
  url = String(url || '').trim(); let u; try { u = new URL(url); } catch { throw new Error('That address is not valid.'); }
  if (u.username || u.password || !(u.protocol === 'https:' || (u.protocol === 'http:' && isLocal(url)))) throw new Error('The address must start with https://, unless the search runs on this computer or home network.');
  if (/[{}]|%7b|%7d/i.test(u.host) || !url.includes('{query}')) throw new Error('Put {query} in the address, where the words to search for go.');
  return { kind, url };
}
async function search(at, key, query, { most = 8, get = reach, ms = 15000 } = {}) {
  const K = KINDS[at.kind], name = nameOf(at), bad = m => new Error(`${name} ${m}`);
  if (!key && at.kind !== 'own') throw bad('needs its key again.'); if (/[^\x21-\x7e]/.test(key)) throw bad('refused the key. Check it, or make a new one.');
  const [url, o] = K.ask(at.url, query, most, key); let r, raw;
  // No redirects: the key must only ever reach the address it was given for.
  try { r = await get(url, { redirect: 'error', signal: AbortSignal.timeout(ms), ...o }); raw = await r.text(); } catch { throw bad('could not be reached.'); }
  if (!r.ok) {
    if ([402, 432, 433].includes(r.status) || /not enough credit|out of credit|insufficient|quota|usage.?limit/i.test(raw)) throw bad('has no searches left for now.');
    if (r.status === 429) throw bad('is busy. Try again in a minute.');
    if ([401, 403].includes(r.status) || /token_invalid|(invalid|unauthori[sz]ed).{0,20}(key|token)/i.test(raw)) throw bad('refused the key. Check it, or make a new one.');
    throw bad(`answered with error ${r.status}.`);
  }
  let L; try { L = K.read(JSON.parse(raw)); } catch { /* not what was expected */ } if (!Array.isArray(L)) throw bad('answered, but not with search results.');
  return L.filter(link).slice(0, most).map(x => ({ title: plain(x.title || x.name || link(x), 160), url: link(x), text: plain(x.content || x.snippet || x.description || (Array.isArray(x.highlights) ? x.highlights.join(' … ') : '') || x.text, 500) }));
}
module.exports = { search, place, nameOf, KINDS };
