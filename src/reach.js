// The way out to the internet. Node knows neither the proxy nor the certificates set in Windows, so behind an antivirus that reads
// web traffic, or in a school or office network, it fails where every browser works. Electron's own route uses both, as the browser does.
const { near } = require('./address'), { Readable } = require('node:stream');
const outside = () => { try { const { net, app } = require('electron'); return net?.fetch && app?.isReady() ? net : null; } catch { return null; } }; // plain Node, as in the tests

const WHY = [
  [/CERT|SSL|SELF_SIGNED|UNABLE_TO_(VERIFY|GET)|ALTNAME/, h => `The secure connection to ${h} was not trusted. An antivirus or a school or work network may be reading web traffic. Check the date and time of this computer too.`],
  [/PROXY|TUNNEL/, h => `The proxy set in Windows did not let Plait through to ${h}.`],
  [/NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|DNS/, h => `The address ${h} was not found. An ad blocker, a VPN or this network may block it.`],
  [/INTERNET_DISCONNECTED|NETWORK_CHANGED|ENETUNREACH/, () => 'This computer has no internet connection now.'],
  [/BLOCKED|ACCESS_DENIED/, h => `Something on this computer or network blocks ${h}.`],
  [/TIMED_OUT|TIMEOUT|ETIMEDOUT/i, h => `${h} did not answer in time. The network may be slow, or block it.`],
  [/REFUSED|RESET|CLOSED|ECONN|SOCKET|EMPTY_RESPONSE|ADDRESS_UNREACHABLE/, h => `The connection to ${h} was cut. A firewall, a VPN or this network may block it.`],
];
const codeOf = e => String(e?.cause?.code || e?.cause?.errors?.[0]?.code || e?.message?.match(/ERR_[A-Z0-9_]+/)?.[0] || e?.code || '');
// One plain sentence on what went wrong, with the code for whoever has to help.
function why(e, url) {
  const c = codeOf(e), h = (() => { try { return new URL(url).hostname; } catch { return 'the service'; } })(), x = WHY.find(([r]) => r.test(c)) || (e?.name === 'TimeoutError' && WHY[5]);
  return x ? `${x[1](h)}${c ? ` (${c})` : ''}` : `${h} cannot be reached${c ? ` (${c})` : ''}.`;
}
// Nothing was sent yet when one of these happens, so asking again by the other route cannot do a thing twice.
const UNSENT = /NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|CERT|SELF_SIGNED|UNABLE_TO_|PROXY|TUNNEL|REFUSED|CONNECTION_TIMED_OUT|CONNECT_TIMEOUT|UNREACHABLE|ENETUNREACH/;
// Electron's fetch cannot stop at a redirect, which whoever checks every address needs. Its older request can.
const step = (net, url, o) => new Promise((ok, no) => {
  const r = net.request({ url: String(url), method: o.method || 'GET', headers: { 'user-agent': 'Plait', ...o.headers }, redirect: 'manual', credentials: 'omit', cache: 'no-store' });
  o.signal?.addEventListener('abort', () => { no(o.signal.reason); r.abort(); }, { once: true });
  r.on('redirect', (status, method, to) => { ok(new Response(null, { status, headers: { location: to } })); r.abort(); }).on('error', no);
  r.on('response', m => ok(new Response([204, 205, 304].includes(m.statusCode) || o.method === 'HEAD' ? null : Readable.toWeb(m), { status: m.statusCode, headers: Object.entries(m.headers).flatMap(([k, v]) => [].concat(v).map(x => [k, x])) }))); r.end();
});
// plain: Node first. It gives up on a silent AI after five minutes, which Electron's route never does.
async function reach(url, o = {}, plain) {
  const net = outside(), h = new URL(url).hostname; if (!net || near(h)) return fetch(url, o);
  const ways = [() => o.redirect === 'manual' ? step(net, url, o) : net.fetch(String(url), { cache: 'no-store', ...o, credentials: 'omit', headers: { 'user-agent': 'Plait', ...o.headers } }), () => fetch(url, o)]; if (plain) ways.reverse();
  try { return await ways[0](); }
  catch (e) { if (o.signal?.aborted || !UNSENT.test(codeOf(e))) throw e; try { return await ways[1](); } catch { throw e; } }
}
module.exports = { reach, why };
