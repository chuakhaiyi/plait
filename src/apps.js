// The apps a person signed in to. Keeps each sign-in fresh, and says what is happening while one is being made.
const { service, createConnect } = require('./connect');

// open(url): the person's browser. changed(signing): for the window. programs: from programs.js.
function createApps({ keys, open, programs, changed, sign = createConnect({ open }) }) {
  const at = s => ({ id: 'app:' + s.id, url: s.url }), signing = new Map(), fresh = new Map(); let hub = null;
  const kept = s => { try { return JSON.parse(keys.get(at(s)) || 'null'); } catch { return null; } };
  const again = s => Object.assign(new Error(`${s.name} needs you to sign in again.`), { signin: s.id });
  const say = () => changed(Object.fromEntries([...signing].map(([id, x]) => [id, { stage: x.stage, code: x.code || '' }])));

  // What to send with a question. anew: the service refused what it got last time.
  async function auth(id, anew) {
    const s = service(id); if (!s) throw new Error('This app is not known.');
    if (s.gh) { if (anew || !hub || Date.now() - hub.at > 6e5) { const t = await programs.github.token(); if (!t || (anew && t === hub?.t)) { hub = null; throw again(s); } hub = { t, at: Date.now() }; } return { authorization: `Bearer ${hub.t}` }; }
    let x = kept(s); if (!x) throw again(s); if (x.open && !anew) return {};
    if (anew || (x.until && x.until - 60000 < Date.now())) {
      if (!x.refresh) throw again(s);
      // Several questions at once share one renewal, because most services accept the old token only once.
      if (!fresh.has(id)) fresh.set(id, sign.renew(x).then(y => { if (kept(s)) keys.set(at(s), JSON.stringify(y)); return y; }, e => { throw e.over ? again(s) : e; }).finally(() => fresh.delete(id)));
      x = await fresh.get(id);
    }
    return { authorization: `Bearer ${x.access}` };
  }
  function connect(id, install) {
    const s = service(id); if (!s?.url) throw new Error('This app cannot be connected.'); if (signing.has(id)) return signing.get(id).done;
    const x = { stop: new AbortController(), stage: s.gh ? 'look' : 'browser' }, go = async () => {
      if (!s.gh) { const y = await sign.signIn(s.url, x.stop.signal); if (x.stop.signal.aborted) throw Object.assign(new Error('Stopped.'), { no: true }); keys.set(at(s), JSON.stringify(y)); return; }
      const { signal } = x.stop;
      if (!programs.has('gh')) { if (!install) throw Object.assign(new Error('GitHub’s own program is needed for this, and it is not on this computer yet.'), { need: 'gh' }); x.stage = 'install'; say(); await programs.install('gh', signal); }
      hub = null; if (await programs.github.token(signal)) return; x.stage = 'code'; await programs.github.login(code => { x.code = code; say(); }, signal);
    };
    signing.set(id, x); say(); return x.done = go().finally(() => { signing.delete(id); say(); });
  }
  return { auth, connect, cancel: id => signing.get(id)?.stop.abort(), busy: id => signing.has(id),
    async drop(id) { const s = service(id), x = s && !s.gh && kept(s); hub = null; if (!x) return; keys.set(at(s), ''); await sign.forget(x); },
    now: () => Object.fromEntries([...signing].map(([id, x]) => [id, { stage: x.stage, code: x.code || '' }])), close() { for (const x of signing.values()) x.stop.abort(); } };
}
module.exports = { createApps };
