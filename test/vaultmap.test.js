const test = require('node:test'), assert = require('node:assert/strict'), { vmLayout, vmPath, vmCords } = require('../ui/vaultmap-worker');
const settle = d => { const it = vmLayout(d); for (;;) { const r = it.next(); if (r.done) return r.value; } };
function made(n, m, G = 8) { let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, d = { ids: [], groups: [], weights: [], links: [], prev: null }; for (let i = 0; i < n; i++) { d.ids.push('n' + i); d.groups.push('g' + i % G); d.weights.push(r()); } for (let i = 0; i < m; i++) { const a = r() * n | 0; d.links.push([a, i % 5 ? (a + G * (1 + (r() * 9 | 0))) % n : r() * n | 0, i % 3 ? 'links' : 'contains']); } return d; }
const span = p => { let m = 0; for (const v of p) m = Math.max(m, Math.abs(v)); return m; };

test('the same memory gives the same picture, in any order', () => {
  const d = made(200, 500), a = settle(d), turn = d.ids.map((_, i) => 199 - i), b = settle({ ids: turn.map(i => d.ids[i]), groups: turn.map(i => d.groups[i]), weights: turn.map(i => d.weights[i]), links: d.links.map(l => [199 - l[1], 199 - l[0], l[2]]).reverse(), prev: null });
  assert.ok(a.every(Number.isFinite)); assert.deepEqual([...a.slice(0, 30)], turn.slice(-10).reverse().flatMap((_, i) => [...b.slice((199 - i) * 3, (199 - i) * 3 + 3)]));
});
test('groups stay apart and new points move the others only a little', () => {
  const d = made(300, 700), a = settle(d), mid = g => { const c = [0, 0, 0]; let k = 0; d.groups.forEach((x, i) => { if (x === g) { k++; for (let j = 0; j < 3; j++) c[j] += a[i * 3 + j]; } }); return c.map(v => v / k); };
  const m = [...new Set(d.groups)].map(mid); for (let i = 0; i < m.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(...m[i].map((v, k) => v - m[j][k])) > 3);
  const e = { ...d, ids: [...d.ids, 'x1', 'x2', 'x3'], groups: [...d.groups, 'g1', 'g2', 'new'], weights: [...d.weights, 1, .5, .5], links: [...d.links, [300, 1, 'links'], [301, 2, 'contains'], [302, 3, 'links']], prev: Float32Array.from([...a, ...Array(9).fill(NaN)]) }, b = settle(e);
  let far = 0; for (let i = 0; i < 300; i++) far = Math.max(far, Math.hypot(a[i * 3] - b[i * 3], a[i * 3 + 1] - b[i * 3 + 1], a[i * 3 + 2] - b[i * 3 + 2])); assert.ok(b.every(Number.isFinite)); assert.ok(far < span(a) * .06, `moved ${far} of ${span(a)}`);
});
test('odd memories do not break it: empty, one point, a link to itself, no groups', () => {
  assert.equal(settle({ ids: [], groups: [], weights: [], links: [], prev: null }).length, 0);
  assert.ok(settle({ ids: ['a'], groups: [''], weights: [0], links: [[0, 0, 'links']], prev: null }).every(Number.isFinite));
  assert.ok(settle({ ids: ['a', 'a'], groups: ['', ''], weights: [0, 0], links: [[0, 1, '?']], prev: null }).every(Number.isFinite));
});
test('a way between two points is found, and none where there is none', () => {
  const L = [[0, 1], [1, 2], [2, 3], [0, 4], [4, 3], [5, 6]]; assert.deepEqual(vmPath(7, L, 0, 3), [0, 4, 3]); assert.deepEqual(vmPath(7, L, 0, 6), []); assert.deepEqual(vmPath(7, L, 2, 2), [2]);
});
test('cords tie the groups together without circles', () => {
  const d = made(300, 900), c = vmCords(d.groups, d.weights, d.links), cross = c.filter(i => d.groups[d.links[i][0]] !== d.groups[d.links[i][1]]); assert.equal(cross.length, 7); assert.ok(c.length <= 44); assert.equal(new Set(c).size, c.length);
});
// Measured against a fixed calculation on the same computer at the same moment, so that a busy or hot one slows both and says nothing. On a quiet PC the map takes about 2 seconds.
const cpu = f => { const t = process.threadCpuUsage(); f(); const u = process.threadCpuUsage(t); return (u.user + u.system) / 1000; };
function yard() { const n = 1500, p = Float64Array.from({ length: n * 3 }, (_, i) => Math.sin(i) * 50); let sum = 0; for (let k = 0; k < 100; k++) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const x = p[i * 3] - p[j * 3], y = p[i * 3 + 1] - p[j * 3 + 1], z = p[i * 3 + 2] - p[j * 3 + 2]; sum += 1 / Math.sqrt(x * x + y * y + z * z + 1); } return sum; }
test('the largest memory settles in the time a person waits', () => {
  const d = made(1500, 4000, 16), L = []; yard(); for (let i = 0; i < 3; i++) { const a = cpu(yard), ms = cpu(() => settle(d)), b = cpu(yard); L.push([ms / ((a + b) / 2), ms]); if (L.at(-1)[0] < 5) break; }
  const [times, ms] = L.sort((a, b) => a[0] - b[0])[0]; console.log(`1,500 points settled in ${Math.round(ms)} ms, ${times.toFixed(1)} times the yardstick`); assert.ok(times < 5);
});
