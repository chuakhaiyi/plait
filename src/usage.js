// Where the tokens went: by day, AI, space and chat. The days come from Plait's own count, the rest is read from the chats, so a deleted chat still counts for its day.
const used = t => Math.max(0, (t?.in || 0) - (t?.cached || 0) + (t?.out || 0)), dayOf = d => new Date(d).toLocaleDateString('sv');
/* store, heads: the chats, get(id): one of them whole, days: how many back, now */
function usageOf({ store, heads, get, days = 14, now = Date.now() }) {
  days = Math.min(90, Math.max(1, Math.round(+days) || 14)); const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - days + 1); const from = +start, list = [], ais = {};
  for (let i = 0; i < days; i++) { const d = new Date(from); d.setDate(d.getDate() + i); const key = dayOf(d), t = store.get('tokens:' + key, {}), by = {}; for (const a in t) { const n = used(t[a]); if (n) { by[a] = n; ais[a] = (ais[a] || 0) + n; } } list.push({ d: key, by, n: Object.values(by).reduce((x, y) => x + y, 0) }); }
  const spaces = new Map(), chats = []; let helpers = 0, main = 0;
  for (const h of heads) {
    if ((h.at || h.created || 0) < from || h.web) continue; let w; try { w = get(h.id); } catch { continue; } let n = 0; const by = {};
    for (const s of w.segs || []) for (const m of s.m) { const t = m.tokens && (m.end || m.at) >= from ? used(m.tokens) : 0; if (!t) continue; const a = m.ai || s.ai; n += t; by[a] = (by[a] || 0) + t; if (m.r === 'aside') helpers += t; else main += t; }
    if (!n) continue; chats.push({ id: h.id, n, by }); const x = spaces.get(h.sp || '') || { sp: h.sp || '', n: 0, by: {} }; x.n += n; for (const a in by) x.by[a] = (x.by[a] || 0) + by[a]; spaces.set(h.sp || '', x);
  }
  const top = (a, b) => b.n - a.n; return { days: list, ais, total: list.reduce((x, d) => x + d.n, 0), spaces: [...spaces.values()].sort(top), chats: chats.sort(top).slice(0, 8), helpers, main };
}
module.exports = { usageOf };
