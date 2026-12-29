// What each compaction did: how full the chat was, what the messages cost before and after, and how often older messages had to be looked up.
// Only numbers and the names of the AI and its model, kept on this computer. No chat text, no titles, no file names, and not which chat it was.
// It is there to decide later whether an AI should compact earlier or later. Nothing here changes when Plait compacts.
const KEY = 'foldLog', MAX = 200, BEFORE = 5, AFTER = 8, CHATS = 300;

const whole = n => { const x = Math.round(Number(n)); return Number.isFinite(x) && x > 0 ? x : 0; };
const name = s => String(s || '').slice(0, 120); // an id, so never long
const used = t => Math.max(0, whole(t.in) - whole(t.cached) + whole(t.out));
// The one used last goes to the end, so the oldest is the first to leave.
const keep = (map, key, v) => { map.delete(key); map.set(key, v); if (map.size > CHATS) map.delete(map.keys().next().value); };

function createMeasure(store) {
  const load = () => { const L = store.get(KEY, []); return Array.isArray(L) ? L.slice(-MAX) : []; };
  let log = load();
  const recent = new Map(), following = new Map(), id = (workId, at) => `${workId}|${at}`, save = () => store.set(KEY, log);
  return {
    // A chat was compacted. at: whose copy of the chat, as in w.sessions.
    fold({ workId, at, ai, model, window, why, from, to }) {
      const key = id(workId, at), entry = { at: Date.now(), ai: name(ai), model: name(model), window: whole(window), why: ['auto', 'hand', 'own'].includes(why) ? why : 'auto', from: whole(from), to: whole(to), before: recent.get(key) || [], after: [], lookups: 0 };
      recent.delete(key); log = [...log, entry].slice(-MAX); keep(following, key, entry); save(); return entry;
    },
    // A message in the main chat was answered. tokens: { in, cached, out }, where in includes cached.
    turn(workId, at, tokens) {
      if (!tokens || !(tokens.in > 0 || tokens.out > 0)) return;
      const key = id(workId, at), u = used(tokens), entry = following.get(key);
      keep(recent, key, [...(recent.get(key) || []), u].slice(-BEFORE));
      if (!entry) return;
      entry.after.push(u); if (entry.after.length >= AFTER) following.delete(key); else keep(following, key, entry);
      save();
    },
    // The AI read older messages of this chat again.
    lookup(workId, at) { const entry = following.get(id(workId, at)); if (entry) { entry.lookups++; save(); } },
    // The chat is gone. What was measured stays: it does not say which chat it came from.
    drop(workId) { for (const map of [recent, following]) for (const key of [...map.keys()]) if (key.startsWith(workId + '|')) map.delete(key); },
    clear() { recent.clear(); following.clear(); log = []; save(); },
    list: load,
  };
}
module.exports = { createMeasure, KEY, MAX, BEFORE, AFTER };
