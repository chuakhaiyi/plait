// Per-chat remembered AI, model persistence across navigation, and Settings compactFlip / Thanks drop-down state.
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

function bootApp({ storage = makeStorage(), worksList, settingsOverride = {} } = {}) {
  let onEv = () => {}, lastPop = null;
  const savedSettings = [], sentCalls = [];
  const elMap = new Map();
  const makeEl = (id = '') => {
    const el = {
      id, value: '', innerHTML: '', textContent: '', className: '', disabled: false, open: false, dataset: {}, style: { setProperty() {} },
      scrollTop: 0, scrollHeight: 0, clientHeight: 0, firstElementChild: null,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute() {}, getAttribute() { return ''; }, removeAttribute() {},
      addEventListener() {}, focus() {}, select() {}, close() {}, showModal() {}, refresh() {}, setSelectionRange() {},
      closest() { return null; }, querySelector: () => makeEl(), querySelectorAll: () => [],
    };
    el.firstElementChild = { classList: el.classList };
    return el;
  };
  for (const id of ['ask', 'aiB', 'spB', 'permB', 'est', 'redo', 'clips', 'ments', 'why', 'slash', 'pop', 'main', 'find', 'q', 'hits', 'toast', 'notes', 'brief', 'mdl', 'nav', 'who']) elMap.set(id, makeEl(id));
  const compEl = makeEl('comp');
  compEl.querySelector = () => makeEl('send');
  elMap.get('ask').closest = () => compEl;

  const state = {
    settings: {
      theme: 'light', slim: false, group: 'label', labels: [], spaces: [{ id: 'sp1', name: 'Study', icon: 'leaf', h: 120, ai: 'claude' }],
      order: ['claude', 'chatgpt', 'gemini'], models: { claude: '', chatgpt: 'gpt-5', gemini: '' }, effort: {}, load: {}, off: {}, custom: [], skills: [], tiers: {}, mcp: [],
      web: 'allow', screen: false, keep: [], tint: 240, tintc: '1', accent: 195, depth: '1', hues: {}, marks: {}, about: '', relay: 'ask', history: 'normal',
      compact: 'auto', compactOf: {}, threads: 'auto', edits: 'ask', enter: 'enter', suggest: true, notify: true, notifyDone: true, notifyWin: true, notifySound: true, zoom: '1', still: false, sync: {}, root: '',
      ...settingsOverride,
    },
    info: {
      claude: { state: 'ready', windows: [], models: [{ id: '', name: 'Default' }, { id: 'sonnet', name: 'Sonnet' }], commands: [] },
      chatgpt: { state: 'ready', windows: [], models: [{ id: 'gpt-5', name: 'GPT-5' }, { id: 'gpt-6-luna', name: 'GPT-6 Luna' }], commands: [] },
      gemini: { state: 'ready', windows: [], models: [{ id: 'gemini-pro', name: 'Gemini Pro' }], commands: [] },
    },
    spent: {}, busy: [], asks: [], autos: [], bin: [], chats: { claude: [], chatgpt: [], gemini: [] },
    works: worksList || [
      { id: 'w1', t: 'First', sp: 'sp1', created: 100, at: 100, files: [], segs: [{ ai: 'claude', m: [{ r: 'you', t: 'hi', at: 100 }, { r: 'ai', t: 'hello', at: 101 }] }] },
      { id: 'w2', t: 'Second', sp: 'sp1', created: 200, at: 200, files: [], segs: [{ ai: 'gemini', m: [{ r: 'you', t: 'yo', at: 200 }, { r: 'ai', t: 'hey', at: 201 }] }] },
    ],
  };

  const sandbox = {
    console, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Promise, Error, URL, crypto: globalThis.crypto,
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: fn => fn(),
    localStorage: storage,
    matchMedia: () => ({ matches: false, addEventListener() {}, onchange: null }),
    addEventListener() {},
    document: {
      documentElement: { dataset: {}, classList: { toggle() {} }, style: { setProperty() {} }, addEventListener() {} },
      body: { classList: { toggle() {} } },
      hasFocus: () => true,
      addEventListener() {},
      querySelector: s => s === '.send' ? makeEl('send') : s === '.comp' ? compEl : null,
      querySelectorAll: () => [],
    },
    $: id => elMap.get(id) || null,
    esc: s => String(s ?? ''), errorText: e => String(e?.message || e), PROG: {}, mention: { ...require('../ui/mention'), tags: () => '', sent: () => '' },
    BUILT: ['claude', 'chatgpt', 'gemini'],
    AI: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' },
    I: { claude: 'c', chatgpt: 'g', gemini: 'm' },
    SP: ['leaf'], HUE: [120], LOGO: '',
    ic: () => '', setAIs() {}, slug: s => String(s || '').toLowerCase(),
    modelOps: () => '', connectText: () => '', joinBtn: () => '',
    op: (v, i, n) => `<option data-p="${v}">${n}</option>`,
    pop(el, html, fn) { lastPop = { el, html, fn }; },
    shut() {}, toast() {}, sure: async () => true,
    draw() {}, nav() {}, redraw() {}, part() {}, paintNow() {}, applyLook() {},
    composer: { html: () => '', cards() {}, setup() {}, token: () => null },
    askBox: { known: () => false },
    gauge: { html: '', paint() {}, news() {} },
    memory: { has: () => false, load() {}, on() {}, act: {}, tab: () => '', leave() {}, peek: () => '' },
    view: { on() {}, draw() {}, tick() {}, close: () => false, thread() {}, file() {} },
    teams: { paint() {}, run: () => [], frame: () => '', reveal() {}, act: {} }, threads: { paint() {}, soon() {} },
    side: { soon() {}, act: {}, draw() {}, leave() {}, button: () => '' }, toEnd() {}, sizeBunches() {}, bunches() {}, knots: { act: {}, draw() {} }, tail: { act: {}, draw() {} },
    settingsPage() {}, toolsPage() {}, autosPage() {}, webChats: { news() {}, page: () => '' },
    syncPage() {}, binPage() {}, blend(el, h) { el.innerHTML = h; }, cord: () => '', ribbon: () => '', bend: () => '', lanes: () => '', rule: '',
    setAct: {}, toolAct: {}, appAct: {}, handsAct: {}, moreAct: {}, autoAct: {}, reading: { act: {}, mend: x => x, grow() {}, clean() {} },
    again: () => false, plaitCmds: () => [], winButtons() {}, rightClick() {}, joinNews() {},
    longs: { wrap: x => x, keep() {}, line: x => x }, shots: { row: () => '' }, filesCard: () => '', diffView: () => '', patch: () => '',
    about: () => '', finder() {}, unfind: () => false, unlook() {}, land() {}, jump: null, rowMenu() {}, rich() {}, exportMenu() {}, sources: () => '',
    nowPage: { needs: () => 0, show() {}, look() {}, page() {}, act: {} }, usagePage: { page() {}, act: {} }, coord: { choice: () => '', on: () => false, chat: () => '', panel: () => '', mine: () => false, jobs: () => [], news() {}, act: {} }, tidy: x => x, md: x => x, autoCard: () => '', sync() {}, seatsNow: () => null, settle() {}, inFront() {}, firstAIs: () => '', sec: () => '', thread: () => [], body: () => [], askCard: () => '', limitCard: () => '',
    marked: { lexer: () => [] }, DOMPurify: { sanitize: x => x },
    lift: null, held: new Set(), strands: () => '',
    localStorage: storage,
    plait: {
      on(fn) { onEv = fn; },
      state: async () => structuredClone(state),
      settings: async s => { savedSettings.push(structuredClone(s)); },
      open: async id => { const w = state.works.find(x => x.id === id); if (w) onEv('open', structuredClone(w)); },
      preview: async () => ({ count: 0, tokens: 0, older: 0 }),
      front: async () => {},
      send: async x => {
        sentCalls.push(x);
        const w = state.works.find(k => k.id === x.id);
        if (w) w.segs.push({ ai: x.ai, m: [{ r: 'you', t: x.text, at: Date.now() }] });
        return x.id || 'w-new';
      },
      remove: async id => { state.works = state.works.filter(x => x.id !== id); onEv('gone', id); return { id, sp: 'sp1' }; },
      takeBack: async () => ({ text: 'held', files: [], ai: 'chatgpt' }),
      edit: async () => {},
      cleanPastes() {},
    },
  };
  sandbox.window = sandbox;
  for (const [k, v] of Object.entries(require('../ui/i18n'))) if (!(k in sandbox)) sandbox[k] = v;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8') + '\nthis.__test = { plan, act, send, getR: () => R, getS: () => S, getPick: () => pick, getMdl: () => $("mdl"), emit: (t, d) => onEv(t, d) };', sandbox, { filename: 'ui/app.js' });
  sandbox.__test.getLastPop = () => lastPop;
  return { sandbox, t: sandbox.__test, storage, savedSettings, sentCalls, elMap };
}

test('remembered AI and model survive navigating to Settings, a space, home, another chat, and restart', async () => {
  const storage = makeStorage();
  const app = bootApp({ storage });
  await new Promise(r => setTimeout(r, 10));

  // Open w1 (last AI is claude), switch AI to chatgpt and change chatgpt's model.
  await app.t.act.work('w1');
  assert.equal(app.t.plan().ai, 'claude');
  app.t.act.ai('', {});
  app.t.getLastPop().fn('chatgpt');
  assert.equal(app.t.plan().ai, 'chatgpt');

  // Open AI menu again (now on chatgpt) and change its model.
  app.t.act.ai('', {});
  app.t.getMdl().onchange({ target: { value: 'gpt-6-luna' } });
  assert.equal(app.t.getS().settings.models.chatgpt, 'gpt-6-luna');
  assert.equal(app.savedSettings.at(-1).models.chatgpt, 'gpt-6-luna');

  // Visit Settings, a space, home, and another chat (w2) — w1's choice must never leak.
  app.t.act.settings();
  app.t.act.space('sp1');
  assert.equal(app.t.plan().ai, 'claude', 'space uses space default, not w1 choice');
  app.t.act.home();
  assert.equal(app.t.plan().ai, 'claude', 'home uses default, not w1 choice');
  await app.t.act.work('w2');
  assert.equal(app.t.plan().ai, 'gemini', 'w2 keeps its own last AI');

  // Return to w1: both remembered AI and chatgpt's model survive.
  await app.t.act.work('w1');
  assert.equal(app.t.plan().ai, 'chatgpt');
  assert.equal(app.t.getS().settings.models.chatgpt, 'gpt-6-luna');

  // Restart Plait (fresh vm instance with same localStorage and persisted settings).
  const restarted = bootApp({ storage, settingsOverride: { models: app.savedSettings.at(-1).models } });
  await new Promise(r => setTimeout(r, 10));
  await restarted.t.act.work('w1');
  assert.equal(restarted.t.plan().ai, 'chatgpt', 'remembered AI survives restart');
  assert.equal(restarted.t.getS().settings.models.chatgpt, 'gpt-6-luna', 'model survives restart');

  // If the remembered AI becomes unusable (turned off), plan() falls back cleanly.
  restarted.t.getS().settings.off.chatgpt = true;
  assert.equal(restarted.t.plan().ai, 'claude');
  restarted.t.getS().settings.off.chatgpt = false;
  assert.equal(restarted.t.plan().ai, 'chatgpt');

  // Handing over via cont() must not let the old remembered choice override the new AI.
  restarted.elMap.get('brief').value = 'handover summary';
  await restarted.t.act.cont('gemini');
  await restarted.t.act.work('w2');
  await restarted.t.act.work('w1');
  assert.equal(restarted.t.plan().ai, 'gemini');
});

test('remembered AI is set on take-back, cleared on send, and forgotten when a chat is deleted', async () => {
  const storage = makeStorage();
  const app = bootApp({ storage });
  await new Promise(r => setTimeout(r, 10));

  await app.t.act.work('w1');
  await app.t.act.backNow('q1');
  assert.equal(app.t.plan().ai, 'chatgpt', 'takeBack remembers q.ai');
  app.t.act.home();
  await app.t.act.work('w1');
  assert.equal(app.t.plan().ai, 'chatgpt', 'remembered after takeBack and navigation');

  // Sending clears the remembered choice (last(w) becomes the AI sent to).
  app.elMap.get('ask').value = 'next question';
  await app.t.send();
  assert.equal(JSON.parse(storage.chatAi || '{}').w1, undefined);

  // Switch again on w2, then delete w2: choice is forgotten.
  await app.t.act.work('w2');
  app.t.act.ai('', {});
  app.t.getLastPop().fn('chatgpt');
  assert.equal(JSON.parse(storage.chatAi).w2.ai, 'chatgpt');
  await app.t.act.drop('w2');
  assert.equal(JSON.parse(storage.chatAi || '{}').w2, undefined);
});
