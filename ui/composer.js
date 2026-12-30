/* The message box. It knows commands, links, code and lists, and its value is always exactly the text you typed. */
const composer = (() => {
  /* ---------- what a line is (no page needed, so tests can load this) ---------- */
  // '' for text, or the part of a ``` block a line belongs to. A block without an end runs to the end of the message.
  function fences(lines) {
    let on = '';
    return lines.map(l => {
      const m = l.match(/^[ \t]*(`{3,})([^`]*)$/);
      if (!on) { if (!m) return ''; on = m[1]; return 'open'; }
      if (m && m[1].length >= on.length && !m[2].trim()) { on = ''; return 'close'; }
      return 'code';
    });
  }

  const linkIn = /(?<![\p{L}\p{N}_/@.-])(?:https?:\/\/|www\.)[^\s<>"`]+/giu;
  // The address a link in the text leads to, or '' when it is not a web address.
  function address(t) { try { const u = new URL(/^www\./i.test(t) ? 'https://' + t : t); return /^https?:$/.test(u.protocol) && u.hostname ? u.href : ''; } catch { return ''; } }
  function trimLink(t) {
    for (let last; (last = t.at(-1)) && (/[.,;:!?'*_~\]}\u2019\u201d]/.test(last) || last === ')' && t.split(')').length > t.split('(').length);) t = t.slice(0, -1);
    return t;
  }
  // A skill, a command or @name counts anywhere in a sentence, as src/engine.js reads it. A path, a date or an e-mail address is none of them.
  const NAMED = /(?<=^|[\s([{"'\u201c\u2018])[/@][\p{L}\p{N}][^\s/@`]*/gu, LATE = /[.,;:!?)\]}"'\u2019\u201d]+$/;
  // The command being typed at the caret: { mark, q: what is typed so far, from, to }, or null.
  function token(v, at) {
    let i = at; while (i > 0 && /[\p{L}\p{N}._:-]/u.test(v[i - 1])) i--;
    const mark = v[--i]; if ((mark !== '/' && mark !== '@') || (i && !/[\s([{"'\u201c\u2018]/.test(v[i - 1]))) return null;
    const W = where(v, i); if (W.kind || (v.slice(W.start, i).split('`').length % 2 === 0)) return null;
    let to = at; while (to < v.length && !/\s/.test(v[to])) to++; return { mark, q: v.slice(i + 1, at), from: i, to };
  }
  // [name, text] pieces of one line. The pieces joined are always the line itself.
  function pieces(line, kind = '', o = {}) {
    if (kind === 'code') return line ? [['', line]] : [];
    if (kind) { const [, a, b] = line.match(/^([ \t]*`+)(.*)$/s); return [['tick', a], ['lang', b]].filter(x => x[1]); }
    const at = []; // [from, to, name], not overlapping
    if (o.first && o.known) {
      const ask = line.match(/^(?:@|\/ask\s+@?)([^\s,:]+)/i), cmd = line.match(/^\/([^\s/]+)(?=\s|$)/);
      if (ask && o.known('ask ' + ask[1].toLowerCase())) at.push([0, ask[0].length, 'cmd']);
      else if (cmd && o.known(cmd[1])) {
        at.push([0, cmd[0].length, 'cmd']);
        if (['compare', 'debate', 'review', 'swarm'].includes(cmd[1].toLowerCase())) for (let i = cmd[0].length, m = line.slice(i).match(/^(\s+)(\d{1,2}(?:\s+(?:ais|agents)\b|(?=\s*[:,](?!\s*\d)|\s*$|\s+@)))/i), _ = m && (at.push([i + m[1].length, i + m[0].length, 'cmd']), i += m[0].length); (m = line.slice(i).match(/^([\s,:]+)(@([^\s,:]+))/)) && o.known('ask ' + m[3].toLowerCase()); i += m[0].length) at.push([i + m[1].length, i + m[0].length, 'cmd']);
      } else if (o.alone && /^(?:[/@][^\s/`]*|\/ask\s+[^\s`]*)$/i.test(line)) at.push([0, line.length, 'cmd try']);
    }
    if (o.mark) at.push([o.mark[0], o.mark[1], 'mark']);
    if (line.includes('`')) {
      const runs = [...line.matchAll(/`+/g)], next = new Map(), pair = [];
      for (let i = runs.length - 1; i >= 0; i--) { const n = runs[i][0].length; pair[i] = next.get(n); next.set(n, i); }
      for (let i = 0; i < runs.length; i++) if (pair[i]) { at.push([runs[i].index, runs[pair[i]].index + runs[i][0].length, 'pill']); i = pair[i]; }
    }
    if (o.known && /[/@]/.test(line)) for (const m of line.matchAll(NAMED)) {
      const n = m[0].replace(LATE, ''), a = m.index, b = a + n.length; if (/[/@`]/.test(line[a + m[0].length] || '') || at.some(x => a < x[1] && b > x[0])) continue;
      if (o.known(n[0] === '@' ? 'ask ' + n.slice(1).toLowerCase() : n.slice(1))) at.push([a, b, 'cmd']);
    }
    if (/https?:|www\./i.test(line)) { const code = at.filter(x => x[2] === 'pill'); let c = 0; for (const m of line.matchAll(linkIn)) { const t = trimLink(m[0]), a = m.index, b = a + t.length; while (code[c]?.[1] <= a) c++; if (address(t) && !(code[c]?.[0] < b) && !at.some(x => x[2].startsWith('cmd') && a < x[1] && b > x[0])) at.push([a, b, 'url']); } }
    const out = []; let i = 0;
    for (const [a, b, n] of at.sort((x, y) => x[0] - y[0])) { if (a > i) out.push(['', line.slice(i, a)]); out.push([n, line.slice(a, b)]); i = b; }
    if (i < line.length) out.push(['', line.slice(i)]);
    return out;
  }

  /* ---------- lists ---------- */
  const ROMAN = [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  const roman = n => ROMAN.reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
  function fromRoman(s) { let n = 0, t = s; for (const [v, r] of ROMAN) while (t.startsWith(r)) { n += v; t = t.slice(r.length); } return !t && n < 400 && roman(n) === s ? n : 0; }
  const wide = s => [...s].reduce((n, c) => n + (c === '\t' ? 4 : 1), 0);
  const ITEM = /^([ \t]*)(?:([-*•])(?=[ \t])|(\d{1,3})([.)])|([a-z]{1,7}|[A-Z]{1,7})([.)]))(?:([ \t]+)(.*))?$/s;
  // "i. think so" and "a. lot of" are slips in a sentence, and "i. e." and "a. m." are short forms. None of them starts a list.
  const SLIP = { i: /^(?:[a-z]\.|(?:am|was|think|thought|have|had|will|would|want|wanted|need|can|can.?t|could|do|don.?t|did|know|like|love|hope|mean|just|really|also|guess|feel|believe|see|saw|got|wrote|said|tried|agree|wonder|m|ve|ll|d)\b)/i, a: /^(?:[a-z]\.|(?:lot|bit|few|little|couple|while)\b)/i };
  const label = (it, n) => it.k === '-' ? it.sep : it.k === 'a' && n > 26 ? null : (s => it.up ? s.toUpperCase() : s)(it.k === '1' ? String(n) : it.k === 'a' ? String.fromCharCode(96 + n) : roman(n)) + it.sep;
  const like = (a, b) => a.k === b.k && a.sep === b.sep && a.up === b.up;

  // Which lines are list items. Numbers and bullets need text after them. Letters and roman numerals must also begin at a or i,
  // at the start of a line, and only count when nothing suggests a sentence: capitals ("I. Newton") wait until "II." follows.
  function scan(lines, kinds = fences(lines)) {
    const items = [], stack = []; let blank = 0, before = '';
    lines.forEach((l, i) => {
      if (!l.trim()) { if (++blank > 1) stack.length = 0; before = ''; return; }
      blank = 0; const w = wide(l.match(/^[ \t]*/)[0]), m = !kinds[i] && l.match(ITEM), prev = before; before = l;
      while (stack.length && stack.at(-1).w > w) stack.pop();
      const sib = stack.at(-1)?.w === w ? stack.at(-1) : null, par = stack.findLast(x => x.w < w && !x.weak) || null;
      let it = null;
      if (m && !(m[2] && /^\s*([-*•])(\s+\1){2,}\s*$/.test(l))) {
        const [, pre, dot, num, s1, abc, s2, gap = '', text = ''] = m, low = abc?.toLowerCase(), sep = dot || s1 || s2, up = !!abc && abc !== low, some = !!text.trim();
        const base = { i, w, pre, sep, up, gap, text, len: l.length - text.length, par }, as = dot ? [['-', 0]] : num ? [['1', +num]] : [['i', fromRoman(low)], ['a', low.length === 1 ? low.charCodeAt(0) - 96 : 0]].filter(x => x[1]);
        const go = sib && as.find(([k, n]) => like(sib, { k, sep, up }) && (k === '-' || n === sib.n + 1));
        if (go) { if (sib.weak) { sib.weak = false; items[sib.i] = sib; } it = { ...base, k: go[0], n: go[1], run: sib.run, first: sib.first }; }
        else {
          const [k, n] = abc ? as.find(([k, n]) => n === 1 && low === k) || [] : as[0];
          if (k && (some || par) && n < 100) {
            const prose = abc && !par && s2 === '.' && (up || SLIP[k].test(text) || prev.length > 60 && !(sib && !sib.weak) && !/[.:;!?)]\s*$/.test(prev));
            it = { ...base, k, n, run: i, first: n, ...(prose && { weak: true }) };
          }
        }
      }
      if (sib) stack.pop();
      if (!it) return;
      stack.push(it); if (!it.weak) items[i] = it;
    });
    return { items, stack };
  }

  // Replaces a part of the text. When lines come or go, the numbers of the items below follow.
  function change(v, from, to, ins, lists = ins.includes('\n') || v.slice(from, to).includes('\n')) {
    const now = v.slice(0, from) + ins + v.slice(to); if (!lists) return now;
    const old = v.split('\n'), out = now.split('\n'), line = (s, i) => s.slice(0, i).split('\n').length - 1, { items } = scan(old);
    const clean = (!to || v[to - 1] === '\n') && (ins ? ins.endsWith('\n') : !from || v[from - 1] === '\n'); // the line after the change is untouched
    const a = line(v, to) + (clean ? 0 : 1), b = line(now, from + ins.length) + (clean ? 0 : 1), first = line(v, from), kinds = fences(out);
    const head = scan(out.slice(0, b), kinds), next = new Map();
    for (let i = a; i < old.length; i++) {
      const it = items[i]; if (!it || it.k === '-' || it.run >= a || kinds[i - a + b]) continue;
      if (!next.has(it.run)) {
        const L = head.stack.filter(x => !x.weak || x.i < first && items[x.i]), same = L.find(x => x.w === it.w && like(x, it)), kept = same || (L.some(x => x.w < it.w) ? null : head.items.findLast((x, j) => x && j < first && items[j]?.run === it.run));
        next.set(it.run, kept ? kept.n + 1 : it.first);
      }
      const n = next.get(it.run), m = label(it, n); next.set(it.run, n + 1);
      if (n !== it.n && m) out[i - a + b] = it.pre + m + old[i].slice(it.pre.length + label(it, it.n).length);
    }
    return out.join('\n');
  }

  // Where a place in the text is: its line, the start of that line, and what the line is.
  function where(v, at) {
    const lines = v.split('\n'), kinds = fences(lines), li = v.slice(0, at).split('\n').length - 1, start = at ? v.lastIndexOf('\n', at - 1) + 1 : 0;
    return { lines, kinds, li, start, end: start + lines[li].length, col: at - start, kind: kinds[li] };
  }
  const done = (v, s, e = s) => ({ v, s, e });

  // Moves items one level in or out, with everything that hangs under them. Null when nothing can move.
  function nest(v, s, e, out) {
    const A = where(v, s), B = where(v, e), L = [...A.lines]; let last = A.li, moved = false;
    if (!scan(L, A.kinds).items[A.li]) return null;
    for (let j = A.li; j <= B.li;) {
      const { items } = scan(L, A.kinds), it = items[j]; if (!it) { j++; continue; }
      let g = j; while (g + 1 < L.length && L[g + 1].trim() && wide(L[g + 1].match(/^[ \t]*/)[0]) > it.w) g++;
      let pre, as = it, n = 1;
      if (out) { if (!it.w) { j = g + 1; continue; } pre = it.par ? it.par.pre : ''; if (it.par) { as = it.par; n = it.par.n + 1; } else n = it.n; }
      else {
        const p = items.findLast((x, i) => x && i < j && x.w <= it.w); if (!p || p.w < it.w) { j = g + 1; continue; }
        pre = p.pre + ' '.repeat(Math.max(2, p.len - p.pre.length)); const c = items.findLast((x, i) => x && i < j && i > p.i && x.w === wide(pre)); if (c) { as = c; n = c.n + 1; }
      }
      L[j] = pre + (label(as, n) || label(it, it.n)) + (it.gap || ' ') + it.text;
      for (let i = j + 1; i <= g; i++) L[i] = pre + ' '.repeat(Math.max(0, wide(L[i].match(/^[ \t]*/)[0]) - it.w)) + L[i].trimStart();
      moved = true; last = Math.max(last, g); j = g + 1;
    }
    if (!moved) return null;
    last = Math.max(last, B.li); const sum = (X, n) => X.slice(0, n).reduce((t, l) => t + l.length + 1, 0), end = sum(A.lines, last + 1) - 1;
    const put = (at, W) => { const a = sum(L, W.li); return Math.max(a, a + L[W.li].length - (W.end - at)); };
    return done(change(v, A.start, end, L.slice(A.li, last + 1).join('\n'), true), put(s, A), put(e, B));
  }

  // The block a line is in: first and last line, and whether it is closed.
  function block(kinds, li) { let a = li, b = li; while (kinds[a] !== 'open') a--; while (kinds[b] !== 'close' && b + 1 < kinds.length) b++; return { a, b, shut: kinds[b] === 'close' && b > a }; }
  // The caret goes to the line after the block. That line is made when there is none.
  function leave(v, at) {
    const W = where(v, at); if (!W.kind) return null; const B = block(W.kinds, W.li), L = [...W.lines]; let b = B.b;
    if (!B.shut) { L.push(W.lines[B.a].match(/^[ \t]*`+/)[0]); b = L.length - 1; }
    if (b === L.length - 1) L.push('');
    return done(L.join('\n'), L.slice(0, b + 1).join('\n').length + 1);
  }

  // A new line, by whichever key makes one.
  function enter(v, s, e = s) {
    const W = where(v, s), plain = (x = '\n') => done(change(v, s, e, x), s + x.length), pad = W.lines[W.li].slice(0, W.col).match(/^[ \t]*/)[0];
    if (W.kind === 'open' && s === W.end && s === e) {
      if (block(W.kinds, W.li).shut) return plain('\n' + pad);
      return done(v.slice(0, s) + `\n${pad}\n${pad}${W.lines[W.li].match(/`+/)[0]}` + v.slice(s), s + 1 + pad.length);
    }
    if (W.kind === 'code') {
      const B = block(W.kinds, W.li), empty = i => W.kinds[i] === 'code' && !W.lines[i].trim();
      if (s === e && empty(W.li) && empty(W.li - 1) && (W.li === B.b || W.li === B.b - 1 && B.shut)) { // two empty lines at the end: the code is finished
        const L = W.lines.filter((_, i) => i !== W.li && i !== W.li - 1); return leave(L.join('\n'), L.slice(0, W.li - 1).join('\n').length);
      }
      return plain('\n' + pad);
    }
    const it = scan(W.lines, W.kinds).items[W.li]; if (!it || W.col < it.len) return plain();
    if (s === e && !it.text.trim()) return (it.w && nest(v, s, e, true)) || done(change(v, W.start, W.end, '', true), W.start);
    const m = label(it, it.n + 1); if (!m) return plain();
    const x = '\n' + it.pre + m + (it.gap || ' '); while (v[e] === ' ') e++;
    return done(change(v, s, e, x), s + x.length);
  }
  // Whether plain Enter should carry on a list or code instead of sending. A lone "7. ..." is more likely a question than a list.
  function holds(v, s) {
    const W = where(v, s); if (W.kind) return W.kind === 'code' || W.kind === 'open' && s === W.end;
    const it = scan(W.lines, W.kinds).items[W.li]; return !!it && W.col >= it.len && (it.k === '-' || it.first <= 1 || it.run !== it.i);
  }
  // Backspace right after the marker takes the marker away, or moves the item out one level.
  function back(v, s) {
    const W = where(v, s), it = !W.kind && scan(W.lines, W.kinds).items[W.li]; if (!it || W.col !== it.len) return null;
    return (it.par && nest(v, s, s, true)) || done(change(v, W.start, s, '', true), W.start);
  }
  // Someone who types "2. " by hand after it was made for them gets it once.
  function twice(v, s) {
    const W = where(v, s), it = !W.kind && s === W.end && scan(W.lines, W.kinds).items[W.li]; return it && it.gap && it.text === label(it, it.n) ? done(v.slice(0, s - it.text.length) + v.slice(s), s - it.text.length) : null;
  }
  function tab(v, s, e, out) {
    const W = where(v, s); if (W.kind !== 'code') return W.kind ? null : nest(v, s, e, out);
    if (s === e && !out) return done(v.slice(0, s) + '  ' + v.slice(s), s + 2);
    const B = where(v, e), L = [...W.lines]; let ds = 0, de = 0;
    for (let i = W.li; i <= B.li; i++) { if (W.kinds[i] !== 'code') continue; const was = L[i]; L[i] = out ? was.replace(/^(?:\t| {1,2})/, '') : was ? '  ' + was : was; const d = L[i].length - was.length; if (i === W.li) ds = d; de += d; }
    return done(L.join('\n'), Math.max(W.start, s + ds), e + de);
  }

  // Long enough to be a document: 25 lines fill the box three times over, and 2,000 characters are about as much.
  const isLong = t => t.length >= 2000 || t.split('\n', 25).length >= 25;
  // What changed between two texts, as one replaced piece.
  function differ(a, b) { let i = 0, j = 0; const n = Math.min(a.length, b.length); while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++; while (j < n - i && a.charCodeAt(a.length - 1 - j) === b.charCodeAt(b.length - 1 - j)) j++; return { at: i, del: a.slice(i, a.length - j), ins: b.slice(i, b.length - j) }; }

  const logic = { token, fences, pieces, address, scan, change, enter, holds, back, twice, tab, leave, roman, fromRoman, isLong, differ };
  if (typeof HTMLElement === 'undefined') return logic;

  /* ---------- the box ---------- */
  // Stands in for a textarea: value, selectionStart, selectionEnd, setSelectionRange, select and placeholder work the same.
  // The text lives in this.v. Most edits change that text first and the lines on screen after it. Typed letters
  // and input methods (Chinese, Japanese, the emoji panel) are written by the page itself, and read back.
  let O = {}, kept = null; const MENU = () => document.getElementById('slash')?.classList.contains('open');
  function once(name, text) { try { if (localStorage['told-' + name]) return; localStorage['told-' + name] = 1; } catch { /* full */ } O.note?.(text); }
  class Ask extends HTMLElement {
    v = ''; s = 0; e = 0; L = []; past = []; ahead = []; busy = false; fresh = true;
    connectedCallback() {
      if (this.off) return; this.off = new AbortController(); const on = (t, n, f, o) => t.addEventListener(n, f, { signal: this.off.signal, ...o });
      this.draw();
      on(this, 'beforeinput', e => this.change(e)); on(this, 'keydown', e => this.key(e));
      on(this, 'input', e => { if (e.isTrusted) { this.read(); if (!this.busy) this.settle(); } });
      on(this, 'compositionstart', () => { this.look(); this.busy = true; this.was = [this.v, this.s, this.e]; });
      on(this, 'compositionend', () => { this.busy = false; this.read(); this.settle(); });
      for (const n of ['copy', 'cut']) on(this, n, e => { e.preventDefault(); this.look(); if (this.s === this.e) return; e.clipboardData.setData('text/plain', this.v.slice(this.s, this.e)); if (n === 'cut') this.put('', 'cut'); });
      on(this, 'paste', e => this.paste(e));
      on(this, 'dragstart', () => { this.own = true; }); on(this, 'dragend', () => { this.own = false; }); on(this, 'drop', e => this.drop(e));
      on(this, 'pointerdown', () => { this.mouse = true; setTimeout(() => { this.mouse = false; }); });
      on(this, 'mousedown', e => { if (e.ctrlKey && !e.button && e.target.closest('.t-url')) e.preventDefault(); });
      on(this, 'click', e => { const a = e.ctrlKey && !e.button && e.target.closest('.t-url'), to = a && address(a.textContent); if (to) { e.preventDefault(); O.openLink?.(to); } });
      on(this, 'focus', () => { if (!this.mouse) queueMicrotask(() => this.place()); });
      for (const n of ['keydown', 'keyup', 'pointermove', 'blur']) on(window, n, e => { if (this.ctrl !== !!e.ctrlKey) { this.ctrl = !!e.ctrlKey; this.classList.toggle('ctrl', this.ctrl); } }, { capture: true, passive: true });
      on(document, 'selectionchange', () => this.look());
    }
    disconnectedCallback() { this.off?.abort(); this.off = null; if (this.past.length || this.ahead.length) kept = { v: this.v, past: this.past, ahead: this.ahead }; }

    get value() { return this.v; }
    set value(x) {
      x = String(x ?? '').replace(/\r\n?/g, '\n'); const first = this.fresh; this.fresh = false;
      if (first && x && kept?.v === x) { this.past = kept.past; this.ahead = kept.ahead; } // the page was drawn again, so undo still works
      if (x !== this.v) this.commit(done(x, x.length), first ? '' : 'set', true);
    }
    get placeholder() { return this.getAttribute('placeholder') || ''; } set placeholder(x) { this.setAttribute('placeholder', x); this.setAttribute('aria-placeholder', x); }
    get selectionStart() { this.look(); return this.s; } set selectionStart(n) { this.setSelectionRange(n, Math.max(n, this.e)); }
    get selectionEnd() { this.look(); return this.e; } set selectionEnd(n) { this.setSelectionRange(Math.min(n, this.s), n); }
    setSelectionRange(s, e) { const n = this.v.length, fit = x => Math.max(0, Math.min(n, x ?? n)); this.e = fit(e); this.s = Math.min(fit(s), this.e); this.place(); }
    select() { this.setSelectionRange(0, this.v.length); }
    focus(o) { super.focus(o); this.place(); }
    refresh() { if (!this.busy && /(?:^|[\s([{"'\u201c\u2018])[/@]/.test(this.v)) this.draw(true); } // the known commands can change
    insert(t) { this.look(); this.put(String(t).replace(/\r\n?/g, '\n'), 'paste'); }

    /* what the lines show */
    draw(all) {
      const lines = this.v.split('\n'), kinds = fences(lines), { items } = scan(lines, kinds), old = this.L, now = lines.map((t, i) => ({ t, k: kinds[i], m: items[i] ? items[i].pre.length + ',' + (items[i].len - items[i].gap.length) : '' }));
      const same = (a, b) => a.t === b.t && a.k === b.k && a.m === b.m; let i = 0, j = 0; const n = Math.min(old.length, now.length);
      while (i < n && same(old[i], now[i])) { now[i] = old[i]; i++; } while (j < n - i && same(old.at(-1 - j), now.at(-1 - j))) { now[now.length - 1 - j] = old.at(-1 - j); j++; }
      const gone = old.slice(i, old.length - j), here = now.slice(i, now.length - j), next = old[old.length - j]?.el || null;
      here.forEach((x, q) => { const r = gone[q]; x.el = r?.el || document.createElement('div'); x.fresh = 1; if (!r) { x.el.dir = 'auto'; this.insertBefore(x.el, next); this.moved = true; } });
      gone.slice(here.length).forEach(x => x.el.remove());
      this.L = now; if (now.length) now[0].fresh = 1; if (all) for (const x of now) if (/[/@]/.test(x.t)) x.fresh = 1;
      for (let q = 0; q < now.length; q++) { const x = now[q]; if (x.fresh) { x.fresh = 0; this.line(x, q, now.length); } }
      this.toggleAttribute('data-empty', !this.v);
    }
    line(x, i, n) {
      const P = pieces(x.t, x.k, { first: !i, alone: n === 1, known: O.known, mark: x.m && x.m.split(',').map(Number) }), el = x.el, c = 'ask-l' + (x.k ? ' k-' + x.k : ''); if (el.className !== c && el.className !== c + ' here') { el.className = c; el.spellcheck = !x.k; }
      if (x.k === 'open') el.dataset.hint = t('Press ↓ at the end to leave'); else if (el.dataset.hint) delete el.dataset.hint;
      // Compared with what is on the page, and only the difference is touched, so that spelling marks and the caret's letters stay.
      const C = [...el.childNodes], old = C.map(n => n.nodeType === 3 ? ['', n.data] : [n.dataset.k || 'other', n.textContent]), eq = (p, q) => p[0] === q[0] && p[1] === q[1]; let a = 0, b = 0;
      while (a < P.length && a < old.length && eq(P[a], old[a])) a++; while (b < P.length - a && b < old.length - a && eq(P.at(-1 - b), old.at(-1 - b))) b++;
      if (P.length && a === P.length && a === old.length) return;
      if (P.length === old.length && P.length - a - b === 1 && P[a][0] === old[a][0]) { const d = differ(old[a][1], P[a][1]), n = C[a]; return void (n.nodeType === 3 ? n : n.firstChild).replaceData(d.at, d.del.length, d.ins); }
      if (!P.length) { if (old.length !== 1 || C[0].nodeName !== 'BR') el.replaceChildren(document.createElement('br')); return; }
      const make = ([k, txt]) => { if (!k) return document.createTextNode(txt); const n = document.createElement('span'); n.className = 't-' + k.replace(' ', ' t-'); n.dataset.k = k; n.textContent = txt; n.spellcheck = false; if (k === 'url') n.title = t('Ctrl + click opens this link'); return n; };
      this.moved = true; if (a < P.length - b && a < old.length - b && !P[a][0] && !old[a][0]) { const d = differ(old[a][1], P[a][1]); C[a].replaceData(d.at, d.del.length, d.ins); a++; }
      const end = C[old.length - b] || null; for (let q = a; q < old.length - b; q++) C[q].remove(); for (const p of P.slice(a, P.length - b)) el.insertBefore(make(p), end);
    }

    /* the caret */
    dom(at) {
      let i = 0; while (i < this.L.length - 1 && at > this.L[i].t.length) at -= this.L[i++].t.length + 1;
      const el = this.L[i].el, C = el.childNodes; if (!this.L[i].t) return [el, 0];
      for (let q = 0; q < C.length; q++) {
        const n = C[q].textContent.length; if (at > n) { at -= n; continue; }
        if (C[q].nodeType === 3) return [C[q], at];
        if (at === n) return C[q + 1]?.nodeType === 3 ? [C[q + 1], 0] : [el, q + 1]; // outside the pill, where the next letter goes
        return at ? [C[q].firstChild, at] : [el, q];
      }
      return [el, C.length];
    }
    pos(node, off) {
      const before = i => this.L.slice(0, i).reduce((n, x) => n + x.t.length + 1, 0); if (node === this) return Math.min(this.v.length, before(off));
      let el = node; while (el && el.parentNode !== this) el = el.parentNode; const i = el ? this.L.findIndex(x => x.el === el) : -1; if (i < 0) return null;
      const r = document.createRange(); r.setStart(el, 0); r.setEnd(node, off); return before(i) + r.toString().length;
    }
    place() {
      if (document.activeElement !== this || this.busy) return; const a = this.dom(this.s), b = this.s === this.e ? a : this.dom(this.e), g = getSelection();
      // Setting the selection stops the spelling check of the word just typed, so it is left alone when it is right.
      if (this.moved || !this.contains(g.anchorNode) || this.pos(g.anchorNode, g.anchorOffset) !== this.s || this.pos(g.focusNode, g.focusOffset) !== this.e) g.setBaseAndExtent(...a, ...b); this.moved = false;
      if (this.scrollHeight > this.clientHeight) { const r = getSelection().getRangeAt(0).cloneRange(); r.setStart(...b); const box = this.getBoundingClientRect(), c = r.getClientRects()[0] || (b[0].nodeType === 3 ? b[0].parentNode : b[0]).getBoundingClientRect(); if (c.top < box.top) this.scrollTop -= box.top - c.top + 4; else if (c.bottom > box.bottom) this.scrollTop += c.bottom - box.bottom + 4; }
      this.inside();
    }
    look() {
      if (this.busy || document.activeElement !== this) return; const g = getSelection(); if (!g.rangeCount || !this.contains(g.anchorNode)) return; const r = g.getRangeAt(0), s = this.pos(r.startContainer, r.startOffset), e = this.pos(r.endContainer, r.endOffset);
      if (s !== null && e !== null) { this.s = s; this.e = e; this.inside(); }
    }
    // The code block you are in says how to leave it.
    inside() {
      let at = this.s, i = 0; while (i < this.L.length - 1 && at > this.L[i].t.length) at -= this.L[i++].t.length + 1; while (i > 0 && this.L[i].k && this.L[i].k !== 'open') i--;
      const el = this.L[i].k && document.activeElement === this ? this.L[i].el : null; if (el === this.lit && (!el || el.classList.contains('here'))) return; this.lit?.classList.remove('here'); el?.classList.add('here'); this.lit = el;
    }

    /* edits */
    commit(x, how, quiet) {
      const was = [this.v, this.s, this.e]; this.v = x.v; this.s = x.s; this.e = x.e ?? x.s; if (how) this.note(was, how); this.draw(); this.place();
      if (!quiet) this.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: how === 'undo' ? 'historyUndo' : 'insertText' }));
      return true;
    }
    note([v, s, e], how) {
      if (v === this.v) return; const d = { ...differ(v, this.v), s0: s, e0: e, s1: this.s, e1: this.e, how, t: Date.now() }, p = this.past.at(-1); this.ahead = [];
      if (p && p.how === how && d.t - p.t < 1500 && p.s1 === s && s === e) { // letters of one word are one step
        if (how === 'type' && !d.del && d.at === p.at + p.ins.length && !(/\s$/.test(p.ins) && !/^\s/.test(d.ins))) return Object.assign(p, { ins: p.ins + d.ins, s1: d.s1, e1: d.e1, t: d.t });
        if (how === 'rub' && !d.ins && !p.ins && d.at + d.del.length === p.at) return Object.assign(p, { at: d.at, del: d.del + p.del, s1: d.s1, e1: d.e1, t: d.t });
      }
      this.past.push(d); if (this.past.length > 500) this.past.shift();
    }
    undo(redo) {
      const d = (redo ? this.ahead : this.past).pop(); if (!d) return; (redo ? this.past : this.ahead).push(d); d.t = 0; const [a, b] = redo ? [d.del, d.ins] : [d.ins, d.del];
      this.v = this.v.slice(0, d.at) + b + this.v.slice(d.at + a.length); [this.s, this.e] = redo ? [d.s1, d.e1] : [d.s0, d.e0]; this.commit(done(this.v, this.s, this.e), '', true);
      this.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: redo ? 'historyRedo' : 'historyUndo' }));
    }
    put(t, how = 'type', s = this.s, e = this.e) { return this.commit(done(change(this.v, s, e, t), s + t.length), how); }
    change(e) {
      const k = e.inputType; if (this.busy || !e.cancelable || k === 'insertCompositionText') return; this.look();
      const [r] = e.getTargetRanges(); let s = this.s, t = this.e; if (r && !k.startsWith('delete')) { const a = this.pos(r.startContainer, r.startOffset), b = this.pos(r.endContainer, r.endOffset); if (a !== null && b !== null) [s, t] = [Math.min(a, b), Math.max(a, b)]; }
      // Letters are written by the page itself: only then does it check their spelling. The input event reads them back.
      if (k === 'insertText' && e.data && !/[\r\n]/.test(e.data) && !this.v.slice(s, t).includes('\n') && !(e.data === ' ' && s === t && twice(this.v, s))) { this.was = [this.v, this.s, this.e]; return; }
      e.preventDefault();
      if (k === 'historyUndo' || k === 'historyRedo') return this.undo(k === 'historyRedo');
      if (k === 'insertLineBreak' || k === 'insertParagraph') return this.commit(enter(this.v, this.s, this.e), 'line');
      if (k.startsWith('delete')) {
        if (this.s === this.e && k === 'deleteContentBackward') { const x = back(this.v, this.s); if (x) return this.commit(x, 'line'); }
        const one = s === t; if (one) { getSelection().modify('extend', /Backward/.test(k) ? 'backward' : 'forward', /Word/.test(k) ? 'word' : /Line/.test(k) ? 'lineboundary' : 'character'); this.look(); [s, t, this.s, this.e] = [this.s, this.e, s, t]; } // the page knows letters, words and rows
        if (s !== t) this.put('', one ? 'rub' : 'cut', s, t); return;
      }
      const x = (e.data ?? e.dataTransfer?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n'); if (x === ' ' && k === 'insertText' && s === t) { const y = twice(this.v, s); if (y) return this.commit(y, 'type'); }
      if (x && k.startsWith('insert')) this.put(x, k === 'insertText' ? 'type' : 'paste', s, t);
    }
    key(e) {
      if (this.busy || e.isComposing) return; const c = e.ctrlKey && !e.altKey, k = e.key.toLowerCase(); let x; const own = () => { e.preventDefault(); e.stopPropagation(); }; this.look();
      this.raw = c && e.shiftKey && k === 'v' ? Date.now() : 0;
      if (c && (k === 'z' || k === 'y')) { own(); return this.undo(k === 'y' || e.shiftKey); }
      if (c || e.altKey || e.metaKey || MENU()) return;
      if (e.key === 'Enter' && !e.shiftKey && holds(this.v, this.s)) { own(); this.commit(enter(this.v, this.s, this.e), 'line'); if (O.enterSends?.() !== false) once('enter', t('Enter carries on your list or code. Ctrl + Enter sends.')); }
      else if (e.key === 'Tab' && (x = tab(this.v, this.s, this.e, e.shiftKey))) { own(); this.commit(x, 'line'); }
      else if (e.key === 'ArrowDown' && !e.shiftKey && this.s === this.e && this.lastRow()) { own(); this.commit(leave(this.v, this.s), 'line'); }
    }
    // On the last row of a block, and not on an earlier row of a long line.
    lastRow() {
      const W = where(this.v, this.s); if (!W.kind) return false; const B = block(W.kinds, W.li); if (W.li < (B.shut ? B.b - 1 : B.b) || W.kind === 'open' && B.b > B.a + (B.shut ? 1 : 0)) return false;
      const c = getSelection().getRangeAt(0).getClientRects()[0], r = this.L[W.li].el.getBoundingClientRect(); return !c || r.bottom - c.bottom < c.height * .9;
    }
    // The page itself was written on: the text becomes what the page says.
    read() { this.v = [...this.childNodes].map(n => n.textContent).join('\n'); this.toggleAttribute('data-empty', !this.v); const g = getSelection(); if (!this.v) this.s = this.e = 0; else if (g.rangeCount && this.contains(g.focusNode)) { let el = g.focusNode; while (el !== this && el.parentNode !== this) el = el.parentNode; const C = [...this.childNodes], i = el === this ? g.focusOffset : C.indexOf(el); let n = C.slice(0, i).reduce((t, x) => t + x.textContent.length + 1, 0); if (el !== this) { const r = document.createRange(); r.setStart(el, 0); r.setEnd(g.focusNode, g.focusOffset); n += r.toString().length; } this.s = this.e = Math.min(this.v.length, n); } }
    settle() {
      const s = this.s, C = [...this.childNodes]; if (this.was) { this.note(this.was, 'type'); this.was = null; }
      if (C.length !== this.L.length || C.some((n, i) => n !== this.L[i].el)) { this.replaceChildren(); this.L = []; } else this.L.forEach((x, i) => { if (C[i].textContent !== x.t) x.t = null; });
      this.draw(); this.s = this.e = s; this.place();
    }

    /* what comes from outside */
    paste(e) {
      e.preventDefault(); this.look(); const d = e.clipboardData, txt = d.getData('text/plain').replace(/\r\n?/g, '\n'), raw = Date.now() - this.raw < 1000; this.raw = 0;
      if (txt) return this.take(txt, raw); const f = [...d.files].find(f => /^image\//.test(f.type)); if (!f || !O.onLongPaste) return;
      f.arrayBuffer().then(b => O.onLongPaste({ type: f.type, bytes: new Uint8Array(b) })).catch(() => O.note?.(t('That picture could not be attached.')));
    }
    // Long text is kept as a file. In a code block it goes where you made room for it.
    take(txt, raw) {
      if (raw || !isLong(txt) || !O.onLongPaste || where(this.v, this.s).kind === 'code') return this.put(txt, 'paste');
      const was = this.v, s = this.s, e = this.e;
      Promise.resolve().then(() => O.onLongPaste(txt)).then(() => once('paste', t('Long text is attached as a file. Ctrl + Shift + V pastes it as text.')), () => {
        if (!this.isConnected) return; this.look();
        if (this.v === was) return this.put(txt, 'paste', s, e);
        // Editor changed meanwhile: append at the end so newer typing is never split.
        const n = this.v.length, add = this.v && !this.v.endsWith('\n') ? '\n' + txt : txt;
        this.commit(done(change(this.v, n, n, add), this.v ? this.s : add.length, this.v ? this.e : add.length), 'paste');
      });
    }
    drop(e) {
      const t = e.dataTransfer.getData('text/plain').replace(/\r\n?/g, '\n'); if (e.dataTransfer.types.includes('Files') || !t) return; e.preventDefault(); e.stopPropagation();
      const p = document.caretPositionFromPoint(e.clientX, e.clientY), at = p && this.contains(p.offsetNode) ? this.pos(p.offsetNode, p.offset) ?? this.v.length : this.v.length, { s, e: z } = this, own = this.own && !e.ctrlKey; this.own = false; super.focus();
      if (!own) { this.s = this.e = at; return this.take(t); } if (at >= s && at <= z) return;
      const v = change(this.v, s, z, ''), to = at > z ? at - (z - s) : at; this.commit(done(change(v, to, to, t), to, to + t.length), 'paste');
    }
  }
  customElements.define('plait-ask', Ask);
  const html = ph => `<plait-ask id="ask" class="ask" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="${esc(t('Message'))}" aria-controls="slash" spellcheck="true" tabindex="0" placeholder="${esc(tMsg(ph))}" aria-placeholder="${esc(tMsg(ph))}"></plait-ask>`;

  /* ---------- pasted text and pictures, as sheets of paper ---------- */
  const facts = new Map(), shown = new Set(), base = p => p.split(/[\\/]/).pop();
  const size = f => f.image ? t('Picture') : (f.lines === 1 ? t('1 line') : t('{n} lines', { n: f.lines.toLocaleString(locale()) }));
  function sheet(p, i, f) {
    const rawName = base(p), name = esc(rawName), sz = size(f), pic = f.image, on = shown.has(p) ? '' : ' fresh'; shown.add(p);
    return `<div class="leaf${pic ? ' pic' : ''}${on}"><button type="button" class="face" data-leaf="look" data-v="${i}" aria-label="${esc(t('Look at {name}, {size}', { name: rawName, size: sz }))}">${pic ? `<img src="${esc(pic)}" alt="">` : `<span class="lines" aria-hidden="true">${esc(f.head)}</span>`}<span class="what"><b>${name}</b><small>${esc(sz)}</small></span></button><span class="acts1">${pic ? '' : `<button type="button" data-leaf="into" data-v="${i}" title="${esc(t('Put it in the message instead'))}">${ic('into')}</button>`}<button type="button" data-a="unclip" data-v="${i}" title="${esc(t('Remove'))}">${ic('shut')}</button></span></div>`;
  }
  // Draws the attached files into el. Files Plait did not make itself stay small. Called on every key, so it does nothing when nothing changed.
  function cards(el, files) {
    for (const p of files) if (!facts.has(p)) { facts.set(p, null); Promise.resolve(O.peek?.(p)).then(f => { if (!f) return; facts.set(p, f); if (el.isConnected && el.leaves) { const L = el.leaves; el.key = ''; cards(el, L); } }).catch(() => {}); }
    const key = currentLang() + '\n' + files.map(p => p + (facts.get(p) ? '+' : '')).join('\n'); if (el.key === key) return; el.key = key; el.leaves = [...files];
    el.innerHTML = files.map((p, i) => facts.get(p) ? sheet(p, i, facts.get(p)) : `<button type="button" class="b chip" data-a="unclip" data-v="${i}" title="${esc(t('Remove'))}">${ic('file')}${esc(base(p))}${ic('shut')}</button>`).join('');
  }
  async function look(p) {
    const f = facts.get(p); if (O.look?.(p, f)) return; let d = document.getElementById('leafView'); if (!d) { d = document.createElement('dialog'); d.id = 'leafView'; document.body.append(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => { d.replaceChildren(); document.getElementById('ask')?.focus({ preventScroll: true }); }); }
    const text = f.image ? '' : await O.read(p); d.setAttribute('aria-label', base(p));
    d.innerHTML = `<header><h2>${esc(base(p))}</h2><span class="soft">${esc(size(f))}</span><button class="b ico" data-shut aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">${ic('shut')}</button></header><div class="full" tabindex="0">${f.image ? `<img src="${esc(f.image)}" alt="${esc(base(p))}">` : `<pre>${esc(text)}</pre>`}</div>${f.image ? '' : `<div class="acts"><button class="b up" data-into>${ic('into')}${esc(t('Put it in the message instead'))}</button></div>`}`;
    d.querySelector('[data-shut]').onclick = () => d.close(); const b = d.querySelector('[data-into]'); if (b) b.onclick = () => { d.close(); into(p); }; d.showModal();
  }
  async function into(p) { const box = document.getElementById('ask'), txt = await O.read(p); if (!box) return; box.insert(txt); O.drop?.(p); box.focus({ preventScroll: true }); }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-leaf]'); if (!b) return; const p = b.closest('.leaf').parentNode.leaves[+b.dataset.v];
    (b.dataset.leaf === 'look' ? look(p) : into(p)).catch(() => O.note?.(t('That text is not there any more. Remove it and paste it again.')));
  });

  return { ...logic, html, cards, setup(o) { O = o; document.getElementById('ask')?.refresh?.(); } };
})();
if (typeof module !== 'undefined') module.exports = composer;
