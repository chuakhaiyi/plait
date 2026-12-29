/* global esc, ic, AI, when, vmLayout, vmPath, vmCords, vmHash, t, tMsg, locale */
// The memory of a space as a map of linked points in depth, and the same as a list.
// Drawn by hand into a pixel buffer: the app runs without the graphics card, where WebGL keeps several processor cores busy and wide canvas lines take 80 ms.
const { vaultMap, vaultPeek } = (() => {
  const KIND = {
    file: { one: 'file', oneCap: 'File', plural: 'Files', count1: '1 file', countN: '{n} files', show: 'Show files', hide: 'Hide files' },
    part: { one: 'part', oneCap: 'Part', plural: 'Parts', count1: '1 part', countN: '{n} parts', show: 'Show parts', hide: 'Hide parts' },
    symbol: { one: 'name in code', oneCap: 'Name in code', plural: 'Code names', count1: '1 name in code', countN: '{n} names in code', show: 'Show names in code', hide: 'Hide names in code' },
    chat: { one: 'chat', oneCap: 'Chat', plural: 'Chats', count1: '1 chat', countN: '{n} chats', show: 'Show chats', hide: 'Hide chats' },
    note: { one: 'note', oneCap: 'Note', plural: 'Notes', count1: '1 note', countN: '{n} notes', show: 'Show notes', hide: 'Hide notes' },
    source: { one: 'source', oneCap: 'Source', plural: 'Sources', count1: '1 source', countN: '{n} sources', show: 'Show sources', hide: 'Hide sources' },
    passage: { one: 'passage', oneCap: 'Passage', plural: 'Passages', count1: '1 passage', countN: '{n} passages', show: 'Show passages', hide: 'Hide passages' }
  }, KS = Object.keys(KIND);
  const GROUPS = { 'top folder': 'top folder', notes: 'notes', passages: 'passages', conversations: 'conversations', web: 'web' };
  const SAYS = {
    contains: ['Holds', 'Part of', 'Holds the one above', 'Part of the one above'],
    'asked in': ['Holds', 'Asked in', 'Holds the one above', 'Asked in the one above'],
    imports: ['Uses', 'Used by', 'Uses the one above', 'Used by the one above'],
    links: ['Links to', 'Linked from', 'Links to the one above', 'Linked from the one above'],
    mentions: ['Mentions', 'Mentioned in', 'Mentions the one above', 'Mentioned in the one above'],
    changed: ['Changed', 'Changed by', 'Changed the one above', 'Changed by the one above'],
    asked: ['Asked about', 'Asked in', 'Asked about the one above', 'Asked in the one above'],
    cites: ['Cites', 'Cited by', 'Cites the one above', 'Cited by the one above']
  };
  const SHAPE = { file: 'M4.500 2.500h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', part: 'M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', symbol: 'M8 1.800 14.200 8 8 14.200 1.800 8z', chat: 'M8 1.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zm0 3a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z', note: 'M8 2.200 14.500 13h-13z', source: 'M8 1.300l5.900 3.350v6.700L8 14.700l-5.900-3.350v-6.700z', passage: 'M4.500 5h7a3 3 0 0 1 0 6h-7a3 3 0 0 1 0-6z' };
  const BASE = { file: .2, part: .085, symbol: .08, chat: .21, note: .2, source: .21, passage: .11 }, TIMES = [['0', 'Any time'], ['1', 'Today'], ['7', '7 days'], ['30', '30 days']], PATHI = 'M5 19a2 2 0 1 0 0-.010M19 5a2 2 0 1 0 0-.010M7 18.500c6-.5 2-6 5-6.500M13.800 11.400C16 10.500 15 6.500 17 5.300', FIT = 'M4.500 9V6c0-.8.7-1.500 1.500-1.500h3M15 4.500h3c.8 0 1.500.7 1.500 1.500v3M19.500 15v3c0 .8-.7 1.500-1.500 1.500h-3M9 19.500H6c-.8 0-1.500-.7-1.500-1.500v-3';
  const inside = l => l[2] === 'contains' || l[2] === 'asked in', svg = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = n => Number(n || 0).toLocaleString(locale()), size = b => b < 1024 ? t('{n} B', { n: num(b) }) : b < 1048576 ? t('{n} KB', { n: num(Math.round(b / 1024)) }) : t('{n} MB', { n: (b / 1048576).toLocaleString(locale(), { minimumFractionDigits: b < 1e7 ? 1 : 0, maximumFractionDigits: b < 1e7 ? 1 : 0 }) });
  const ais = v => (Array.isArray(v.ref?.ais) ? v.ref.ais : []).filter(a => typeof a === 'string' && Object.hasOwn(AI, a)), hue = v => v.kind === 'chat' && ais(v)[0] ? `var(--${ais(v)[0]})` : `var(--vm-${v.kind})`;
  const glyph = v => `<svg class="vmg" viewBox="0 0 16 16" aria-hidden="true" style="color:${hue(v)}"><path fill-rule="evenodd" d="${SHAPE[v.kind]}"/></svg>`;
  const groupLabel = g => Object.hasOwn(GROUPS, g) ? t(GROUPS[g]) : g, subLabel = v => v.kind === 'note' || v.kind === 'chat' ? tMsg(v.sub) : v.sub;
  const counts = V => { const c = {}; for (const v of V) c[v.kind] = (c[v.kind] || 0) + 1; return c; }, count = (k, n) => t(n === 1 ? KIND[k].count1 : KIND[k].countN, { n: num(n) }), join = L => { if (L.length < 2) return L.join(''); if (typeof Intl !== 'undefined' && Intl.ListFormat) { try { return new Intl.ListFormat(locale(), { style: 'long', type: 'conjunction' }).format(L); } catch {} } return t('{items} and {last}', { items: L.slice(0, -1).join(', '), last: L.at(-1) }); };
  // The data comes from files and chats, so nothing in it is taken for granted. shortcut: at most 3,000 points, the heaviest stay.
  function clean(data) {
    let V = (data?.nodes || []).map((v, i) => ({ v: { ...v, id: String(v.id), kind: Object.hasOwn(KIND, v.kind) ? v.kind : 'part', label: String(v.label || v.id).slice(0, 200), sub: String(v.sub || ''), group: String(v.group ?? ''), weight: Math.max(0, +v.weight || 0), at: +v.at || 0 }, i })); const seen = new Set; V = V.filter(o => !seen.has(o.v.id) && seen.add(o.v.id));
    if (V.length > 3000) V = V.sort((a, b) => b.v.weight - a.v.weight || a.i - b.i).slice(0, 3000); const to = new Map(V.map((o, i) => [o.i, i]));
    return { V: V.map(o => o.v), L: (data?.links || []).map(l => [to.get(l[0]), to.get(l[1]), l[2]]).filter(l => l[0] !== undefined && l[1] !== undefined && l[0] !== l[1]) };
  }

  /* ---------- pixels ---------- */
  function painter(canvas) {
    const X = canvas.getContext('2d', { alpha: false }); let W = 0, H = 0, im, B;
    const mix = (q, rb, g, k) => { const a = q & 0xff00ff, b = q & 0xff00; return (a + (Math.imul(rb - a, k) >> 8)) & 0xff00ff | (b + (Math.imul(g - b, k) >> 8)) & 0xff00 | 0xff000000; };
    const lights = [], stamps = new Map, cut = (s, r, cx, cy, soft, rim) => {
      const R = Math.ceil(r * (s === 6 ? 1.6 : s === 2 || s === 4 ? 1.45 : 1.15) + rim + soft / 2) + 1, d = 2 * R + 1, body = new Uint8Array(d * d), edge = new Uint8Array(d * d), from = new Int16Array(d).fill(d), to = new Int16Array(d).fill(-1);
      for (let v = 0; v < d; v++) for (let u = 0; u < d; u++) {
        const dx = u - R - cx, dy = v - R - cy, ax = Math.abs(dx), ay = Math.abs(dy), m = s === 0 ? (ax ** 4 + ay ** 4) ** .25 * 1.08 : s === 2 ? (ax + ay) * .78 : s === 4 ? Math.max(dy, ax * .866 - dy * .5) * 1.5 : s === 5 ? Math.max(ax * .866 + ay * .5, ay) * 1.04 : s === 6 ? Math.hypot(Math.max(0, ax - r * .8), dy) * 1.7 : Math.hypot(dx, dy);
        const o = (r - m) / soft + .5, i = v * d + u; edge[i] = clamp(o + rim / soft, 0, 1) * 255; body[i] = clamp(o, 0, 1) * (s === 3 && r > 2.2 ? clamp((m - r * .56) / soft + .5, 0, 1) : 1) * 255; if (body[i] || rim && edge[i]) { from[v] = Math.min(from[v], u); to[v] = u; }
      } return { R, body, edge, from, to };
    };
    return {
      X, get w() { return W; }, get h() { return H; },
      fit(w, h) { if (w === W && h === H) return; canvas.width = W = w; canvas.height = H = h; im = new ImageData(w, h); B = new Int32Array(im.data.buffer); },
      clear(c) { B.fill(c | 0xff000000); }, show() { X.putImageData(im, 0, 0); },
      // A thread one pixel wide whose strength runs from s0 to s1 (0 to 256).
      thread(x0, y0, x1, y1, c, s0, s1) {
        let dx = x1 - x0, dy = y1 - y0, t; const steep = Math.abs(dy) > Math.abs(dx); if (steep) { t = x0; x0 = y0; y0 = t; t = x1; x1 = y1; y1 = t; t = dx; dx = dy; dy = t; } if (dx < 0) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; dx = -dx; dy = -dy; t = s0; s0 = s1; s1 = t; } if (dx < .5) return;
        const Z = B, g = dy / dx, U = steep ? H : W, V = (steep ? W : H) - 2, pa = steep ? W : 1, pb = steep ? 1 : W, rb = c & 0xff00ff, gr = c & 0xff00; let a = Math.ceil(x0) | 0, b = Math.floor(x1) | 0; if (a < 0) a = 0; if (b >= U) b = U - 1; if (a > b) return;
        const sg = (s1 - s0) / dx; let s = (s0 + sg * (a - x0)) * 256 | 0, y = clamp(y0 + g * (a - x0), -3e4, 3e4) * 65536 | 0, i = a * pa; const S = sg * 256 | 0, G = g * 65536 | 0;
        if (s0 < 20 && s1 < 20) { for (y += 32768; a <= b; a++, y += G, s += S, i += pa) { const v = y >> 16; if (v >= 0 && v <= V) { const p = i + v * pb, o = Z[p], h = o & 0xff00ff, l = o & 0xff00, k = s >> 8; Z[p] = (h + (Math.imul(rb - h, k) >> 8)) & 0xff00ff | (l + (Math.imul(gr - l, k) >> 8)) & 0xff00 | 0xff000000; } } return; } // too faint for a smooth edge to show
        for (; a <= b; a++, y += G, s += S, i += pa) { const v = y >> 16; if (v < 0 || v > V) continue; const f = y >> 8 & 255, k = s >> 8; let p = i + v * pb; Z[p] = mix(Z[p], rb, gr, k * (256 - f) >> 8); p += pb; Z[p] = mix(Z[p], rb, gr, k * f >> 8); }
      },
      // A strand of any width.
      strand(x0, y0, x1, y1, w, c, k) {
        let dx = x1 - x0, dy = y1 - y0, t; const steep = Math.abs(dy) > Math.abs(dx); if (steep) { t = x0; x0 = y0; y0 = t; t = x1; x1 = y1; y1 = t; t = dx; dx = dy; dy = t; } if (dx < 0) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; dx = -dx; dy = -dy; }
        const Z = B, g = dx ? dy / dx : 0, h = w / 2 * Math.sqrt(1 + g * g), U = steep ? H : W, V = (steep ? W : H) - 1, pa = steep ? W : 1, pb = steep ? 1 : W, rb = c & 0xff00ff, gr = c & 0xff00, b = Math.min(U - 1, Math.floor(x1 + .5)); k |= 0;
        for (let a = Math.max(0, Math.ceil(x0 - .5)); a <= b; a++) { const y = y0 + g * (a - x0), lo = y - h, hi = y + h, e = Math.min(V, Math.ceil(hi)); for (let v = Math.max(0, Math.floor(lo)), p = a * pa + v * pb; v <= e; v++, p += pb) { const o = Math.min(v + .5, hi) - Math.max(v - .5, lo); if (o > 0) Z[p] = mix(Z[p], rb, gr, k * o | 0); } }
      },
      // A soft round light, or a wash of ink.
      glow(x, y, r, c, k) {
        const q = clamp(Math.round(r), 2, 400), Z = B, w = W, rb = c & 0xff00ff, g = c & 0xff00; let t = lights[q]; if (!t) { t = lights[q] = new Uint8Array((q + 1) * (q + 1)); for (let v = 0; v <= q; v++) for (let u = 0; u <= q; u++) t[v * (q + 1) + u] = Math.max(0, 1 - (u * u + v * v) / (q * q)) ** 3 * 255; } x = Math.round(x); y = Math.round(y); k |= 0;
        const y1 = Math.min(H - 1, y + q) | 0, e = q * q * .85; for (let v = Math.max(0, y - q) | 0; v <= y1; v++) { const dy = v < y ? y - v : v - y, half = Math.sqrt(Math.max(0, e - dy * dy)) | 0, x1 = Math.min(w - 1, x + half) | 0, row = dy * (q + 1) | 0; for (let u = Math.max(0, x - half) | 0, p = v * w + u | 0; u <= x1; u++, p++) { const a = Z[p], h = a & 0xff00ff, l = a & 0xff00, m = Math.imul(k, t[row + (u < x ? x - u : u - x)]) + ((u * 7 ^ v * 13) & 7) * 32 >> 8; Z[p] = (h + (Math.imul(rb - h, m) >> 8)) & 0xff00ff | (l + (Math.imul(g - l, m) >> 8)) & 0xff00 | 0xff000000; } }
      },
      // One point: s is its shape, soft the width of its edge, rim the bare strip that lets threads stop short of it.
      // The shapes are cut once for each size and quarter of a pixel, then only stamped.
      point(s, x, y, r, C, k, soft, rim, paper) {
        const rq = Math.min(4095, Math.round(r * (r < 6 ? 8 : 4)) * (r < 6 ? 1 : 2)), ix = Math.floor(x), iy = Math.floor(y), fx = (x - ix) * 4 | 0, fy = (y - iy) * 4 | 0, sq = soft < 1.35 ? 0 : soft < 1.8 ? 1 : 2, id = ((((rq * 8 + s) * 4 + fx) * 4 + fy) * 3 + sq) * 2 + (rim ? 1 : 0); let t = stamps.get(id); if (!t) { if (stamps.size > 9000) stamps.clear(); stamps.set(id, t = cut(s, rq / 8, fx / 4 + .125, fy / 4 + .125, [1, 1.55, 2.1][sq], rim)); }
        const Z = B, w = W, h = H, R = t.R, d = 2 * R + 1, body = t.body, edge = t.edge, n = C.length, prb = paper & 0xff00ff, pg = paper & 0xff00, c0 = C[0]; k |= 0; let rb = c0 & 0xff00ff, g = c0 & 0xff00; const up = r > 4;
        for (let v = 0; v < d; v++) {
          const yy = iy + v - R | 0; if (yy < 0 || yy >= h) continue; const from = Math.max(t.from[v], R - ix) | 0, to = Math.min(t.to[v], w - 1 - ix + R) | 0, top = up && v < R ? (R - v) * 46 / r | 0 : 0;
          for (let u = from, i = v * d + u | 0, p = yy * w + ix + u - R | 0; u <= to; u++, i++, p++) {
            const o = body[i]; let a = Z[p]; if (rim && edge[i]) a = mix(a, prb, pg, k * edge[i] >> 8); if (o) { if (n > 1) { const c = C[Math.floor((Math.atan2(u - R, R - v) / 6.2832 + 1) * n) % n]; rb = c & 0xff00ff; g = c & 0xff00; } a = mix(a, rb, g, k * o >> 8); if (top) a = mix(a, 0xff00ff, 0xff00, top * o >> 8); } Z[p] = a;
          }
        }
      }
    };
  }
  const blend = (a, b, t) => { let r = 0; for (const s of [0, 8, 16]) { const x = a >> s & 255; r |= Math.round(x + ((b >> s & 255) - x) * t) << s; } return r; };

  // Places are kept for each space, so a person finds things where they were.
  const kept = () => { try { return JSON.parse(localStorage.vmap || '{}'); } catch { return {}; } };
  const recall = key => { const m = new Map, a = key && kept()[key]; if (Array.isArray(a)) for (let i = 0; i + 3 < a.length; i += 4) m.set(a[i], [a[i + 1] / 50, a[i + 2] / 50, a[i + 3] / 50]); return m; };
  function keep(key, V, P) { if (!key) return; const all = kept(), a = []; V.forEach((v, i) => a.push(vmHash(v.id), Math.round(P[i * 3] * 50), Math.round(P[i * 3 + 1] * 50), Math.round(P[i * 3 + 2] * 50))); delete all[key]; all[key] = a; for (const k of Object.keys(all).slice(0, -12)) delete all[k]; try { localStorage.vmap = JSON.stringify(all); } catch { /* full: the places are worked out again */ } }

  function vaultMap(el, data, { open, ask, forget, reduced, key } = {}) {
    el.innerHTML = `<div class="vm acc"><div class="vmt"><label class="vms">${ic('find')}<input class="fld" placeholder="${esc(t('Light up a word'))}" aria-label="${esc(t('Find in this memory'))}" autocomplete="off" spellcheck="false"><span class="soft" aria-hidden="true"></span></label><button class="b vmfit" data-v="fit" hidden>${svg(FIT)}${esc(t('Whole map'))}</button><div class="seg3 vmsw" role="group" aria-label="${esc(t('Show as'))}"><button class="b" data-v="map">${esc(t('Map'))}</button><button class="b" data-v="list">${esc(t('List'))}</button></div></div>
      <div class="vmw"><canvas tabindex="0" role="application" aria-label="${esc(t('Memory map. Arrow keys move between points, Enter opens one, plus and minus come closer or move away, Shift with an arrow turns the map. The list shows the same.'))}"></canvas><canvas class="vmlab" aria-hidden="true"></canvas><div class="vml" hidden></div><aside class="vmp" aria-label="${esc(t('Chosen point'))}"></aside><div class="vmn" hidden></div><p class="vmh" role="status"></p></div>
      <div class="vmb"><div class="vmk1" role="group" aria-label="${esc(t('Kinds to show'))}"></div><div class="seg3 vmd" role="group" aria-label="${esc(t('Changed lately'))}">${TIMES.map(tm => `<button class="b" data-t="${tm[0]}">${esc(t(tm[1]))}</button>`).join('')}</div></div><p class="sr" aria-live="polite"></p></div>`;
    const q = s => el.querySelector(s), root = q('.vm'), wrap = q('.vmw'), cv = q('canvas'), cv2 = q('.vmlab'), X2 = cv2.getContext('2d'), box = q('.vms input'), panel = q('.vmp'), list = q('.vml'), live = root.querySelector(':scope>.sr'), hint = q('.vmh'), still = () => !!(reduced?.matches ?? reduced) || matchMedia('(prefers-reduced-motion:reduce)').matches || document.documentElement.classList.contains('still');
    const P = painter(cv), D0 = { t: [0, 0, 0], yaw: .5, pitch: .3, d: 20 }; let wide = 1, tall = 1, posed = 0, V = [], L = [], N = 0, at = new Map, near = [], stats = {}, n = 0; // V, L, N: living points. n also counts the ones still fading.
    let p, tp, em, et, life, sx, sy, sr, sd, sa, wr, kind, cols, gone = [], order, bucket, la, lb, lc, lf, cords = [], cordOf = new Set, G = [], gOf, R = 6, home = [0, 0, 0], atHome = true, cam = { ...D0, t: [0, 0, 0] }, goal = { ...D0, t: [0, 0, 0] };
    let C = {}, dark = false, view = 'map', word = '', since = 0, off = new Set, picked = -1, over = -1, ring = -1, byKey = false, path = [], pathFrom = -1, lit = [], litAi = '', litT = 1, matches = [], shown = 200;
    let raf = 0, was = 0, dead = false, scale = 1, dpr = 1, cw = 0, ch = 0, cost = 0, quiet = 0, drift = 0, job = 0, worker, slow = 0, tags = [], tagAt = 0, fresh = true, first = 0, settled = 0, begun = performance.now(), held = null; const words = new Map, probe = document.createElement('i'); probe.hidden = true; root.append(probe);

    /* ---------- colours ---------- */
    const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); dot.canvas.width = dot.canvas.height = 1;
    const css = v => { probe.style.color = v; return getComputedStyle(probe).color; }, rgb = v => { dot.fillStyle = '#888'; dot.fillStyle = css(v); dot.fillRect(0, 0, 1, 1); const d = dot.getImageData(0, 0, 1, 1).data; return d[0] | d[1] << 8 | d[2] << 16; };
    function paintColours() {
      const g = v => rgb(`var(--${v})`); C = { paper: g('sheet'), ink: g('ink'), soft: g('soft'), accent: g('accent'), ai: {} }; dark = (C.paper & 255) < 128; for (const k of KS) C[k] = g('vm-' + k); for (const a in AI) C.ai[a] = g(a);
      const t = blend(C.soft, C.paper, dark ? .1 : .16); cols = [...V, ...gone.map(o => o.v)].map(v => { const a = ais(v); return v.kind === 'chat' && a.length ? a.slice(0, 3).map(x => C.ai[x]) : [C[v.kind]]; }); lc = L.map(l => blend(blend(cols[l[0]][0], cols[l[1]][0], .5), t, .45)); words.clear();
    }

    /* ---------- the data ---------- */
    function take(d, warm) {
      const old = at, oV = V, on = N, op = p, ol = life, oe = em; ({ V, L } = clean(d)); stats = d?.stats || {}; N = V.length; at = new Map(V.map((v, i) => [v.id, i])); const same = i => i < 0 ? -1 : at.get(oV[i]?.id) ?? -1;
      gone = []; for (let i = 0; i < on; i++) if (!at.has(oV[i].id)) gone.push({ v: oV[i], p: [op[i * 3], op[i * 3 + 1], op[i * 3 + 2]], l: ol[i] }); if (still()) gone = [];
      n = N + gone.length; p = new Float32Array(n * 3); tp = new Float32Array(n * 3).fill(NaN); em = new Float32Array(n).fill(1); et = new Float32Array(n).fill(1); life = new Float32Array(n); sx = new Float32Array(n); sy = new Float32Array(n); sr = new Float32Array(n); sd = new Float32Array(n); sa = new Float32Array(n); wr = new Float32Array(n); kind = new Uint8Array(n); order = new Int32Array(n); bucket = new Int32Array(n);
      const top = Math.max(1e-6, ...V.map(v => v.weight)), spots = warm ? new Map : recall(key); let news = 0;
      V.forEach((v, i) => { const o = old.get(v.id), s = o === undefined ? spots.get(vmHash(v.id)) : null; kind[i] = KS.indexOf(v.kind); v.w = Math.sqrt(v.weight / top); wr[i] = BASE[v.kind] * (.55 + 1.15 * v.w); if (o !== undefined && !Number.isNaN(op[o * 3])) { for (let k = 0; k < 3; k++) p[i * 3 + k] = tp[i * 3 + k] = op[o * 3 + k]; life[i] = ol[o]; em[i] = oe[o]; } else if (s) for (let k = 0; k < 3; k++) p[i * 3 + k] = tp[i * 3 + k] = s[k]; else news++; });
      gone.forEach((o, j) => { const i = N + j; kind[i] = KS.indexOf(o.v.kind); wr[i] = BASE[o.v.kind] * (.55 + 1.15 * (o.v.w || 0)); for (let k = 0; k < 3; k++) p[i * 3 + k] = tp[i * 3 + k] = o.p[k]; life[i] = o.l; });
      const pull = l => (inside(l) ? 1 : 0) + (V[l[0]].w + .1) * (V[l[1]].w + .1); L = L.map((l, i) => [pull(l), i, l]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(o => o[2]); // the strongest first, so a full map can leave out the faintest
      near = V.map(() => []); L.forEach((l, i) => { near[l[0]].push([l[1], i, 0]); near[l[1]].push([l[0], i, 1]); });
      la = Int32Array.from(L, l => l[0]); lb = Int32Array.from(L, l => l[1]); const names = [...new Set(V.map(v => v.group))].sort(), gi = new Map(names.map((g, i) => [g, i])); gOf = Int32Array.from(V, v => gi.get(v.group)); G = names.map(name => ({ name, n: 0, x: 0, y: 0, z: 0, r: 0, sx: 0, sy: 0, k: 0 })); for (const g of gOf) G[g].n++; G.forEach((g, i) => { const c = {}; V.forEach((v, j) => { if (gOf[j] === i) c[v.kind] = (c[v.kind] || 0) + v.w; }); g.kind = KS.reduce((a, b) => (c[b] || 0) > (c[a] || 0) ? b : a); });
      cords = vmCords(V.map(v => v.group), V.map(v => v.w), L); cordOf = new Set(cords); lf = Float32Array.from(L, (l, i) => (inside(l) ? 1.25 : 1) * (gOf[l[0]] === gOf[l[1]] ? 1 : .8) * (cordOf.has(i) ? 0 : 1));
      picked = same(picked); over = -1; ring = same(ring); path = path.map(same); if (path.includes(-1)) path = []; pathFrom = same(pathFrom); lit = lit.map(same).filter(i => i >= 0); tags = [];
      paintColours(); const all = news === 0; if (all) placed(tp.slice(0, N * 3), true); else settle(news === N ? null : tp.slice(0, N * 3)); // nothing moves when every point has its place
      chrome(); mood(); kick();
    }
    const input = prev => ({ job, ids: V.map(v => v.id), groups: V.map(v => v.group), weights: V.map(v => v.weight), links: L, prev });
    function settle(prev) {
      job++; clearTimeout(slow); const mine = input(prev), slices = () => { const it = vmLayout(mine), go = () => { if (dead || mine.job !== job) return; const t = performance.now(); let r; do { r = it.next(); if (r.value) placed(r.value, r.done); } while (!r.done && performance.now() - t < 7); if (!r.done) slow = setTimeout(go, 9); }; go(); };
      if (N < 60 || worker === null) return slices();
      try { if (!worker) { worker = new Worker(new URL('vaultmap-worker.js', document.querySelector('script[src$="vaultmap.js"]')?.src || document.baseURI)); } worker.onmessage = e => { if (!dead && e.data.job === job) placed(e.data.at, e.data.done); }; worker.onerror = () => { worker = null; if (!dead) slices(); }; worker.postMessage(mine); } catch { worker = null; slices(); }
    }
    function placed(a, done) {
      for (const g of G) g.x = g.y = g.z = g.r = 0; for (let i = 0; i < N; i++) { const g = G[gOf[i]]; g.x += a[i * 3] / g.n; g.y += a[i * 3 + 1] / g.n; g.z += a[i * 3 + 2] / g.n; }
      for (let i = 0; i < N; i++) { const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2], g = G[gOf[i]]; g.r += Math.hypot(x - g.x, y - g.y, z - g.z) * 1.45 / g.n; if (Number.isNaN(p[i * 3]) || !life[i]) { const f = still() || !Number.isNaN(tp[i * 3]) ? 1 : .55; p[i * 3] = g.x + (x - g.x) * f; p[i * 3 + 1] = g.y + (y - g.y) * f; p[i * 3 + 2] = g.z + (z - g.z) * f; } }
      tp.set(a); const most = (f, q) => { const L1 = Float32Array.from({ length: N }, (_, i) => f(i)).sort(); return L1[Math.min(N - 1, Math.floor(N * q))] || 0; }; home = [0, 1, 2].map(k => (most(i => a[i * 3 + k], .02) + most(i => a[i * 3 + k], .98)) / 2); wide = Math.max(2.4, most(i => Math.hypot(a[i * 3] - home[0], a[i * 3 + 2] - home[2]), .985)); tall = Math.max(1, most(i => Math.abs(a[i * 3 + 1] - home[1]), .985)); R = Math.max(1.9, wide);
      if (atHome) {
        if (posed < 2) { let best = -1; for (let k = 0; k < 24; k++) { const w = D0.yaw + k * .2618, c = Math.cos(w), s = Math.sin(w), m = G.reduce((o, g) => o + g.n * (g.x * c - g.z * s), 0) / N, v = G.reduce((o, g) => o + g.n * (g.x * c - g.z * s - m) ** 2, 0); if (v > best * 1.02) { best = v; goal.yaw = w; } } goal.yaw = Math.atan2(Math.sin(goal.yaw), Math.cos(goal.yaw)); posed = done ? 2 : 1; } // it opens from the side where the groups stand widest apart
        goal.d = far(); const c = Math.cos(goal.yaw), s = Math.sin(goal.yaw), e = Math.cos(goal.pitch), h = Math.sin(goal.pitch); for (let k = 0; k < 3; k++) { const [u0, v0] = [[], []]; for (let i = 0; i < N; i++) { const x = a[i * 3] - home[0], y = a[i * 3 + 1] - home[1], z = a[i * 3 + 2] - home[2], w = x * s + z * c, q = goal.d / (goal.d + y * h + w * e); u0.push((x * c - z * s) * q); v0.push((y * e - w * h) * q); } const mid = L1 => { L1.sort((x, y) => x - y); return (L1[Math.floor(N * .02)] + L1[Math.ceil((N - 1) * .98)]) / 2; }, u = mid(u0), v = mid(v0); home = [home[0] + u * c - v * h * s, home[1] + v * e, home[2] - u * s - v * h * c]; } // and in the middle of the page
        goal.t = [...home];
      } if (fresh) { cam.t = [...home]; cam.yaw = goal.yaw - (still() ? 0 : .35); cam.pitch = goal.pitch; cam.d = goal.d * (still() ? 1 : 1.16); fresh = false; } if (still()) p.set(a); if (done) { keep(key, V, a); settled ||= performance.now() - begun; } first ||= performance.now() - begun; kick();
    }

    /* ---------- what stands out ---------- */
    const has = v => { const s = `${v.label} ${v.sub} ${subLabel(v)} ${v.group} ${groupLabel(v.group)}`.toLowerCase(); return word.split(/\s+/).every(w => s.includes(w)); }, passes = i => !off.has(V[i].kind);
    function mood() {
      let only = null; const both = new Set; matches = []; if (word || since) { const from = since ? since === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - since * 864e5 : 0; for (let i = 0; i < N; i++) if (passes(i) && (!since || V[i].at >= from) && (!word || has(V[i]))) matches.push(i); only = new Set(matches); }
      if (path.length > 1) path.forEach(i => both.add(i)); else if (picked >= 0) { both.add(picked); for (const [i] of near[picked]) both.add(i); } else if (lit.length && !only) lit.forEach(i => both.add(i));
      const set = both.size ? both : only, low = both.size ? lit.length && picked < 0 && !path.length ? .4 : .2 : .16; for (let i = 0; i < N; i++) et[i] = !passes(i) ? 0 : !set || set.has(i) || lit.includes(i) ? 1 : low;
      if (still()) for (let i = 0; i < N; i++) em[i] = et[i]; q('.vms span').textContent = word ? num(matches.length) : ''; status(); tagAt = 0; if (view === 'list') rows(); kick();
    }

    /* ---------- drawing ---------- */
    const say = (text, big, on) => { const id = (big ? 1 : on ? 2 : 0) + text; let t = words.get(id); if (t) return t; if (words.size > 500) words.clear(); const c = document.createElement('canvas'), x = c.getContext('2d'), s = dpr, f = `${big ? 640 : on ? 620 : 500} ${(big ? 15.5 : 12.5) * s}px "Segoe UI Variable ${big ? 'Display' : 'Text'}","Segoe UI",system-ui,sans-serif`; x.font = f; const short = text.length > (big ? 26 : 34) ? text.slice(0, big ? 25 : 33) + '…' : text; c.width = Math.ceil(x.measureText(short).width + 10 * s); c.height = Math.ceil((big ? 26 : 21) * s); x.font = f; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 4.5 * s; x.globalAlpha = .82; x.strokeStyle = css('var(--sheet)'); x.strokeText(short, 5 * s, c.height / 2); x.globalAlpha = 1; x.fillStyle = css(big ? 'color-mix(in oklch,var(--ink) 80%,var(--soft))' : on ? 'var(--ink)' : 'color-mix(in oklch,var(--ink) 74%,var(--soft))'); x.fillText(short, 5 * s, c.height / 2); words.set(id, c); return c; };
    function draw(now) {
      const W = Math.max(1, Math.round(cw * scale)), H = Math.max(1, Math.round(ch * scale)); P.fit(W, H); P.clear(C.paper);
      const [tx, ty, tz] = cam.t, a = Math.cos(cam.yaw), b = Math.sin(cam.yaw), c = Math.cos(cam.pitch), s = Math.sin(cam.pitch), F = Math.min(cw / 1.28, ch * 1.02) * 1.16 * scale, mx = W / 2 - (panel.classList.contains('on') && cw > 760 ? 150 * scale : 0), my = H / 2 - (panel.classList.contains('on') && cw <= 760 ? panel.offsetHeight / 2 * scale : 0), zoom = 5.2 * scale * (F / scale / cam.d / 30) ** .5 * Math.min(1, (600 / N) ** .16), back = Math.max(R, 3);
      const put = (x, y, z) => { x -= tx; y -= ty; z -= tz; const u = x * a - z * b, w = x * b + z * a, d = y * s + w * c; return [u, y * c - w * s, d, F / Math.max(.05, cam.d + d)]; };
      for (let i = 0; i < n; i++) {
        const x = p[i * 3] - tx, y = p[i * 3 + 1] - ty, z = p[i * 3 + 2] - tz, u = x * a - z * b, w = x * b + z * a, d = y * s + w * c, e = cam.d + d, k = F / Math.max(.05, e); sx[i] = mx + u * k; sy[i] = my + (y * c - w * s) * k; sd[i] = d;
        const fog = clamp(.62 - .46 * d / back, .16, 1), close = clamp((e / cam.d - .12) * 5, 0, 1); sa[i] = Number.isNaN(x) ? 0 : fog * close * Math.min(1, em[i] * 1.6 + .04 * (em[i] > 0 ? 1 : 0)) * (life[i] < 1 ? life[i] : 1); sr[i] = wr[i] * zoom * 5.4 * (cam.d / Math.max(cam.d * .3, e)) * (.55 + .45 * em[i]) * life[i] * (i === over ? 1.18 : 1);
      }
      for (const g of G) { const o = put(g.x, g.y, g.z); g.sx = mx + o[0] * o[3]; g.sy = my + o[1] * o[3]; g.k = o[3]; g.d = o[2]; }
      if (N < 700 && G.length > 1) for (const g of G) if (g.n > 2) { const k = clamp(.8 - .5 * g.d / back, .2, 1) * (picked >= 0 || path.length || lit.length || word || since ? .5 : 1); P.glow(g.sx, g.sy, Math.min(330 * scale, g.r * g.k * 1.5), C[g.kind], (dark ? 26 : 20) * k); } // a breath of colour behind each group
      // Threads. Those between groups gather on the way, and long ones thin out in the middle, so the picture stays open.
      const thin = Math.min(1, (900 / clamp(L.length, 1, 2400)) ** .32) * (dark ? 118 : 112), focus = picked >= 0 || path.length > 1, lone = over >= 0 ? over : picked;
      const bend = i => { const u = la[i], v = lb[i], gu = G[gOf[u]], gv = G[gOf[v]], hx = (sx[u] + sx[v]) / 2, hy = (sy[u] + sy[v]) / 2, k = gu === gv ? .16 : .5; bx = hx * (1 - k) + (gu.sx + gv.sx) * k / 2; by = hy * (1 - k) + (gu.sy + gv.sy) * k / 2; }; let bx = 0, by = 0;
      const line = (i, step) => { const u = la[i], v = lb[i], len = Math.hypot(sx[u] - sx[v], sy[u] - sy[v]), o = [sx[u], sy[u]]; if (len > 6000) return o; bend(i); for (let j = 1, m = clamp(Math.ceil(len / step), 6, 90); j <= m; j++) { const t = j / m, e = 1 - t; o.push(e * e * sx[u] + 2 * e * t * bx + t * t * sx[v], e * e * sy[u] + 2 * e * t * by + t * t * sy[v]); } return o; };
      const few = L.length < 60 ? .6 : 0, short = 46 * scale, long = 170 * scale, room = 2000 * Math.max(1, far() / cam.d) ** 1.5, last = Math.min(L.length, room * 1.2); for (let i = 0; i < last; i++) {
        const u = la[i], v = lb[i], al = sa[u] * sa[v] * lf[i] * thin * (i > room ? 1 - (i - room) / room / .2 : 1); if (al < 6 || u === lone || v === lone) continue; const x0 = sx[u], y0 = sy[u], x1 = sx[v], y1 = sy[v]; if (x0 < 0 && x1 < 0 || y0 < 0 && y1 < 0 || x0 > W && x1 > W || y0 > H && y1 > H) continue;
        const len = Math.abs(x1 - x0) + Math.abs(y1 - y0); if (len < short) { P.thread(x0, y0, x1, y1, lc[i], al, al); continue; }
        bend(i); const mid = al * clamp(64 * scale / len - .08, few, 1), seg = len > long ? 6 : 4; let px = x0, py = y0, pa = al; for (let j = 1; j <= seg; j++) { const t = j / seg, e = 1 - t, qx = e * e * x0 + 2 * e * t * bx + t * t * x1, qy = e * e * y0 + 2 * e * t * by + t * t * y1, qa = mid + (al - mid) * (2 * t - 1) * (2 * t - 1); if (pa > 4 || qa > 4) P.thread(px, py, qx, qy, lc[i], pa, qa); px = qx; py = qy; pa = qa; }
      }
      // The strongest links are cords: three strands that pass over and under each other.
      const lx = [0, 0, 0], ly = [0, 0, 0], ph = [0, 0, 0], plait = (xy, tint, w, amp, al, turn, upto = 1) => {
        const m = xy.length / 2 - 1, e = Math.ceil(m * upto), T = tint.length; let run = 0; lx.fill(xy[0]); ly.fill(xy[1]);
        for (let j = 1; j <= e; j++) {
          const x1 = xy[j * 2], y1 = xy[j * 2 + 1], dx = x1 - xy[j * 2 - 2], dy = y1 - xy[j * 2 - 1], l = Math.hypot(dx, dy) || 1, tap = amp * Math.min(1, Math.sin(Math.PI * j / m) * 2.6) / l; run += l / turn; for (let h = 0; h < T; h++) { const f = run + h * 6.2832 / T; ph[h] = T > 2 ? Math.sin(2 * f) : Math.cos(f); }
          for (let k = 0, left = (1 << T) - 1; k < T; k++) { let h = -1; for (let o = 0; o < T; o++) if (left >> o & 1 && (h < 0 || ph[o] < ph[h])) h = o; left ^= 1 << h; const o = Math.sin(run + h * 6.2832 / T) * tap, x = x1 - dy * o, y = y1 + dx * o; if (k) P.strand(lx[h], ly[h], x, y, w + 1.6 * scale, C.paper, al * .85); P.strand(lx[h], ly[h], x, y, w, tint[h], al); lx[h] = x; ly[h] = y; }
        } return [lx[0], ly[0]];
      };
      const unit = clamp(zoom / scale / 5.2, .75, 1.7) * scale;
      for (const i of cords) { const u = la[i], v = lb[i], al = Math.sqrt(sa[u] * sa[v]) * (focus && u !== lone && v !== lone ? .4 : 1) * 215; if (al < 6) continue; const k = clamp(1 - (sd[u] + sd[v]) / 2 / back * .45, .6, 1.5); const w = unit * k, two = w < scale * 1.05; plait(line(i, 6 * unit), two ? [cols[u][0], blend(cols[v].at(-1), C.soft, .4)] : [cols[u][0], blend(C.soft, C.paper, .2), cols[v].at(-1)], (two ? 1.7 : 1.9) * w, (two ? 2.1 : 3.1) * w, al, 8.5 * w); }
      if (lone >= 0) for (const [o, i] of near[lone]) { if (sa[o] < .02) continue; const al = (over >= 0 && over !== picked ? 150 : 200) * Math.min(1, sa[o] * 1.6); if (!cordOf.has(i)) { const xy = line(i, 16 * scale); for (let j = 2; j < xy.length; j += 2) P.strand(xy[j - 2], xy[j - 1], xy[j], xy[j + 1], 1.25 * scale, cols[o][0], al); } }
      if (path.length > 1) for (let j = 1; j < path.length; j++) { const e = near[path[j - 1]].find(x => x[0] === path[j]); if (e) { plait(line(e[1], 5 * unit), [C.accent, blend(C.accent, C.ink, .45)], 2.4 * unit, 3 * unit, 245, 8 * unit); } }
      const tint = C.ai[litAi] ?? C.accent; if (lit.length > 1) for (let j = 1; j < lit.length; j++) { const f = clamp(litT * (lit.length - 1) - j + 1, 0, 1); if (!f || !sa[lit[j]] || !sa[lit[j - 1]]) continue; const u = lit[j - 1], v = lit[j], dx = sx[v] - sx[u], dy = sy[v] - sy[u], len = Math.hypot(dx, dy); if (len > 6000) continue; const bow = (j % 2 ? .16 : -.16), m = clamp(Math.ceil(len / 6 / unit), 8, 120), xy = []; for (let h = 0; h <= m; h++) { const t = h / m, o = 4 * t * (1 - t) * bow; xy.push(sx[u] + dx * t - dy * o, sy[u] + dy * t + dx * o); } if (dark) for (let h = 0; h < m * f; h += 3) P.glow(xy[h * 2], xy[h * 2 + 1], 11 * unit, tint, 26); const end = plait(xy, [tint, blend(tint, dark ? 0xffffff : C.ink, .3)], 2 * unit, 2.6 * unit, 235, 7.5 * unit, f); if (f < 1) P.glow(end[0], end[1], 15 * unit, tint, 220); }
      // Points, far ones first, in 256 steps of depth.
      const heap = new Int32Array(257); let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (sd[i] < lo) lo = sd[i]; if (sd[i] > hi) hi = sd[i]; } const step = 255 / (hi - lo || 1); for (let i = 0; i < n; i++) { bucket[i] = (hi - sd[i]) * step | 0; heap[bucket[i] + 1]++; } for (let i = 0; i < 256; i++) heap[i + 1] += heap[i]; for (let i = 0; i < n; i++) order[heap[bucket[i]]++] = i;
      for (let j = 0; j < n; j++) {
        const i = order[j], r = sr[i], al = sa[i]; if (al < .012 || r < .2) continue; const x = sx[i], y = sy[i]; if (x < -r * 4 || y < -r * 4 || x > W + r * 4 || y > H + r * 4) continue; const on = lit.indexOf(i), g = on >= 0 ? clamp(litT * Math.max(1, lit.length - 1) - on + 1, 0, 1) : 0;
        if (g) P.glow(x, y, (r + 9 * scale) * 2.6, tint, (dark ? 150 : 84) * g); else if (r > 3.4 * scale && al > .2) P.glow(x, y, r * (dark ? 3 : 2.3), cols[i][0], al * (dark ? 84 : 40) * (word || since ? et[i] === 1 ? 1.7 : .3 : 1));
        P.point(kind[i], x, y, Math.max(r, .8 * scale), cols[i], Math.min(256, al * 292), (1 + clamp(sd[i] / back, 0, 1) * 1.1) * scale, r > 2.4 * scale ? 1.5 * scale : 0, C.paper);
        if (g || i === picked || byKey && i === ring || i === path[0] || i === path.at(-1) || i === pathFrom) { const o = r * 1.3 + 5.5 * scale, col = g ? tint : C.accent, m = 44, w = 1.5 * scale; for (const f of [0, Math.PI]) for (let h = 0; h < m; h++) { const t0 = h / m * 6.2832, t1 = (h + 1) / m * 6.2832, r0 = o + Math.sin(t0 * 7 + f) * 1.7 * scale, r1 = o + Math.sin(t1 * 7 + f) * 1.7 * scale; P.strand(x + Math.cos(t0) * r0, y + Math.sin(t0) * r0, x + Math.cos(t1) * r1, y + Math.sin(t1) * r1, w, f ? blend(col, C.soft, .45) : col, 235 * (g || 1)); } }
      }
      P.show(); return tag(now, W, H);
    }
    // Names. The choice is made a few times a second and fades, so nothing flickers; what is already named keeps its name first.
    // Drawn on the full-resolution overlay canvas so text stays sharp while the map lowers resolution; projected coordinates convert from scale px to dpr px.
    function tag(now, W, H) {
      const dw = cv2.width, dh = cv2.height, rx = dw / W, ry = dh / H, ks = dpr / scale, s = dpr, spot = t => { if (t.g) { const g = t.g; return [g.sx * rx - t.c.width / 2, g.sy * ry - Math.min(g.r * .7, 8) * g.k * ks - t.c.height * (1 + [0, 1.1, -1.1, 2.2, -2.2][t.side || 0])]; } const i = t.i, x = sx[i] * rx, y = sy[i] * ry, o = sr[i] * ks * 1.15 + 3 * s; if (t.side > 1) return [x - t.c.width / 2, t.side > 2 ? y - o - t.c.height : y + o]; return [t.side ? x - o - t.c.width : x + o, y - t.c.height / 2]; };
      if (!tagAt || now - tagAt > 170 || !raf) {
        tagAt = now; const large = order.filter(i => i < N && sr[i] > 5.5 * scale && sa[i] > .2), had = new Map(tags.map(t => [t.id, t])), boxes = [], next = [], try1 = (id, i, g, text, big, on) => { const t = had.get(id) || { id, i, g, a: 0 }; t.c = say(text, big, on); t.i = i; t.g = g; t.on = on; const w = t.c.width, h = t.c.height, pad = 2 * s, free = (side, near1) => { t.side = side; const [x, y] = spot(t); if (x < 0 || y < 0 || x + w > dw || y + h > dh) return false; for (const b of boxes) if (x < b[2] + pad && x + w + pad > b[0] && y < b[3] && y + h > b[1]) return false; if (near1) for (const j of large) { if (j === i) continue; const jx = sx[j] * rx, jy = sy[j] * ry, jr = sr[j] * ks; if (jx > x - jr && jx < x + w + jr && jy > y - jr && jy < y + h + jr) return false; } boxes.push([x, y, x + w, y + h]); return true; }, side = t.side || 0; const ways = g ? [side, 0, 1, 2, 3, 4] : [side, 0, 1, 2, 3]; if (ways.some(k => free(k, true)) || !g && ways.some(k => free(k))) { t.want = 1; next.push(t); } else t.side = side; }; // right of its point, or another side when that is taken
        for (const t of tags) t.want = 0; const must = new Set([over, picked, byKey ? ring : -1, ...path, ...lit].filter(i => i >= 0 && sa[i] > .05)); for (const i of must) try1(V[i].id, i, null, V[i].label, false, true);
        const calm = !(picked >= 0 || path.length || word || since || lit.length); if (calm && G.length > 1) for (const g of [...G].sort((x, y) => y.n - x.n)) if (g.name && g.n > 1 && g.d < R * .55) try1('g:' + g.name, 0, g, groupLabel(g.name).split(/[\\/]/).filter(Boolean).slice(-2).join(' / '), true);
        const many = Math.min(30, cw * ch / 26000), hot = picked >= 0 ? new Set(near[picked].map(x => x[0])) : null, L1 = []; for (let i = 0; i < N; i++) if (sa[i] > .3 && em[i] > .6 && !must.has(i) && sx[i] > 0 && sx[i] < W && sy[i] > 0 && sy[i] < H) L1.push([i, (V[i].w + .12) * sa[i] * Math.sqrt(sr[i]) * (had.get(V[i].id)?.want === undefined ? 1 : 1.35) * (hot?.has(i) ? 3 : 1)]); L1.sort((x, y) => y[1] - x[1] || x[0] - y[0]);
        for (const [i] of L1.slice(0, 130)) { if (next.length >= many + must.size) break; try1(V[i].id, i, null, V[i].label, false, false); } tags = [...tags.filter(t => !t.want && t.a > .03 && !still()), ...next];
      }
      X2.clearRect(0, 0, dw, dh); let moving = false; for (const t of tags) { t.a += ((t.want ? 1 : 0) - t.a) * (still() ? 1 : t.want ? .13 : .42); if (Math.abs((t.want ? 1 : 0) - t.a) > .02) moving = true; else t.a = t.want ? 1 : 0; const [x, y] = spot(t), al = t.a * (t.g ? clamp(.75 - .5 * t.g.d / R, .25, 1) : t.on ? 1 : clamp(sa[t.i] * 1.7, 0, 1)); if (al < .02) continue; X2.globalAlpha = al; X2.drawImage(t.c, Math.round(x), Math.round(y)); } X2.globalAlpha = 1; return moving;
    }

    /* ---------- time ---------- */
    // Frames are drawn only while something moves. The slow drift is rested after a while, so an open map costs nothing.
    const kick = () => { if (!raf && !dead && view === 'map' && N + gone.length) { was = 0; raf = requestAnimationFrame(frame); } }, act = () => { drift = 0; quiet = performance.now(); clearTimeout(act.t); if (!still()) act.t = setTimeout(rest, 5000); }, rest = () => { if (dead || document.hidden || still() || picked >= 0 || path.length || over >= 0 || held || view !== 'map') return; drift = performance.now(); kick(); };
    function frame(now) {
      if (dead) return; if (!root.isConnected) return stop(); if (document.hidden) { raf = 0; return; }
      if ((devicePixelRatio || 1) !== dpr) fitBox(); if (!cw) { raf = 0; return; }
      const dt = was ? Math.min(60, now - was) : 16, gap = now - drift, drifting = drift && gap < 20000 ? Math.min(1, gap / 1500, (20000 - gap) / 2500) : 0; if (drift && !drifting && gap > 1) drift = 0;
      const calm = still(), e = calm ? 1 : 1 - Math.exp(-dt / 150), slowE = calm ? 1 : 1 - Math.exp(-dt / 260); let moving = !!drifting;
      if (drifting && was && dt < 30) { raf = requestAnimationFrame(frame); return; } // half the frames are enough for a slow turn
      was = now; const want = drifting ? dpr : Math.min(dpr, slowest); if (want !== scale) scale = want; if (drifting) goal.yaw += dt * 5.500e-5 * drifting;
      for (const k of ['yaw', 'pitch', 'd']) { const d = goal[k] - cam[k]; cam[k] += d * e; if (Math.abs(d) > (k === 'd' ? goal.d * .0012 : .0012)) moving = true; else if (!drifting) cam[k] = goal[k]; } for (let k = 0; k < 3; k++) { const d = goal.t[k] - cam.t[k]; cam.t[k] += d * e; if (Math.abs(d) > .004) moving = true; else cam.t[k] = goal.t[k]; }
      for (let i = 0; i < n * 3; i++) { const d = tp[i] - p[i]; if (d > .006 || d < -.006) { p[i] += d * slowE; moving = true; } else if (d) p[i] = tp[i]; }
      for (let i = 0; i < n; i++) { const w = i < N && !Number.isNaN(tp[i * 3]) ? 1 : 0, d = w - life[i], m = et[i] - em[i]; if (d > .004 || d < -.004) { life[i] += d * slowE; moving = true; } else life[i] = w; if (m > .004 || m < -.004) { em[i] += m * e; moving = true; } else em[i] = et[i]; }
      if (litT < 1) { litT = calm ? 1 : Math.min(1, litT + dt / (500 + 350 * lit.length)); moving = true; }
      if (gone.length && !life.subarray(N).some(Boolean)) { gone = []; n = N; }
      const t0 = performance.now(); if (draw(now)) moving = true; if (!drifting && ++warm > 25) { cost = cost * .9 + (performance.now() - t0) * .1; if (cost > 12 && scale > .7) { slowest = scale > 1 ? 1 : scale - .15; scale = slowest; cost = 7; warm = 0; } }
      if (moving) raf = requestAnimationFrame(frame); else { raf = 0; if (scale !== dpr) scale = dpr; tagAt = 0; draw(now); } // at rest it is drawn once more, sharp
    }
    let slowest = 9, warm = 0; const fitBox = () => { const r = wrap.getBoundingClientRect(), nw = Math.round(r.width), nh = Math.round(r.height), nd = devicePixelRatio || 1; if (nw === cw && nh === ch && nd === dpr) return; if (nd !== dpr) { words.clear(); tags = []; tagAt = 0; } cw = nw; ch = nh; dpr = nd; scale = dpr; cv2.width = Math.max(1, Math.round(cw * dpr)); cv2.height = Math.max(1, Math.round(ch * dpr)); if (cw && ch) { if (atHome) goal.d = far(); act(); kick(); } };

    /* ---------- moving about ---------- */
    const went = far => { atHome = !!far; q('.vmfit').hidden = view !== 'map' || atHome; act(); kick(); };
    // How far away the whole map fits, whichever way it is turned.
    const far = () => { const w = cw || 1200, h = ch || 560, f = Math.min(w / 1.28, h * 1.02) * 1.16; return Math.max(f * wide / (.5 * w), f * (tall * .95 + wide * .2) / (.48 * h)) + wide * .42; };
    const fit = () => { goal.t = [...home]; goal.d = far(); goal.pitch = D0.pitch; went(true); };
    function fly(L1, room = 0) { const I = L1.filter(i => !Number.isNaN(tp[i * 3])); if (!I.length) return; const c = [0, 1, 2].map(k => I.reduce((s, i) => s + tp[i * 3 + k], 0) / I.length), r = Math.max(...I.map(i => Math.hypot(tp[i * 3] - c[0], tp[i * 3 + 1] - c[1], tp[i * 3 + 2] - c[2]))); goal.t = I.length > 1 ? c : [tp[I[0] * 3], tp[I[0] * 3 + 1], tp[I[0] * 3 + 2]]; goal.d = clamp(Math.max(r * (cw > 760 ? 2.9 : 5), room * 2.7, 6.5), 2, far()); went(); }
    const zoomTo = (f, x = cw / 2, y = ch / 2) => { const d = clamp(goal.d * f, 1.6, R * 4), k = goal.d / (Math.min(cw / 1.28, ch * 1.02) * 1.16), m = 1 - d / goal.d, u = (x - cw / 2) * k * m, v = (y - ch / 2) * k * m, a = Math.cos(cam.yaw), b = Math.sin(cam.yaw), c = Math.cos(cam.pitch), s = Math.sin(cam.pitch); if (f < 1) { goal.t[0] += u * a - v * s * b; goal.t[1] += v * c; goal.t[2] += -u * b - v * s * a; const o = Math.hypot(...goal.t.map((t, k) => t - home[k])); if (o > R) goal.t = goal.t.map((t, k) => home[k] + (t - home[k]) * R / o); } else goal.t = goal.t.map((t, k) => home[k] + (t - home[k]) * clamp(1 - (d / goal.d - 1) * 1.5, 0, 1)); goal.d = d; went(); };
    const under = (x, y) => { let best = -1, w = 15 * scale; x *= scale; y *= scale; for (let i = 0; i < N; i++) { if (sa[i] < .1 || et[i] < .1) continue; const d = Math.hypot(sx[i] - x, sy[i] - y) - sr[i] + sd[i] / R * 3 * scale + (et[i] < 1 ? 6 : 0) * scale; if (d < w) { w = d; best = i; } } return best; };
    const spotOf = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * cw, (e.clientY - r.top) / r.height * ch]; };
    cv.onpointerdown = e => { if (e.button) return; byKey = false; cv.setPointerCapture(e.pointerId); held ||= { P: new Map, far: 0, v: [] }; const [x, y] = spotOf(e); held.P.set(e.pointerId, [x, y]); if (held.P.size > 1) held.far = 99; act(); };
    cv.onpointermove = e => {
      const [x, y] = spotOf(e); if (!held) { const o = under(x, y); if (o !== over) { over = o; cv.style.cursor = o < 0 ? '' : 'pointer'; tagAt = 0; if (drift) goal.yaw = cam.yaw; act(); kick(); } return; }
      const l = held.P.get(e.pointerId); if (!l) return; if (held.P.size > 1) { const o = [...held.P].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(l[0] - o[0], l[1] - o[1]), d1 = Math.hypot(x - o[0], y - o[1]); if (d0 > 8 && d1 > 8) zoomTo(d0 / d1, (x + o[0]) / 2, (y + o[1]) / 2); held.P.set(e.pointerId, [x, y]); return; }
      const dx = x - l[0], dy = y - l[1]; held.far += Math.hypot(dx, dy); if (held.far < 5) return; held.P.set(e.pointerId, [x, y]); over = -1; cv.style.cursor = 'grabbing'; goal.yaw -= dx * .0058; goal.pitch = clamp(goal.pitch + dy * .0048, -1.25, 1.25); cam.yaw = goal.yaw; cam.pitch = goal.pitch; held.v = [...held.v.filter(v => e.timeStamp - v[0] < 80), [e.timeStamp, dx]]; act(); kick();
    };
    cv.onpointerup = cv.onpointercancel = e => { if (!held) return; held.P.delete(e.pointerId); if (held.P.size) return; const h = held; held = null; cv.style.cursor = ''; if (e.type === 'pointercancel') return; if (h.far < 5) return tap(under(...spotOf(e))); const ms = e.timeStamp - (h.v[0]?.[0] ?? e.timeStamp); if (ms > 8 && !still()) goal.yaw -= clamp(h.v.reduce((s, v) => s + v[1], 0) / ms, -3, 3) * .9; act(); kick(); };
    cv.onpointerleave = () => { if (over >= 0 && !held) { over = -1; tagAt = 0; kick(); } };
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomTo(Math.exp(clamp(e.deltaY, -240, 240) * (e.ctrlKey ? .01 : .0014)), ...spotOf(e)); }, { passive: false });
    const tap = i => { if (i < 0) { if (path.length || pathFrom >= 0 || picked >= 0) choose(-1); return; } if (pathFrom >= 0 && i !== pathFrom) return trace(i); choose(i); };
    const announce = i => { const m = near[i].length; return t(m === 1 ? '{label}, {kind}, 1 link' : '{label}, {kind}, {n} links', { label: V[i].label, kind: t(KIND[V[i].kind].one), n: num(m) }); };
    function choose(i, keys) { path = []; pathFrom = -1; picked = i; ring = i < 0 ? ring : i; over = -1; hint.textContent = ''; card(); mood(); if (i >= 0) { fly([i], near[i].map(e => Math.hypot(...[0, 1, 2].map(k => tp[e[0] * 3 + k] - tp[i * 3 + k]))).sort((a, b) => a - b)[Math.floor(near[i].length * .7)] || 0); live.textContent = announce(i); if (keys) panel.querySelector('button')?.focus({ preventScroll: true }); } else { went(atHome); if (keys) (view === 'map' ? cv : box).focus({ preventScroll: true }); } }
    function trace(to) { const from = pathFrom; pathFrom = -1; const r = vmPath(N, L, from, to); if (r.length < 2) { hint.textContent = t('No links join these two.'); path = []; picked = from; } else { hint.textContent = ''; path = r; picked = -1; ring = to; fly(r); live.textContent = t('Path: {steps}', { steps: r.map(i => V[i].label).join(', ') }); } card(); mood(); }
    cv.onblur = () => { byKey = false; kick(); };
    cv.onkeydown = e => {
      const w = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (e.ctrlKey || e.altKey || e.metaKey) return; if (w || e.key === 'Enter') byKey = true;
      if (w && e.shiftKey) { goal.yaw += w[0] * .22; goal.pitch = clamp(goal.pitch - w[1] * .16, -1.25, 1.25); went(atHome); } else if (w) {
        let from = ring >= 0 && passes(ring) ? ring : -1, best = -1, m = Infinity; const x0 = from < 0 ? cw * scale / 2 : sx[from], y0 = from < 0 ? ch * scale / 2 : sy[from]; for (let i = 0; i < N; i++) { if (i === from || sa[i] < .12 || et[i] < .5 && !focusless() || !et[i]) continue; const dx = sx[i] - x0, dy = sy[i] - y0, d = Math.hypot(dx, dy) || 1, c = (dx * w[0] + dy * w[1]) / d, s = d * (1 + 3 * (1 - c)) * (1.5 - .5 * V[i].w); if ((from < 0 || c > .45) && s < m) { m = s; best = i; } }
        if (best >= 0) { ring = best; tagAt = 0; live.textContent = announce(best); if (sx[best] < 30 || sy[best] < 30 || sx[best] > cw * scale - 60 || sy[best] > ch * scale - 30) goal.t = [tp[best * 3], tp[best * 3 + 1], tp[best * 3 + 2]], went(); else went(atHome); }
      } else if (e.key === 'Enter' || e.key === ' ') { if (ring >= 0) pathFrom >= 0 && ring !== pathFrom ? trace(ring) : choose(ring, true); } else if (e.key === '+' || e.key === '=') zoomTo(.8); else if (e.key === '-') zoomTo(1.25); else if (e.key === 'Home' || e.key === '0') fit(); else if (e.key === 'Escape' && (picked >= 0 || path.length || pathFrom >= 0)) choose(-1, true); else return;
      e.preventDefault(); e.stopPropagation();
    };
    const focusless = () => picked < 0 && !path.length && !word && !since;

    /* ---------- around the map ---------- */
    const line1 = (i, note) => `<li><button class="op" data-go="${i}">${glyph(V[i])}<span>${esc(V[i].label)}${note ? `<small>${esc(note)}</small>` : ''}</span></button></li>`, place = v => [v.group ? t('{kind} in {group}', { kind: t(KIND[v.kind].oneCap), group: groupLabel(v.group) }) : t(KIND[v.kind].oneCap), v.at ? when(v.at) : ''].filter(Boolean).join(' · ');
    function card(more) {
      const i = picked, on = i >= 0 || path.length > 1; panel.classList.toggle('on', on); panel.inert = !on; if (!on) return; const x = `<button class="b ico" data-v="shut" aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">${ic('shut')}</button>`;
      if (path.length > 1) { panel.innerHTML = `<header><h3>${esc(t('How they are linked'))}</h3>${x}</header><ol class="vmpath">${path.map((j, k) => { const e = k ? near[path[k - 1]].find(o => o[0] === j) : null; return line1(j, e ? t((SAYS[L[e[1]][2]] || SAYS.links)[3 - e[2]]) : t('Start')); }).join('')}</ol>`; return; }
      const v = V[i], A = ais(v), M = [...near[i]].sort((a, b) => V[b[0]].w - V[a[0]].w || a[0] - b[0]), lim = more ? 400 : 7;
      panel.innerHTML = `<header>${glyph(v)}<h3>${esc(v.label)}</h3>${x}</header><p class="soft">${esc(place(v))}</p>${v.sub && v.sub !== v.label ? `<p class="vmsub">${esc(subLabel(v))}</p>` : ''}${A.length ? `<p class="vmai">${A.map(a => `<span class="ai" style="--ai:var(--${a})">${ic(a)}${esc(AI[a])}</span>`).join('')}</p>` : ''}
        <div class="acts"><button class="b go acc" data-v="ask">${esc(t('Ask about this'))}</button><button class="b up" data-v="open">${esc(t('Open'))}</button>${M.length ? `<button class="b ico" data-v="path" aria-label="${esc(t('Show how it is linked to another point'))}" title="${esc(t('Show how it is linked to another point'))}">${svg(PATHI)}</button>` : ''}${v.kind === 'note' ? `<button class="b ico" data-v="forget" aria-label="${esc(t('Remove this note'))}" title="${esc(t('Remove this note'))}">${ic('bin')}</button>` : ''}</div>
        ${M.length ? `<h4>${esc(t('Linked to {n}', { n: num(M.length) }))}</h4><ul>${M.slice(0, lim).map(([o, l, back]) => line1(o, t((SAYS[L[l][2]] || SAYS.links)[back ? 1 : 0]))).join('')}</ul>${M.length > lim && !more ? `<button class="b" data-v="more">${esc(t('Show all {n}', { n: num(M.length) }))}</button>` : ''}` : `<p class="soft">${esc(t('Nothing is linked to it yet.'))}</p>`}`; panel.scrollTop = 0;
    }
    function rows() {
      const from = word || since ? matches : V.map((_, i) => i).filter(passes), late = !!since, I = [...from].sort((a, b) => late ? V[b].at - V[a].at : V[a].group < V[b].group ? -1 : V[a].group > V[b].group ? 1 : V[b].w - V[a].w || a - b); let g = null, h = '';
      I.slice(0, shown).forEach(i => { const v = V[i], grp = late ? when(v.at) : v.group ? groupLabel(v.group) : t('Everything else'); if (grp !== g) { h += `${g === null ? '' : '</ul>'}<h3>${esc(grp)}</h3><ul>`; g = grp; } h += `<li><button class="vmr" data-go="${i}"${i === picked ? ' aria-current="true"' : ''}>${glyph(v)}<span><b>${esc(v.label)}</b><small>${esc(v.sub && v.sub !== v.label ? subLabel(v) : t(KIND[v.kind].one))}</small></span><i class="soft">${near[i].length ? esc(t(near[i].length === 1 ? '1 link' : '{n} links', { n: num(near[i].length) })) : ''}</i><time class="soft">${v.at ? esc(when(v.at)) : ''}</time></button></li>`; });
      list.innerHTML = h ? h + '</ul>' + (I.length > shown ? `<button class="b up" data-v="rows">${esc(t('Show {n} more', { n: num(Math.min(200, I.length - shown)) }))}</button>` : '') : `<p class="empty">${N ? esc(t('Nothing here fits. Try another word, time or kind.')) : ''}</p>`;
    }
    function status() {
      const c = counts(V), main = ['file', 'chat', 'note', 'source'].filter(k => c[k]).map(k => count(k, c[k]));
      if (pathFrom >= 0) hint.innerHTML = esc(t('Choose where the path from {label} should end.', { label: V[pathFrom].label }));
      else if (lit.length) {
        const badge = `<span class="ai" style="--ai:var(--${litAi || 'accent'})">${litAi ? ic(litAi) : ''}${esc(litAi ? AI[litAi] : t('An AI'))}</span>`;
        hint.innerHTML = `${esc(t(lit.length === 1 ? '{ai} used this memory' : '{ai} used these {n} memories', { ai: '\0', n: num(lit.length) })).replace('\0', badge)}<button class="b ico" data-v="dark" aria-label="${esc(t('Stop showing them'))}" title="${esc(t('Stop showing them'))}">${ic('shut')}</button>`;
      } else if (since) hint.innerHTML = esc(since === 1 ? t('{n} changed today', { n: num(matches.length) }) : t('{n} changed in the last {days} days', { n: num(matches.length), days: num(since) }));
      else if (N) hint.innerHTML = esc([join(main), stats.sourceBytes && stats.bytes ? t('{source} remembered in {used}', { source: size(stats.sourceBytes), used: size(stats.bytes) }) : '', stats.left > 0 ? t(stats.left === 1 ? '1 smaller point is not drawn' : '{n} smaller points are not drawn', { n: num(stats.left) }) : ''].filter(Boolean).join('. '));
      else hint.innerHTML = '';
    }
    function chrome() {
      const c = counts(V); q('.vmk1').innerHTML = KS.filter(k => c[k]).map(k => `<button class="b" data-k="${k}" aria-pressed="${!off.has(k)}" title="${esc(t(off.has(k) ? KIND[k].show : KIND[k].hide))}">${glyph({ kind: k })}${esc(t(KIND[k].plural))} <small>${num(c[k])}</small></button>`).join('');
      root.querySelectorAll('.vmd [data-t]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.t === since)); root.querySelectorAll('.vmsw [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view)); root.classList.toggle('none', !N); list.hidden = view !== 'list' || !N; cv.hidden = cv2.hidden = view !== 'map' || !N && !gone.length; if (cv2.hidden) X2.clearRect(0, 0, cv2.width, cv2.height); q('.vmfit').hidden = view !== 'map' || atHome || !N; root.dataset.view = view; status(); card();
      const none = q('.vmn'); none.hidden = !!N; if (!N && none.dataset.loc !== locale()) { none.dataset.loc = locale(); none.innerHTML = `${ghost()}<h2>${esc(t('Nothing to remember yet'))}</h2><p class="soft">${esc(t('Files, chats and notes from this space will appear here as linked points, so every AI can find them quickly.'))}</p>`; }
    }
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !root.contains(b)) return; const keys = !e.detail, k = b.dataset.k, tm = b.dataset.t, v = b.dataset.v;
      if (b.dataset.go) return tap(+b.dataset.go); if (k) { off.has(k) ? off.delete(k) : off.add(k); chrome(); mood(); return q(`[data-k="${k}"]`)?.focus({ preventScroll: true }); } if (tm) { since = +tm; shown = 200; chrome(); return mood(); }
      if (v === 'map' || v === 'list') { view = v; chrome(); if (v === 'list') rows(); else { fitBox(); act(); kick(); } } else if (v === 'fit') { choose(-1); fit(); } else if (v === 'shut') choose(-1, keys); else if (v === 'more') card(true); else if (v === 'rows') { shown += 200; rows(); } else if (v === 'dark') light([]);
      else if (v === 'open') open?.(V[picked]); else if (v === 'ask') ask?.(V[picked]); else if (v === 'forget') { const o = V[picked]; choose(-1, keys); forget?.(o); } else if (v === 'path') { pathFrom = picked; status(); if (keys) cv.focus({ preventScroll: true }); }
    });
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); choose(-1, true); } });
    box.oninput = () => { word = box.value.toLowerCase().trim(); shown = 200; mood(); live.textContent = word ? t('{n} found', { n: num(matches.length) }) : ''; };
    box.onkeydown = e => { if (e.key === 'Enter' && matches.length) { e.preventDefault(); const l = word, best = [...matches].sort((a, b) => (V[b].label.toLowerCase().startsWith(l) - V[a].label.toLowerCase().startsWith(l)) || V[b].w - V[a].w)[0]; tap(best); } else if (e.key === 'Escape' && box.value) { e.stopPropagation(); box.value = ''; box.oninput(); } };

    /* ---------- what the page can ask ---------- */
    function light(ids, ai) { lit = [...new Set((ids || []).map(i => at.get(String(i))))].filter(i => i !== undefined).slice(0, 60); litAi = Object.hasOwn(AI, ai || '') ? ai : ''; litT = still() ? 1 : 0; if (lit.length && picked >= 0) choose(-1); status(); mood(); act(); }
    const find = text => { box.value = text; box.oninput(); }, focus = id => { const i = at.get(String(id)); if (i !== undefined) choose(i); };
    const theme = new MutationObserver(() => { paintColours(); tagAt = 0; kick(); }), sizes = new ResizeObserver(fitBox), seen = () => { if (!document.hidden) { act(); kick(); } };
    function stop() { dead = true; cancelAnimationFrame(raf); clearTimeout(act.t); clearTimeout(slow); worker?.terminate(); theme.disconnect(); sizes.disconnect(); document.removeEventListener('visibilitychange', seen); }
    take(data); fitBox(); theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style', 'class'] }); sizes.observe(wrap); document.addEventListener('visibilitychange', seen); rest();
    return { update: d => take(d, true), light, find, focus, stop, measure: () => ({ first, settled, cost, scale, moving: !!raf, points: N, at: V.map((_, i) => [sx[i] / scale, sy[i] / scale]) }) };
  }

  /* ---------- the small picture on a space's page ---------- */
  const ghost = () => still2(['file', 'part', 'chat', 'note', 'file', 'source', 'part', 'part', 'passage', 'symbol'].map((kind, i) => ({ id: 'ghost' + i, kind, label: '', group: i < 5 ? 'a' : 'b', weight: [3, 1, 3, 2, 1, 3, 1, 1, 1, 1][i] })), [[0, 1, 'contains'], [0, 2, 'asked'], [2, 3, 'links'], [0, 4, 'links'], [2, 5, 'cites'], [5, 6, 'contains'], [5, 7, 'contains'], [5, 8, 'contains'], [6, 9, 'links']], 'vmghost');
  // A still drawing in the page's own colours, so it follows the theme and costs nothing.
  function still2(V, L, cls) {
    const it = vmLayout({ ids: V.map(v => v.id), groups: V.map(v => v.group), weights: V.map(v => v.weight), links: L, prev: null }); let r; do r = it.next(); while (!r.done); const a = r.value, top = Math.max(1e-6, ...V.map(v => v.weight)), S = V.map((_, i) => { const x = a[i * 3], z = a[i * 3 + 2]; return [x * .88 - z * .48, a[i * 3 + 1] * .94 - (x * .48 + z * .88) * .28, x * .48 + z * .88]; }), xs = S.map(s => s[0]), ys = S.map(s => s[1]), zs = S.map(s => s[2]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min((cls === 'vmghost' ? 248 : 170) / (x1 - x0 || 1), 104 / (y1 - y0 || 1), 34), X = i => 140 + (S[i][0] - (x0 + x1) / 2) * k, Y = i => 66 + (S[i][1] - (y0 + y1) / 2) * k, fog = i => 1 - .62 * (S[i][2] - z0) / (z1 - z0 || 1), f1 = v => v.toFixed(1);
    const cords = new Set(vmCords(V.map(v => v.group), V.map(v => Math.sqrt(v.weight / top)), L).slice(0, 14)); let h = ''; L.forEach((l, i) => { if (!cords.has(i)) h += `<path class="t" opacity="${(fog(l[0]) * fog(l[1]) * .5).toFixed(2)}" d="M${f1(X(l[0]))} ${f1(Y(l[0]))}L${f1(X(l[1]))} ${f1(Y(l[1]))}"/>`; });
    for (const i of cords) { const [u, v] = L[i], ax = X(u), ay = Y(u), dx = X(v) - ax, dy = Y(v) - ay, len = Math.hypot(dx, dy) || 1, m = Math.max(4, Math.ceil(len / 1.8)); [0, 1].forEach(s => { let d = ''; for (let j = 0; j <= m; j++) { const t = j / m, o = Math.sin(t * len / 3.4 + s * Math.PI) * 1.6 * Math.min(1, Math.sin(Math.PI * t) * 3) / len; d += `${j ? 'L' : 'M'}${f1(ax + dx * t - dy * o)} ${f1(ay + dy * t + dx * o)}`; } h += `<path class="c" stroke="${hue(V[s ? v : u])}" opacity="${((fog(u) + fog(v)) / 2 * .9).toFixed(2)}" d="${d}"/>`; }); }
    V.map((_, i) => i).sort((i, j) => S[j][2] - S[i][2]).forEach(i => { const s = (BASE[V[i].kind] * (.55 + 1.15 * Math.sqrt(V[i].weight / top)) * 2.6 * (1.25 - .5 * (1 - fog(i))) * clamp(k / 11, .5, 1)).toFixed(2); h += `<g transform="translate(${f1(X(i))} ${f1(Y(i))}) scale(${s}) translate(-8 -8)" style="color:${hue(V[i])}" opacity="${(.3 + .7 * fog(i)).toFixed(2)}"><path class="p" fill-rule="evenodd" d="${SHAPE[V[i].kind]}"/></g>`; });
    return `<svg class="${cls}" viewBox="${cls === 'vmghost' ? '0 0 280 132' : '45 0 190 132'}" aria-hidden="true">${h}</svg>`;
  }
  const peeks = new WeakMap; let peek1 = null;
  function vaultPeek(data) {
    const loc = locale(), hit = data && peeks.get(data);
    if (hit && hit.loc === loc) return hit.html;
    let svgHtml, summary;
    if (hit) ({ svgHtml, summary } = hit);
    else {
      const { V, L } = clean(data), c = counts(V);
      if (!V.length) { svgHtml = peek1 ||= ghost(); summary = null; }
      else {
        const pickd = V.map((v, i) => i).sort((a, b) => V[b].weight * (V[b].kind === 'part' || V[b].kind === 'symbol' ? .5 : 1) - V[a].weight * (V[a].kind === 'part' || V[a].kind === 'symbol' ? .5 : 1) || a - b).slice(0, 64), to = new Map(pickd.map((i, j) => [i, j])), main = ['file', 'chat', 'note', 'source'].filter(k => c[k]).slice(0, 3);
        svgHtml = still2(pickd.map(i => V[i]), L.filter(l => to.has(l[0]) && to.has(l[1])).slice(0, 220).map(l => [to.get(l[0]), to.get(l[1]), l[2]]), 'vmstill');
        summary = (main.length ? main : KS.filter(k => c[k])).map(k => [k, c[k]]);
      }
    }
    const html = !summary
      ? `<button class="vmo" data-a="vault">${svgHtml}<span><b>${esc(t('This space remembers nothing yet'))}</b><small>${esc(t('Files, chats and notes will link up here as you work.'))}</small></span></button>`
      : `<button class="vmo" data-a="vault">${svgHtml}<span><b>${esc(t('This space remembers {items}', { items: join(summary.map(([k, cnt]) => count(k, cnt))) }))}</b><small>${esc(t('See how they are linked, or find one'))}</small></span>${ic('chev', 'vmgo')}</button>`;
    if (data) peeks.set(data, { loc, svgHtml, summary, html });
    return html;
  }
  return { vaultMap, vaultPeek };
})();
