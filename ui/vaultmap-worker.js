/* Where the points of a memory map go, and the paths between them. Runs as a worker, and as a page script when a worker cannot start. */
const VMREST = { contains: 1, 'asked in': 1, asked: 1.9, cites: 1.9, changed: 2.1, mentions: 2.3, imports: 2.3, links: 2.3 };
const vmHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ h >>> 13) >>> 0; };
// A direction that belongs to a name, so a point starts at the same place every time.
function vmSeed(id) { const h = vmHash(id), z = (h & 1023) / 511.5 - 1, a = (h >>> 10 & 4095) / 4096 * 6.2832, r = Math.sqrt(1 - z * z); return [Math.cos(a) * r, z, Math.sin(a) * r, .35 + (h >>> 22) / 1023 * .65]; }

// Yields positions as they settle. prev holds x, y, z for each node that had a place, NaN for new ones.
function* vmLayout({ ids, groups, weights, links, prev }) {
  const n = ids.length, order = ids.map((_, i) => i).sort((a, b) => ids[a] < ids[b] ? -1 : ids[a] > ids[b] ? 1 : 0), at = new Int32Array(n); order.forEach((o, i) => { at[o] = i; });
  const names = [...new Set(groups)].sort(), gi = new Map(names.map((g, i) => [g, i])), G = names.length, g = new Int32Array(n), size = new Float64Array(G), top = Math.max(1e-6, ...weights);
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), q = new Float64Array(n), fx = new Float64Array(n), fy = new Float64Array(n), fz = new Float64Array(n), old = new Uint8Array(n), hx = new Float64Array(n), hy = new Float64Array(n), hz = new Float64Array(n);
  order.forEach((o, i) => { g[i] = gi.get(groups[o]); size[g[i]]++; q[i] = .75 + 1.1 * Math.sqrt(weights[o] / top); if (prev && !Number.isNaN(prev[o * 3])) { old[i] = 1; hx[i] = prev[o * 3]; hy[i] = prev[o * 3 + 1]; hz[i] = prev[o * 3 + 2]; } });
  const L = links.map(l => at[l[0]] < at[l[1]] ? [at[l[0]], at[l[1]], VMREST[l[2]] || 2.3] : [at[l[1]], at[l[0]], VMREST[l[2]] || 2.3]).filter(l => l[0] !== l[1]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), deg = new Float64Array(n); for (const l of L) { deg[l[0]]++; deg[l[1]]++; }

  // First the groups: bubbles that pack together, closer when they share more links, wider than tall.
  const R = Array.from(size, c => .7 + 1.02 * Math.cbrt(c)), cx = new Float64Array(G), cy = new Float64Array(G), cz = new Float64Array(G), held = new Float64Array(G), between = new Map;
  names.forEach((nm, i) => { const s = vmSeed('g:' + nm), d = 3 + 2.2 * Math.cbrt(n); cx[i] = s[0] * d; cy[i] = s[1] * d * .5; cz[i] = s[2] * d; });
  if (prev) { const k = new Float64Array(G), sx = new Float64Array(G), sy = new Float64Array(G), sz = new Float64Array(G); for (let i = 0; i < n; i++) if (old[i]) { k[g[i]]++; sx[g[i]] += hx[i]; sy[g[i]] += hy[i]; sz[g[i]] += hz[i]; } for (let i = 0; i < G; i++) if (k[i]) { held[i] = 1; cx[i] = sx[i] / k[i]; cy[i] = sy[i] / k[i]; cz[i] = sz[i] / k[i]; } }
  for (const l of L) { const a = Math.min(g[l[0]], g[l[1]]), b = Math.max(g[l[0]], g[l[1]]); if (a !== b) between.set(a * G + b, (between.get(a * G + b) || 0) + 1); }
  for (let it = 0; it < 260 && G > 1; it++) {
    const heat = 1 - it / 260;
    for (const [k, c] of between) { const a = k / G | 0, b = k % G, s = Math.min(.05, .012 * Math.sqrt(c)) * heat; const dx = cx[b] - cx[a], dy = cy[b] - cy[a], dz = cz[b] - cz[a]; if (!held[a]) { cx[a] += dx * s; cy[a] += dy * s; cz[a] += dz * s; } if (!held[b]) { cx[b] -= dx * s; cy[b] -= dy * s; cz[b] -= dz * s; } }
    for (let i = 0; i < G; i++) if (!held[i]) { cx[i] *= .985; cy[i] *= .93; cz[i] *= .985; }
    for (let a = 0; a < G; a++) for (let b = a + 1; b < G; b++) {
      if (held[a] && held[b]) continue;
      const dx = cx[b] - cx[a], dy = (cy[b] - cy[a]) * 1.15, dz = cz[b] - cz[a], d = Math.hypot(dx, dy, dz) || .01, want = (R[a] + R[b]) * 1.2 + 1; if (d >= want) continue;
      const p = (want - d) / d * (held[a] || held[b] ? 1 : .5); if (!held[a]) { cx[a] -= dx * p; cy[a] -= dy * p; cz[a] -= dz * p; } if (!held[b]) { cx[b] += dx * p; cy[b] += dy * p; cz[b] += dz * p; }
    }
  }

  // Then the points inside them.
  for (let i = 0; i < n; i++) { if (old[i]) { x[i] = hx[i]; y[i] = hy[i]; z[i] = hz[i]; continue; } const s = vmSeed(ids[order[i]]), r = R[g[i]] * s[3]; x[i] = cx[g[i]] + s[0] * r; y[i] = cy[g[i]] + s[1] * r; z[i] = cz[g[i]] + s[2] * r; }
  if (prev) { const k = new Float64Array(n), sx = new Float64Array(n), sy = new Float64Array(n), sz = new Float64Array(n); for (const [a, b] of L) for (const [u, v] of [[a, b], [b, a]]) if (!old[u] && old[v]) { k[u]++; sx[u] += x[v]; sy[u] += y[v]; sz[u] += z[v]; } for (let i = 0; i < n; i++) if (k[i]) { const s = vmSeed(ids[order[i]]); x[i] = sx[i] / k[i] + s[0]; y[i] = sy[i] / k[i] + s[1]; z[i] = sz[i] / k[i] + s[2]; } }
  const out = () => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = order[i] * 3; o[k] = x[i]; o[k + 1] = y[i]; o[k + 2] = z[i]; } return o; };
  // shortcut: every pair is compared, about 5 ms a round at 1,500 points. Use a grid if spaces grow past 4,000.
  const rounds = Math.max(24, Math.min(prev ? 50 : 170, Math.round(4e8 / (n * n + 1))));
  for (let it = 0; it < rounds; it++) {
    fx.fill(0); fy.fill(0); fz.fill(0);
    for (let i = 0; i < n; i++) {
      const xi = x[i], yi = y[i], zi = z[i], qi = q[i]; let ax = 0, ay = 0, az = 0;
      for (let j = i + 1; j < n; j++) { const dx = xi - x[j]; if (dx > 5 || dx < -5) continue; const dy = yi - y[j], dz = zi - z[j], d = dx * dx + dy * dy + dz * dz + .02; if (d > 25) continue; const f = qi * q[j] * .42 / (d * Math.sqrt(d)) * (1 - d * .04); ax += dx * f; ay += dy * f; az += dz * f; fx[j] -= dx * f; fy[j] -= dy * f; fz[j] -= dz * f; }
      fx[i] += ax; fy[i] += ay; fz[i] += az;
    }
    for (const [a, b, rest] of L) {
      const dx = x[b] - x[a], dy = y[b] - y[a], dz = z[b] - z[a], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || .01, near = g[a] === g[b], f = (rest === 1 ? .34 : near ? .1 : .012) * (d - rest * (near ? 1 : 2)) / d / (rest === 1 ? 1 : Math.sqrt(Math.min(deg[a], deg[b]))); if (!near && f < 0) continue;
      fx[a] += dx * f; fy[a] += dy * f; fz[a] += dz * f; fx[b] -= dx * f; fy[b] -= dy * f; fz[b] -= dz * f;
    }
    const heat = (prev ? .25 : .9) * (1 - it / rounds) ** 1.4 + .004;
    for (let i = 0; i < n; i++) {
      const k = g[i]; let mx = fx[i] + (cx[k] - x[i]) * .045, my = fy[i] + (cy[k] - y[i]) * .075, mz = fz[i] + (cz[k] - z[i]) * .045;
      if (old[i]) { mx = mx * .12 + (hx[i] - x[i]) * .5; my = my * .12 + (hy[i] - y[i]) * .5; mz = mz * .12 + (hz[i] - z[i]) * .5; }
      const m = Math.sqrt(mx * mx + my * my + mz * mz), s = m > heat ? heat / m : 1; x[i] += mx * s; y[i] += my * s; z[i] += mz * s;
    }
    yield it % 12 === 11 && it < rounds - 6 ? out() : null;
  }
  return out();
}

// The shortest way between two points, as [node, ...]. Busy points cost a little more, so the way says something.
function vmPath(n, links, from, to) {
  if (from === to) return [from];
  const near = Array.from({ length: n }, () => []); for (const [a, b] of links) { near[a].push(b); near[b].push(a); }
  const cost = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1), done = new Uint8Array(n), queue = [from]; cost[from] = 0;
  while (queue.length) {
    let k = 0; for (let i = 1; i < queue.length; i++) if (cost[queue[i]] < cost[queue[k]]) k = i;
    const u = queue.splice(k, 1)[0]; if (u === to) break; if (done[u]) continue; done[u] = 1;
    for (const v of near[u]) { const c = cost[u] + 1 + .12 * Math.log(near[v].length); if (c < cost[v] - 1e-9) { cost[v] = c; via[v] = u; queue.push(v); } }
  }
  if (via[to] < 0) return []; const p = [to]; while (p[0] !== from) p.unshift(via[p[0]]); return p;
}

// The links that carry the most become cords: one for each step of the strongest tree between groups, then the strongest inside each group.
function vmCords(groups, weights, links) {
  const deg = new Float64Array(groups.length); for (const l of links) { deg[l[0]]++; deg[l[1]]++; }
  const force = links.map(l => (weights[l[0]] + .01) * (weights[l[1]] + .01) * Math.log(2 + deg[l[0]]) * Math.log(2 + deg[l[1]]) * (l[2] === 'contains' || l[2] === 'asked in' ? .5 : 1)), order = links.map((_, i) => i).sort((a, b) => force[b] - force[a] || a - b), root = new Map, find = a => { while (root.has(a)) a = root.get(a); return a; }, out = [], used = new Map, pairs = new Set;
  for (const i of order) { const [u, v] = links[i], a = find(groups[u]), b = find(groups[v]); if (a !== b) { root.set(a, b); out.push(i); pairs.add(u < v ? u + ',' + v : v + ',' + u); } }
  const most = links.length < 12 ? 0 : 2; for (const i of order) { const [u, v] = links[i], g = groups[u], k = u < v ? u + ',' + v : v + ',' + u; if (g !== groups[v] || u === v || pairs.has(k) || (used.get(g) || 0) >= most) continue; used.set(g, (used.get(g) || 0) + 1); pairs.add(k); out.push(i); }
  return out.slice(0, 44);
}

if (typeof importScripts === 'function') onmessage = e => { const it = vmLayout(e.data), t0 = performance.now(); let last = t0; for (;;) { const r = it.next(); if (r.done) return postMessage({ job: e.data.job, at: r.value, done: true }); if (r.value && performance.now() - last > 90) { last = performance.now(); postMessage({ job: e.data.job, at: r.value }); } } };
if (typeof module === 'object') module.exports = { vmLayout, vmPath, vmCords, vmHash };
