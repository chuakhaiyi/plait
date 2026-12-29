const { DatabaseSync, backup } = require('node:sqlite');
const { clip } = require('./lib'), { step } = require('./stall');

// What lists need: everything but the messages.
const head = (w, run) => ({ ...w, segs: w.segs.map(s => ({ ai: s.ai, m: [] })), last: clip(w.segs.flatMap(s => s.m).findLast(m => m.r === 'you')?.t || '', 90), run });

// shortcut: a work's messages are one JSON row, split them into rows past a few thousand messages per work
function createStore(file) {
  const db = new DatabaseSync(file); try { return build(db); } catch (e) { db.close(); throw e; } // an open file cannot be moved aside
}
function build(db) {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE VIRTUAL TABLE IF NOT EXISTS words USING fts5(t, content='', contentless_delete=1, detail=none)`);
  const get = db.prepare('SELECT v FROM kv WHERE k=?'), put = db.prepare('INSERT INTO kv VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v');
  const del = db.prepare('DELETE FROM kv WHERE k=?'), keysOf = db.prepare('SELECT k FROM kv WHERE k>=? AND k<?'), part = db.prepare("SELECT substr(k,6) AS id FROM kv WHERE k>='work:' AND k<'work;' AND instr(v,?)>0"), like = db.prepare('SELECT v FROM kv WHERE k>=? AND k<?');
  // The index points at rows by number, so never VACUUM this file: that can renumber them.
  const row = db.prepare('SELECT rowid AS n FROM kv WHERE k=?'), index = db.prepare('INSERT OR REPLACE INTO words(rowid,t) VALUES (?,?)'), unindex = db.prepare('DELETE FROM words WHERE rowid=?');
  const match = db.prepare('SELECT substr(k,6) AS id FROM words JOIN kv ON kv.rowid=words.rowid WHERE words MATCH ?');
  let deep = 0;
  const s = {
    get: (k, other) => { const r = get.get(k); return r ? JSON.parse(r.v) : other; },
    set: (k, v) => { put.run(k, JSON.stringify(v)); },
    del: k => { del.run(k); },
    all: prefix => like.all(prefix, prefix + '\uffff').map(r => JSON.parse(r.v)),
    together(fn) { if (deep) return fn(); deep = 1; db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { deep = 0; } },
    // run: still being answered, so the search index waits
    save(w, run) {
      const h = head(w, run);
      step('save', () => s.together(() => {
        s.set('work:' + w.id, w); s.set('head:' + w.id, h);
        if (!run) index.run(row.get('work:' + w.id).n, w.t + ' ' + w.segs.flatMap(x => x.m.map(m => m.r === 'page' ? `${m.title} ${m.t}` : m.t)).join(' '));
      }));
      return h;
    },
    // Move to the bin in one transaction; undo records stay until purge.
    trash(w, deleted = Date.now()) {
      const h = { ...head(w), deleted };
      s.together(() => {
        const r = row.get('work:' + w.id); if (r) unindex.run(r.n);
        s.set('bin:' + w.id, w); s.set('binhead:' + w.id, h);
        s.del('work:' + w.id); s.del('head:' + w.id); s.del('wip:' + w.id);
      });
      return h;
    },
    restore(w) {
      return s.together(() => {
        const h = s.save(w);
        s.del('bin:' + w.id); s.del('binhead:' + w.id);
        return h;
      });
    },
    purge(id) { s.together(() => { s.del('bin:' + id); s.del('binhead:' + id); s.del('wip:' + id); for (const { k } of keysOf.all('undo:' + id + ':', 'undo:' + id + ';')) s.del(k); }); },
    drop(id) { s.together(() => { const r = row.get('work:' + id); if (r) unindex.run(r.n); s.del('work:' + id); s.del('head:' + id); s.del('wip:' + id); for (const { k } of keysOf.all('undo:' + id + ':', 'undo:' + id + ';')) s.del(k); }); },
    // Chinese, Japanese and Thai are written without spaces, so the word index cannot find a word inside a sentence.
    find: word => { if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(word)) return part.all(JSON.stringify(word).slice(1, -1)).map(r => r.id); const q = word.replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return q ? match.all(q.split(' ').map(x => `"${x}"*`).join(' ')).map(r => r.id) : []; },
    keys: prefix => keysOf.all(prefix, prefix + '\uffff').map(r => r.k),
    sound: () => db.prepare('PRAGMA quick_check(1)').get().quick_check === 'ok',
    backup: to => backup(db, to),
    close: () => db.close(),
  };
  // Works saved by an older version have no head yet. One at a time, so memory stays low.
  for (const { k } of db.prepare("SELECT k FROM kv WHERE k>='work:' AND k<'work;' AND 'head:'||substr(k,6) NOT IN (SELECT k FROM kv WHERE k>='head:' AND k<'head;')").all()) s.save(s.get(k));
  return s;
}
module.exports = { createStore };
