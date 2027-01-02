// Addresses that belong to this computer or the home network.
const net = require('node:net');
function privateIp(ip) {
  ip = ip.toLowerCase().split('%')[0];
  if (net.isIPv6(ip)) { if (ip.startsWith('::ffff:')) { const t = ip.slice(7); if (net.isIPv4(t)) return privateIp(t); const [a, b] = t.split(':').map(x => parseInt(x, 16)); return privateIp(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`); } return ip === '::1' || ip === '::' || /^(f[cd]|fe[89ab])/.test(ip); }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b < 128);
}
// The same for the name in an address, as far as the name alone tells. browser.js also looks up where a name leads.
const near = host => { const h = String(host).toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, ''); return !h.includes('.') && !h.includes(':') || /\.(local|lan|home|internal|localhost)$/.test(h) || (/^[\d.]+$|:/.test(h) && privateIp(h)); };
module.exports = { privateIp, near };
