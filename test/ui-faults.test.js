// Regression tests for UI faults in app.js, gauge.js, threads.js, knots.js, and composer.js.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function makeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return new Proxy({}, {
    get(_, k) { return k === 'getItem' ? x => map.get(String(x)) ?? null : k === 'setItem' ? (x, v) => map.set(String(x), String(v)) : k === 'removeItem' ? x => map.delete(String(x)) : map.get(String(k)); },
    set(_, k, v) { map.set(String(k), String(v)); return true; },
    deleteProperty(_, k) { map.delete(String(k)); return true; },
    has(_, k) { return map.has(String(k)); },
    ownKeys() { return [...map.keys()]; },
    getOwnPropertyDescriptor(_, k) { return map.has(String(k)) ? { enumerable: true, configurable: true, value: map.get(String(k)) } : undefined; },
  });
}

function makeClassList(init = []) {
  const set = new Set(init);
  return {
    add(...xs) { xs.forEach(x => set.add(x)); },
    remove(...xs) { xs.forEach(x => set.delete(x)); },
    toggle(x, on) { const keep = on === undefined ? !set.has(x) : !!on; keep ? set.add(x) : set.delete(x); return keep; },
    contains: x => set.has(x),
  };
}

function defer() {
  let resolve, reject;
  const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
  return { promise, resolve, reject };
}

function bootApp({ storage = makeStorage(), sendImpl } = {}) {
  let onEv = () => {}, lastPop = null, lastToast = null;
  const sentCalls = [], stopCalls = [], elMap = new Map();
  const makeEl = (id = '') => {
    const el = {
      id, value: '', innerHTML: '', textContent: '', className: '', disabled: false, open: false, dataset: {}, style: { setProperty() {} },
      scrollTop: 0, scrollHeight: 0, clientHeight: 0, firstElementChild: null, classList: makeClassList(),
      setAttribute() {}, getAttribute() { return ''; }, removeAttribute() {},
      addEventListener() {}, focus() {}, select() {}, close() {}, showModal() {}, refresh() {}, setSelectionRange() {},
      closest() { return null; }, querySelector: () => makeEl(), querySelectorAll: () => [],
    };
    el.firstElementChild = { classList: makeClassList() };
    return el;
  };
  for (const id of ['ask', 'aiB', 'spB', 'permB', 'est', 'redo', 'clips', 'ments', 'why', 'slash', 'pop', 'main', 'stage', 'find', 'q', 'hits', 'toast', 'notes', 'brief', 'mdl', 'nav', 'who']) elMap.set(id, makeEl(id));
  const compEl = makeEl('comp'), sendBtn = makeEl('send');
  compEl.querySelector = () => sendBtn;
  elMap.get('ask').closest = () => compEl;

  const bin = [];
  const state = {
    settings: {
      theme: 'light', slim: false, group: 'label', labels: [], spaces: [{ id: 'sp1', name: 'Study', icon: 'leaf', h: 120, ai: 'claude' }],
      order: ['claude', 'chatgpt', 'gemini'], models: { claude: '', chatgpt: '', gemini: '' }, effort: {}, load: {}, off: {}, custom: [], skills: [], tiers: {}, mcp: [],
      web: 'allow', screen: false, keep: [], tint: 240, tintc: '1', accent: 195, depth: '1', hues: {}, marks: {}, about: '', relay: 'ask', history: 'normal',
      compact: 'auto', compactOf: {}, threads: 'auto', edits: 'ask', enter: 'enter', suggest: true, notify: true, notifyDone: true, notifyWin: true, notifySound: true, zoom: '1', still: false, sync: {}, root: '',
    },
    info: {
      claude: { state: 'ready', windows: [], models: [], commands: [] },
      chatgpt: { state: 'ready', windows: [], models: [], commands: [] },
      gemini: { state: 'ready', windows: [], models: [], commands: [] },
    },
    spent: {}, busy: [], asks: [], autos: [], bin: [], chats: { claude: [], chatgpt: [], gemini: [] },
    works: [
      { id: 'w1', t: 'First', sp: 'sp1', created: 100, at: 100, files: [], segs: [{ ai: 'claude', m: [{ r: 'you', t: 'hi', at: 100 }, { r: 'ai', t: 'hello', at: 101 }] }] },
      { id: 'w2', t: 'Second', sp: 'sp1', created: 200, at: 200, files: [], segs: [{ ai: 'gemini', m: [{ r: 'you', t: 'yo', at: 200 }, { r: 'ai', t: 'hey', at: 201 }] }] },
    ],
  };

  const sandbox = {
    lights: () => '', console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Promise, Error, URL, crypto: globalThis.crypto,
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: fn => fn(),
    localStorage: storage,
    matchMedia: () => ({ matches: false, addEventListener() {}, onchange: null }),
    addEventListener() {},
    document: {
      documentElement: { dataset: {}, classList: makeClassList(), style: { setProperty() {} }, addEventListener() {} },
      body: { classList: makeClassList() },
      hasFocus: () => true,
      addEventListener() {},
      querySelector: s => s === '.send' ? sendBtn : s === '.comp' ? compEl : null,
      querySelectorAll: () => [],
    },
    $: id => elMap.get(id) || null,
    esc: s => String(s ?? ''), errorText: e => String(e?.message || e), PROG: {}, mention: { ...require('../ui/mention'), tags: () => '', sent: () => '' },
    BUILT: ['claude', 'chatgpt', 'gemini'],
    AI: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' },
    I: { claude: 'c', chatgpt: 'g', gemini: 'm' },
    SP: ['leaf'], HUE: [120], LOGO: '',
    ic: () => '', setAIs() {}, allSkills: () => [],
    modelOps: () => '', joinBtn: () => '',
    op: (v, i, n) => `<option data-p="${v}">${n}</option>`,
    pop(el, html, fn) { lastPop = { el, html, fn }; },
    shut() {}, toast(msg, undo) { lastToast = { msg, undo }; }, sure: async () => true,
    redraw() {}, part() {},
    composer: { html: () => '', cards() {}, setup() {}, token: () => null },
    gauge: { html: '', paint() {}, news() {} },
    memory: { has: () => false, load() {}, on() {}, act: {}, tab: () => '', leave() {}, peek: () => '' },
    view: { on() {}, draw() {}, tick() {}, close: () => false, thread() {}, file() {}, card: () => '', files: () => '' },
    teams: { paint() {}, run: () => [], frame: () => '', reveal() {}, act: {} }, threads: { paint() {}, soon() {}, out: () => [], card: () => '', back: () => '', plan: () => '' },
    side: { soon() {}, act: {}, draw() {}, leave() {}, button: () => '' }, toEnd() {}, sizeBunches() {}, bunches() {}, knots: { act: {}, draw() {} }, tail: { act: {}, draw() {} },
    settingsPage() {}, toolsPage() {}, autosPage() {}, webChats: { news() {}, page: () => '' },
    blend(el, h) { el.innerHTML = h; }, cord: () => '', ribbon: () => '', bend: () => '', lanes: segs => segs.map(s => ({ [s.ai]: 0 })),
    setAct: {}, toolAct: {}, appAct: {}, handsAct: {}, moreAct: {}, autoAct: {}, reading: { act: {}, mend: x => x, grow() {}, clean() {} },
    again: () => false, winButtons() {}, rightClick() {}, joinNews() {},
    longs: { wrap: x => x, keep() {}, line: x => x, button: () => '' },
    shots: { row: () => '', mine: () => '', files: () => '', steps: () => '', is: () => false },
    filesCard: () => '', diffView: () => '', patch: () => '',
    about: () => '', finder() {}, unfind: () => false, unlook() {}, land() {}, jump: null, rowMenu() {}, rich() {}, exportMenu() {}, sources: () => '',
    coord: { choice: () => '', on: () => false, chat: () => '', panel: () => '', mine: () => false, jobs: () => [], news() {}, act: {} }, nowPage: { needs: () => 0, show() {}, look() {}, page() {}, act: {} }, usagePage: { page() {}, soon() {}, act: {} }, tidy: x => x, md: x => x, autoCard: () => '', sync() {}, seatsNow: () => null, settle() {}, inFront() {}, firstAIs: () => '', sec: () => '',
    marked: { lexer: () => [] }, DOMPurify: { sanitize: x => x },
    lift: null, held: new Set(), strands: () => '',
    plait: {
      on(fn) { onEv = fn; },
      state: async () => structuredClone(state),
      settings: async () => {},
      open: async id => { const w = state.works.find(x => x.id === id); if (w) onEv('open', structuredClone(w)); },
      preview: async () => ({ count: 0, tokens: 0, older: 0 }),
      send: async x => {
        sentCalls.push(x);
        if (sendImpl) return sendImpl(x);
        const w = state.works.find(k => k.id === x.id);
        if (w) w.segs.push({ ai: x.ai, m: [{ r: 'you', t: x.text, at: Date.now() }] });
        return x.id || 'w-new';
      },
      stop: async id => { stopCalls.push(id); },
      remove: async id => {
        const w = state.works.find(x => x.id === id);
        if (w) bin.push(w);
        state.works = state.works.filter(x => x.id !== id);
        onEv('gone', id);
        return { id, sp: w?.sp || 'sp1' };
      },
      restore: async id => {
        const i = bin.findIndex(x => x.id === id);
        if (i < 0) return false;
        const [w] = bin.splice(i, 1);
        state.works.push(w);
        onEv('works', structuredClone(state.works));
        return true;
      },
      edit: async () => {},
      cleanPastes() {},
    },
  };
  sandbox.window = sandbox;
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8') + '\nthis.__test = { plan, act, send, draft, drafts, getR: () => R, getS: () => S, emit: (t, d) => onEv(t, d) };', sandbox, { filename: 'ui/app.js' });
  sandbox.__test.getLastPop = () => lastPop;
  sandbox.__test.getLastToast = () => lastToast;
  return { t: sandbox.__test, storage, sentCalls, stopCalls, elMap, setSend(fn) { sendImpl = fn; } };
}

test('app.js send clears immediately, blocks double-send, preserves newer typing, and restores on failure only when empty', async () => {
  const app = bootApp();
  await new Promise(r => setTimeout(r, 10));
  await app.t.act.work('w1');

  // Pending send clears right away, ignores a fast second Enter, and keeps text typed meanwhile.
  let d = defer();
  app.setSend(() => d.promise);
  app.elMap.get('ask').value = 'first message';
  const p1 = app.t.send();
  assert.equal(app.elMap.get('ask').value, '');
  assert.equal(app.t.draft().t, '');
  const p2 = app.t.send();
  assert.equal(app.sentCalls.length, 1, 'second send while in flight is ignored');
  app.elMap.get('ask').value = 'typed while sending';
  app.t.draft().t = 'typed while sending';
  d.resolve('w1');
  await Promise.all([p1, p2]);
  assert.equal(app.elMap.get('ask').value, 'typed while sending');
  assert.equal(app.t.draft().t, 'typed while sending');

  // Failed send restores text and attachments when nothing new was typed.
  d = defer();
  app.setSend(() => d.promise);
  app.elMap.get('ask').value = 'will fail';
  app.t.draft().f = ['a.txt'];
  const p3 = app.t.send();
  assert.equal(app.elMap.get('ask').value, '');
  assert.deepEqual([...app.t.draft().f], []);
  d.reject(new Error('network'));
  await p3;
  assert.equal(app.elMap.get('ask').value, 'will fail');
  assert.deepEqual([...app.t.draft().f], ['a.txt']);

  // Failed send does NOT overwrite newer text typed meanwhile.
  d = defer();
  app.setSend(() => d.promise);
  const p4 = app.t.send();
  app.elMap.get('ask').value = 'brand new draft';
  d.reject(new Error('network'));
  await p4;
  assert.equal(app.elMap.get('ask').value, 'brand new draft');
  assert.deepEqual([...app.t.draft().f], []);

  // Busy chat: fast second send must neither double-send nor stop the running AI.
  app.t.getS().busy = ['w1'];
  d = defer();
  app.setSend(() => d.promise);
  app.elMap.get('ask').value = 'steer note';
  const p5 = app.t.send();
  const p6 = app.t.send();
  assert.equal(app.sentCalls.length, 4);
  assert.deepEqual(app.stopCalls, []);
  d.resolve('w1');
  await Promise.all([p5, p6]);
});

test('app.js drop remembers chosen AI and restores it on Undo', async () => {
  const storage = makeStorage();
  const app = bootApp({ storage });
  await new Promise(r => setTimeout(r, 10));

  await app.t.act.work('w2');
  assert.equal(app.t.plan().ai, 'gemini');
  app.t.act.ai('', {});
  app.t.getLastPop().fn('chatgpt');
  assert.equal(app.t.plan().ai, 'chatgpt');

  await app.t.act.drop('w2');
  assert.equal(JSON.parse(storage.chatAi || '{}').w2, undefined, 'dropped while deleted');
  await app.t.getLastToast().undo();
  assert.equal(JSON.parse(storage.chatAi || '{}').w2?.ai, 'chatgpt', 'restored on Undo');
  await app.t.act.work('w2');
  assert.equal(app.t.plan().ai, 'chatgpt');
});

test('gauge.js keyboard move saves for the captured AI after switching chats', async () => {
  const timers = new Map();
  let nextTimer = 1, onReady = null;
  const ctxData = {
    'w1|claude': { used: 50000, size: 200000, mode: 'auto', fold: 100000, auto: 100000, top: 170000, next: 5000, parts: [] },
    'w2|chatgpt': { used: 20000, size: 128000, mode: 'auto', fold: 64000, auto: 64000, top: 100000, next: 4000, parts: [] },
  };
  const saved = [];
  const ctxB = { id: 'ctxB', style: { setProperty() {} }, className: '', classList: makeClassList(), lastChild: { textContent: '' }, dataset: {}, setAttribute() {}, getAttribute: () => '' };
  const popEl = { classList: makeClassList(), firstElementChild: null, style: {}, offsetHeight: 100, offsetTop: 0 };
  const T = {
    classList: makeClassList(),
    getBoundingClientRect: () => ({ left: 0, width: 200 }),
    querySelector: s => ({ '.ctxv': { style: { setProperty() {} }, textContent: '' }, '.ctxa': { hidden: false }, '.ctxo': { hidden: false } })[s] || null,
  };
  const K = { parentElement: T, style: {}, classList: makeClassList(), setAttribute() {}, setPointerCapture() {}, onkeydown: null };
  const Y = { textContent: '' };
  const popFn = (el, html) => {
    popFn.anchor = el;
    popEl.classList.add('open');
    const of = html.match(/data-of="([^"]*)"/)?.[1] || '';
    popEl.firstElementChild = {
      dataset: { of }, focus() {}, contains: () => false,
      querySelector: s => s === '.ctxk' ? K : s === '.ctxy' ? Y : null,
    };
  };
  const sandbox = {
    lights: () => '', console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Promise, Error, Infinity,
    setTimeout(fn) { const id = nextTimer++; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
    innerHeight: 800,
    S: { settings: { compact: 'auto', compactOf: {}, order: ['claude', 'chatgpt'], still: true }, busy: [] },
    R: { v: 'work', id: 'w1' },
    $: id => id === 'ctxB' ? ctxB : id === 'pop' ? popEl : null,
    AI: { claude: 'Claude', chatgpt: 'ChatGPT' },
    act: {},
    esc: s => String(s ?? ''),
    k: n => String(n),
    nm: a => a,
    clock: () => '12:00',
    work: () => ({ id: sandbox.R.id, full: true, segs: [{ ai: sandbox.R.id === 'w1' ? 'claude' : 'chatgpt', m: [{ r: 'you', t: 'hi' }] }] }),
    strand: () => '',
    saveSettings: async () => { saved.push(structuredClone(sandbox.S.settings)); },
    pop: popFn,
    shut() { popEl.classList.remove('open'); },
    toast() {}, oops(e) { throw e; },
    reduced: { matches: true },
    plait: { context: async (id, ai) => structuredClone(ctxData[`${id}|${ai}`]) },
    document: { activeElement: null, addEventListener(n, fn) { if (n === 'DOMContentLoaded') onReady = fn; } },
  };
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/gauge.js'), 'utf8') + '\nthis.__g = gauge;', sandbox, { filename: 'ui/gauge.js' });
  onReady();

  sandbox.__g.paint('claude');
  await new Promise(r => setTimeout(r, 10));
  sandbox.act.ctx('', ctxB);
  assert.equal(typeof K.onkeydown, 'function');

  // Move Claude's knot right, then switch to chat w2 (ChatGPT) before the save timer fires.
  K.onkeydown({ key: 'ArrowRight', altKey: false, ctrlKey: false, preventDefault() {} });
  assert.equal(timers.size, 1);
  sandbox.R = { v: 'work', id: 'w2' };
  sandbox.__g.paint('chatgpt');
  await new Promise(r => setTimeout(r, 10));

  for (const fn of [...timers.values()]) await fn();
  assert.equal(sandbox.S.settings.compactOf.claude, 102000, 'saved for Claude');
  assert.equal(sandbox.S.settings.compactOf.chatgpt, undefined, 'must not overwrite ChatGPT');
  assert.equal(saved.at(-1).compactOf.claude, 102000);
});

test('threads.js stops Alt+End at thread bottom and does not overwrite newer text on failed send', async () => {
  const docKey = [], boxListeners = {}, formListeners = {};
  let tellImpl, errSeen = 0;
  const ta = { value: '', isConnected: true, placeholder: '', oninput: null, onkeydown: null, focus() {} };
  const go = { disabled: true };
  const body = { isConnected: true, className: '', animate() {} };
  const form = { firstChild: ta, lastChild: go, className: '', addEventListener(n, fn) { formListeners[n] = fn; }, getBoundingClientRect: () => ({ left: 0, top: 260, width: 300, height: 40, bottom: 300 }) };
  let tb = null;
  const host = {
    append(el) { tb = el; },
    contains: el => el === ta || el === box || el === tb,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300, bottom: 300 }),
  };
  const box = {
    isConnected: true, parentElement: host, children: [body, form], classList: makeClassList(),
    scrollTop: 0, scrollHeight: 300, clientHeight: 300,
    set innerHTML(_) {},
    addEventListener(n, fn) { boxListeners[n] = fn; },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300, bottom: 300 }),
  };
  const m = { r: 'aside', th: true, ref: 't1', ai: 'claude', part: 'Check', q: 'check', t: 'Done.', at: 100, end: 200 };
  const sandbox = {
    lights: () => '', console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Promise, Error,
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: fn => fn(),
    ResizeObserver: class { observe() {} disconnect() {} },
    CSS: { escape: x => x },
    I: {}, AI: { claude: 'Claude' }, S: { settings: { enter: 'enter', still: true } }, R: { v: 'work', id: 'w1' },
    work: () => ({ id: 'w1', segs: [{ ai: 'claude', m: [m] }] }),
    esc: s => String(s ?? ''), ic: () => '', md: s => s, clip: s => s, usageLine: () => '', sync() {},
    doing: () => ({ icon: 'x', now: '', what: '' }), stepRow: () => '', lights: () => '',
    shots: { strip: () => '' }, view: { showing: () => true, refresh() {}, thread() {} },
    act: {}, elapsed: () => '', rich() {}, toast() {}, reduced: { matches: true },
    oops() { errSeen++; },
    plait: { tell: (...a) => tellImpl(...a), endThread: async () => {}, toMain: async () => {} },
    document: {
      hidden: false, activeElement: ta,
      createElement: () => ({ className: '', type: '', inert: false, innerHTML: '', style: {}, classList: makeClassList(), lastChild: { textContent: '' }, setAttribute() {}, addEventListener() {}, remove() {} }),
      addEventListener(n, fn, cap) { if (n === 'keydown') docKey.push({ fn, cap }); },
      removeEventListener() {},
      querySelector: () => null, querySelectorAll: () => [],
    },
  };
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/threads.js'), 'utf8') + '\nthis.__th = threads;', sandbox, { filename: 'ui/threads.js' });
  const handle = sandbox.__th.page({ th: 't1' }, box);

  // Fault 4: Alt+End inside thread already at bottom must stop propagation and not scroll.
  box.scrollTop = 0; boxListeners.scroll();
  let prev = false, stop = false;
  docKey[0].fn({ key: 'End', altKey: true, ctrlKey: false, target: ta, preventDefault() { prev = true; }, stopPropagation() { stop = true; } });
  assert.equal(prev, true);
  assert.equal(stop, true);
  assert.equal(box.scrollTop, 0);

  // When scrolled away from bottom, Alt+End scrolls the thread to the end and stops propagation.
  box.scrollHeight = 1000; box.scrollTop = 0;
  boxListeners.scroll();
  prev = false; stop = false;
  docKey[0].fn({ key: 'End', altKey: true, ctrlKey: false, target: ta, preventDefault() { prev = true; }, stopPropagation() { stop = true; } });
  assert.equal(prev, true);
  assert.equal(stop, true);
  assert.equal(box.scrollTop, 1e7);

  // Fault 6: failed send restores only when the box is empty.
  let d = defer();
  tellImpl = () => d.promise;
  ta.value = 'old text'; ta.oninput();
  formListeners.submit({ preventDefault() {}, stopPropagation() {} });
  assert.equal(ta.value, '');
  d.reject(new Error('fail'));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(ta.value, 'old text');

  d = defer();
  tellImpl = () => d.promise;
  formListeners.submit({ preventDefault() {}, stopPropagation() {} });
  assert.equal(ta.value, '');
  ta.value = 'newer text'; ta.oninput();
  d.reject(new Error('fail'));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(ta.value, 'newer text', 'newer text must not be overwritten');
  assert.equal(errSeen, 2);
  handle.shut();
});

test('knots.js skips Alt+Up/Down and Alt+End inside .thv but keeps them working in #ask', () => {
  const docKey = [], mainScroll = [], brought = [];
  const makeBtn = () => ({ style: { setProperty() {}, getPropertyValue: () => '0' }, setAttribute() {}, removeAttribute() {}, tabIndex: -1, getBoundingClientRect: () => ({ top: 0 }) });
  const line = () => ({ style: {}, firstElementChild: { setAttribute() {} }, getAttribute: () => '', setAttribute() {} }), lines = [line(), line()], beads = Array.from({ length: 10 }, () => ({ style: {}, className: '' }));
  const rail = { ...makeBtn(), classList: makeClassList(), firstElementChild: lines[0], children: [...lines, ...beads], addEventListener() {} };
  const nav = { id: '', classList: makeClassList(), style: { setProperty() {} }, children: [rail, { style: {}, children: [] }], setAttribute() {}, addEventListener() {}, contains: () => false, set innerHTML(_) {} };
  const tailBtn = { id: '', type: '', dataset: {}, className: '', inert: false, innerHTML: '', style: {}, classList: makeClassList(), lastChild: { textContent: '' }, offsetWidth: 40, setAttribute() {} };
  const m0 = { getBoundingClientRect: () => ({ top: 100 }), closest: () => null, style: { setProperty() {} }, offsetWidth: 10, classList: makeClassList() };
  const m2 = { getBoundingClientRect: () => ({ top: 400 }), closest: () => null, style: { setProperty() {} }, offsetWidth: 10, classList: makeClassList() };
  const askEl = { id: 'ask', focus() {}, closest: () => null };
  const stage = { append() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500, bottom: 500 }) };
  const main = {
    clientWidth: 800, clientHeight: 500, scrollHeight: 2000, scrollTop: 0,
    addEventListener(n, fn) { if (n === 'scroll') mainScroll.push(fn); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500, bottom: 500 }),
    querySelector: () => null, querySelectorAll: () => [],
  };
  const w = { id: 'w1', full: true, segs: [{ ai: 'claude', m: [{ r: 'you', t: 'one' }, { r: 'ai', t: 'a1' }, { r: 'you', t: 'two' }, { r: 'ai', t: 'a2' }] }] };
  const sandbox = {
    lights: () => '', dockOf: () => null, toEnd: m => { m.scrollTop = 1e7; }, console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp,
    setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: fn => fn(),
    ResizeObserver: class { observe() {} }, MutationObserver: class { observe() {} },
    S: { settings: { still: true }, busy: [], asks: [] }, R: { v: 'work', id: 'w1' },
    AI: { claude: 'Claude' }, esc: s => String(s ?? ''), clip: s => s, work: () => w, draw() {}, reduced: { matches: true },
    bring(e) { brought.push(e); },
    $: id => ({ stage, main, ask: askEl, 'm-0-0': m0, 'm-0-2': m2 })[id] || null,
    document: {
      activeElement: null,
      createElement: tag => tag === 'nav' ? nav : tailBtn,
      addEventListener(n, fn) { if (n === 'keydown') docKey.push(fn); },
      querySelector: () => null,
    },
  };
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/knots.js'), 'utf8'), sandbox, { filename: 'ui/knots.js' });
  mainScroll.forEach(fn => fn());

  // Two messages are two beads, and the one you read at has the colour of its AI.
  assert.deepEqual(beads.filter(b => +b.style.opacity > 0).map(b => b.className), ['claude', 'claude']);

  const inThreadEl = { closest: s => s.includes('.thv') ? {} : null };
  // Inside thread view: Alt+ArrowDown and Alt+End are skipped.
  sandbox.document.activeElement = inThreadEl;
  let prev = false;
  docKey[0]({ key: 'ArrowDown', altKey: true, ctrlKey: false, shiftKey: false, target: inThreadEl, preventDefault() { prev = true; } });
  assert.equal(prev, false);
  assert.equal(brought.length, 0);
  docKey[1]({ key: 'End', altKey: true, ctrlKey: false, target: inThreadEl, preventDefault() { prev = true; } });
  assert.equal(prev, false);
  assert.equal(main.scrollTop, 0);

  // Inside main message box (#ask): both Alt+ArrowDown and Alt+End still work.
  sandbox.document.activeElement = askEl;
  docKey[0]({ key: 'ArrowDown', altKey: true, ctrlKey: false, shiftKey: false, target: askEl, preventDefault() { prev = true; } });
  assert.equal(prev, true);
  assert.equal(brought.length, 1);
  prev = false;
  docKey[1]({ key: 'End', altKey: true, ctrlKey: false, target: askEl, preventDefault() { prev = true; } });
  assert.equal(prev, true);
  assert.equal(main.scrollTop, 1e7);
});

test('composer.js failed long paste inserts at original spot if unchanged, or at end if editor changed', async () => {
  const createTextNode = t => ({
    nodeType: 3, data: String(t), parentNode: null,
    get textContent() { return this.data; },
    replaceData(at, del, ins) { this.data = this.data.slice(0, at) + ins + this.data.slice(at + del); },
    remove() { const p = this.parentNode; if (p) { const i = p.childNodes.indexOf(this); if (i >= 0) p.childNodes.splice(i, 1); this.parentNode = null; } },
  });
  const makeNode = tag => ({
    nodeName: tag.toUpperCase(), nodeType: 1, className: '', dataset: {}, style: {}, childNodes: [], parentNode: null,
    get firstChild() { return this.childNodes[0] || null; },
    get textContent() { return this.childNodes.map(c => c.textContent).join(''); },
    set textContent(v) { this.replaceChildren(createTextNode(v)); },
    insertBefore(n, ref) { n.parentNode = this; const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); return n; },
    replaceChildren(...kids) { this.childNodes = kids; kids.forEach(k => { k.parentNode = this; }); },
    remove() { const p = this.parentNode; if (p) { const i = p.childNodes.indexOf(this); if (i >= 0) p.childNodes.splice(i, 1); this.parentNode = null; } },
  });
  class FakeHTMLElement {
    constructor() { this.childNodes = []; this.isConnected = true; }
    toggleAttribute() {} setAttribute() {} getAttribute() { return ''; } addEventListener() {} dispatchEvent() {}
    insertBefore(n, ref) { n.parentNode = this; const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); return n; }
    replaceChildren(...kids) { this.childNodes = kids; kids.forEach(k => { k.parentNode = this; }); }
    contains() { return false; } focus() {}
  }
  let AskCls = null;
  const sandbox = {
    lights: () => '', console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Promise, Error, URL,
    HTMLElement: FakeHTMLElement,
    InputEvent: class InputEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    customElements: { define(n, cls) { if (n === 'plait-ask') AskCls = cls; } },
    localStorage: makeStorage(),
    esc: s => String(s ?? ''), ic: () => '',
    document: { activeElement: null, addEventListener() {}, getElementById: () => null, createElement: makeNode, createTextNode },
  };
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/composer.js'), 'utf8') + '\nthis.__c = composer;', sandbox, { filename: 'ui/composer.js' });

  const longText = 'L'.repeat(2000);

  // Unchanged text: even if caret moved, paste falls back to the original selection.
  let d = defer();
  sandbox.__c.setup({ onLongPaste: () => d.promise, note() {} });
  const a1 = new AskCls();
  a1.v = 'ab cd'; a1.s = 2; a1.e = 3;
  a1.take(longText);
  a1.s = 5; a1.e = 5;
  await Promise.resolve();
  d.reject(new Error('disk full'));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(a1.v, `ab${longText}cd`);
  assert.equal(a1.s, 2 + longText.length);

  // Changed text: appends at the end instead of splitting newer typing, keeping caret intact.
  d = defer();
  sandbox.__c.setup({ onLongPaste: () => d.promise, note() {} });
  const a2 = new AskCls();
  a2.v = 'hello'; a2.s = 5; a2.e = 5;
  a2.take(longText);
  a2.v = 'hello world'; a2.s = 3; a2.e = 3;
  await Promise.resolve();
  d.reject(new Error('disk full'));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(a2.v, `hello world\n${longText}`);
  assert.equal(a2.s, 3);
  assert.equal(a2.e, 3);
});

test('a thread with steps can be drawn: the real step functions of app.js fit how threads.js calls them', () => {
  const app = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8'), from = app.indexOf('const stepDetail ='), end = app.indexOf('function stepsText'); assert.ok(from > 0 && end > from);
  let drawn; const el = () => ({ className: '', style: {}, classList: makeClassList(), firstChild: null, lastChild: { textContent: '' }, setAttribute() {}, addEventListener() {}, remove() {}, append() {}, animate() {}, getBoundingClientRect: () => ({}) });
  const m = { r: 'aside', th: true, ref: 't1', ai: 'claude', part: 'P', q: 'q', t: 'Done.', at: 1, end: 2, log: [{ name: 'recall', t: 'sleep' }, { name: 'recall', t: 'memory' }, { say: 'Now I look closer.' }, { name: 'Read', t: 'a.md' }] };
  const form = { ...el(), firstChild: { ...el(), value: '' }, lastChild: el() }, box = { ...el(), children: [el(), form], parentElement: el(), scrollTop: 0, scrollHeight: 1, clientHeight: 1 };
  const sandbox = { lights: () => '', console, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, requestAnimationFrame() {}, ResizeObserver: class { observe() {} disconnect() {} }, I: {}, AI: { claude: 'Claude' }, S: { settings: {} }, R: { v: 'work', id: 'w' }, work: () => ({ id: 'w', segs: [{ ai: 'claude', m: [m] }] }), esc: String, ic: () => '', md: x => x, clip: x => x, usageLine: () => '', sync: (_, L) => { drawn = L.join(''); }, doing: x => ({ kind: x.name === 'recall' ? 'recall' : 'read', now: x.name === 'recall' ? 'Looking in the memory' : 'Reading', did: x.name === 'recall' ? 'Looked in the memory' : 'Read', what: x.name === 'recall' ? '' : x.t, icon: 'x' }), view: { showing: () => false, refresh() {} }, reduced: { matches: true }, document: { createElement: el, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [] } };
  for (const [k, v] of Object.entries(require('../ui/i18n'))) sandbox[k] = v;
  vm.createContext(sandbox); vm.runInContext(app.slice(from, end) + fs.readFileSync(path.join(__dirname, '../ui/threads.js'), 'utf8') + '\nthis.__th = threads;', sandbox); sandbox.__th.page({ th: 't1' }, box);
  const draw = o => { Object.assign(m, o); sandbox.__th.page({ th: 't1' }, box); return drawn; };
  // The button stands only under what the main AI does not know yet.
  const first = drawn; assert.doesNotMatch(draw({ told: 0 }), /thmain/, 'the report of its own task'); const talk = [{ r: 'you', t: 'and?' }, { r: 'ai', t: 'More.' }];
  assert.match(draw({ told: 0, say: talk }), /thmain" data-v="1"/); assert.doesNotMatch(drawn, /data-view="thmain" data-v="root"/);
  assert.doesNotMatch(draw({ told: 2 }), /thmain/); assert.match(drawn, /The main chat knows this/);
  assert.doesNotMatch(draw({ told: 2, say: [{ r: 'you', by: 'claude', t: 'next' }, { r: 'ai', t: 'Did it.' }] }), /thmain|knows this/, 'a next task from the main AI');
  assert.match(draw({ told: undefined, stopped: true, say: undefined }), /thmain" data-v="root"/, 'stopped before it could report');
  // While it searches, the live line says so and the list above does not repeat it.
  draw({ stopped: false, live: true, t: '', step: { name: 'recall', t: 'b' }, log: [{ name: 'Read', t: 'a.md' }, { name: 'recall', t: 'a' }, { name: 'recall', t: 'b' }] }); assert.doesNotMatch(drawn, /Looked in the memory/); assert.equal(drawn.split('Looking in the memory: a, b').length, 2); assert.match(drawn, /a\.md/);
  drawn = first; assert.equal(drawn.split('Looked in the memory').length, 2, 'said once'); assert.match(drawn, /sleep, memory/); assert.ok(drawn.indexOf('memory') < drawn.indexOf('look closer') && drawn.indexOf('look closer') < drawn.indexOf('a.md'));
});

test('a long chat is drawn in bunches, and a new step touches only the last one', () => {
  const src = fs.readFileSync(path.join(__dirname, '../ui/shared.js'), 'utf8').split(/\r?\n/), part = n => src.find(l => l.startsWith(`function ${n}(`)); let put = 0;
  const node = () => ({ children: [], get childNodes() { return this.children; }, get lastChild() { const L = this.children; return { remove() { L.pop(); } }; }, set textContent(_) { this.children.length = 0; }, insertAdjacentHTML(_, h) { put++; this.children.push(Object.assign(node(), { h })); } });
  const box = { el: node(), Math, out: null }; vm.runInNewContext(`${part('sync')}\n${part('bunches')}\nout = bunches;`, box); const rows = n => Array.from({ length: n }, (_, i) => `<p>${i}</p>`), all = () => box.el.children.flatMap(b => b.children.map(x => x.h));
  box.out(box.el, rows(150)); assert.equal(box.el.children.length, 3); assert.deepEqual(all(), rows(150));
  put = 0; box.out(box.el, rows(151)); assert.equal(put, 1); assert.deepEqual(all(), rows(151));
  box.out(box.el, rows(61)); assert.deepEqual(all(), rows(61)); box.out(box.el, []); assert.equal(box.el.children.length, 1);
});
