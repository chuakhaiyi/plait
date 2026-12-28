// Three ways to let every AI work in a browser or in Windows programs. Made by others and started only when the user set them up.
// The versions are fixed to the ones that were tried, so that a new one never arrives by itself. Raise them on purpose.
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');

const at = p => [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, p)).find(f => fs.existsSync(f));
// Every browser tells Windows where it is. Playwright can drive any Chromium-based browser (Chrome, Edge, Brave, Vivaldi, Opera, Arc, Helium, etc.), not Firefox/Zen.
const KIN = /^"?([a-z]:\\[^"]*\\(?:chrome|msedge|brave|vivaldi|opera|launcher|arc|helium|chromium|thorium|comet|dia)\.exe)"?/i;
const kin = text => [...String(text).matchAll(/REG_(?:EXPAND_)?SZ\s+(.+)/g)].map(m => KIN.exec(m[1].trim())?.[1]).filter(Boolean);
const reg = args => { try { return execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), args, { encoding: 'utf8', windowsHide: true, timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

const KNOWN = [
  'Google/Chrome/Application/chrome.exe',
  'Microsoft/Edge/Application/msedge.exe',
  'BraveSoftware/Brave-Browser/Application/brave.exe',
  'Vivaldi/Application/vivaldi.exe',
  'Programs/Opera/opera.exe',
  'Programs/Opera GX/opera.exe',
  'imput/Helium/Application/chrome.exe',
];
// The user's own default browser in Windows, when it is Chromium-based.
function defaultBrowser() {
  if (process.platform !== 'win32') return null;
  const prog = /ProgId\s+REG_SZ\s+(\S+)/i.exec(reg(['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId']))?.[1];
  if (!prog) return null;
  for (const h of ['HKCU', 'HKLM']) {
    const f = kin(reg(['query', `${h}\\Software\\Classes\\${prog}\\shell\\open\\command`, '/ve'])).find(x => fs.existsSync(x));
    if (f) return f;
  }
  return null;
}
function listed() {
  for (const h of ['HKCU', 'HKLM']) {
    const f = kin(reg(['query', `${h}\\SOFTWARE\\Clients\\StartMenuInternet`, '/s', '/ve'])).find(x => fs.existsSync(x));
    if (f) return f;
  }
  for (const p of KNOWN) { const f = at(p); if (f) return f; }
  return null;
}
function browserFlags(exe) {
  if (!exe) return null;
  const low = exe.toLowerCase();
  if (low.endsWith('\\msedge.exe') && at('Microsoft/Edge/Application/msedge.exe')?.toLowerCase() === low) return ['--browser', 'msedge'];
  if (low.endsWith('\\chrome.exe') && at('Google/Chrome/Application/chrome.exe')?.toLowerCase() === low) return ['--browser', 'chrome'];
  return ['--browser', 'chrome', '--executable-path', exe];
}
// A window of its own: Edge first so it is easy to tell from the browser most people use, then any Chromium-based browser.
function own() {
  if (at('Microsoft/Edge/Application/msedge.exe')) return ['--browser', 'msedge'];
  if (at('Google/Chrome/Application/chrome.exe')) return ['--browser', 'chrome'];
  return browserFlags(process.platform === 'win32' ? defaultBrowser() || listed() : null);
}
// Your own browser: prefers the user's own default Chromium browser (Chrome, Edge, Brave, Vivaldi, Opera, Helium, etc.), then any installed Chromium browser.
function mine() {
  if (process.platform === 'win32') {
    const def = browserFlags(defaultBrowser()); if (def) return def;
    const any = browserFlags(listed()); if (any) return any;
  }
  if (at('Google/Chrome/Application/chrome.exe')) return ['--browser', 'chrome'];
  if (at('Microsoft/Edge/Application/msedge.exe')) return ['--browser', 'msedge'];
  return null;
}

const { newer } = require('./update');
const SEMVER = /^\d+\.\d+\.\d+$/;
const pickVer = (base, custom) => custom && SEMVER.test(custom) && newer(custom, base) ? custom : base;
const web = v => ['-y', `@playwright/mcp@${v}`, '--codegen', 'none', '--timeout-settle', '150'];
// hide: tools that run arbitrary code or bloat the tool schema without helping everyday tasks.
const HANDS = {
  browser: {
    name: 'Browser window', need: 'node', command: 'npx', pkg: '@playwright/mcp', registry: 'npm', ver: '0.0.88',
    args: ver => [...web(pickVer('0.0.88', ver)), ...(own() || ['--browser', 'msedge'])],
    lacks: () => own() ? '' : 'This needs a Chromium-based browser such as Edge, Chrome, Brave, Vivaldi or Helium, and none was found on this computer. Install one, then press Set up again.',
    hide: ['browser_run_code_unsafe', 'browser_install', 'browser_generate_locator'],
  },
  mine: {
    name: 'Your browser', need: 'node', command: 'npx', pkg: '@playwright/mcp', registry: 'npm', ver: '0.0.88',
    args: ver => [...web(pickVer('0.0.88', ver)), '--extension', '--background', ...(mine() || ['--browser', 'msedge'])],
    lacks: () => mine() ? '' : 'This works with any Chromium-based browser (Chrome, Edge, Brave, Vivaldi, Opera, Helium, etc.) that supports Chrome Web Store extensions, and none was found on this computer. Firefox and Zen are not supported by the Playwright Extension.',
    hide: ['browser_run_code_unsafe', 'browser_install', 'browser_generate_locator'],
  },
  windows: {
    name: 'Windows programs', need: 'uv', command: 'uvx', pkg: 'windows-mcp', registry: 'pypi', ver: '0.9.1',
    args: ver => [`windows-mcp==${pickVer('0.9.1', ver)}`, 'serve', '--no-control', '--exclude-tools', 'PowerShell,Registry,FileSystem,Process,ControlStatus'],
    hide: ['PowerShell', 'Registry', 'FileSystem', 'Process', 'ControlStatus'],
    env: {
      ANONYMIZED_TELEMETRY: 'false',
      WINDOWS_MCP_DISABLE_FLASH: '1',
      WINDOWS_MCP_MAX_IMAGE_SIZE: '1280x720',
      WINDOWS_MCP_MAX_TREE_ELEMENTS: '180',
    },
  },
};

/* ---------- token & speed compaction for computer-control tools ---------- */
const trimSentence = (s, n) => {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n), dot = cut.lastIndexOf('. ');
  return dot > n * .45 ? cut.slice(0, dot + 1) : cut.trimEnd() + '…';
};
function compactSchema(schema) {
  if (!schema || typeof schema !== 'object') return { type: 'object' };
  const out = { ...schema };
  if (out.properties && typeof out.properties === 'object') {
    out.properties = Object.fromEntries(Object.entries(out.properties).map(([k, v]) => [k, v && typeof v === 'object' ? { ...v, ...(v.description ? { description: trimSentence(v.description, 85) } : {}) } : v]));
  }
  return out;
}
const compactTool = t => ({ name: t.name, description: trimSentence(t.description, 160), inputSchema: compactSchema(t.inputSchema) });

function shrinkPng(b64) {
  try {
    const { nativeImage } = require('electron');
    if (!nativeImage) return null;
    let img = nativeImage.createFromBuffer(Buffer.from(b64, 'base64'));
    if (img.isEmpty()) return null;
    const sz = img.getSize();
    if (sz.width > 1024) img = img.resize({ width: 1024 });
    return { data: img.toJPEG(72).toString('base64'), mimeType: 'image/jpeg' };
  } catch { return null; }
}
function compactPlaywrightText(text, state) {
  // Drop code echo blocks if present, collapse empty generic wrappers, and deduplicate unchanged snapshots.
  let t = text.replace(/### Ran Playwright code\s*```[\s\S]*?```\s*/g, '').replace(/\r\n/g, '\n');
  t = t.split('\n').filter(l => !/^\s*-\s*generic(?:\s+\[ref=\w+\])?:\s*$/.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const snapIdx = t.indexOf('### Page state');
  if (snapIdx >= 0 && state) {
    const body = t.slice(snapIdx);
    if (state.lastSnap === body) return t.slice(0, snapIdx).trim() + '\n(Page unchanged since last snapshot.)';
    state.lastSnap = body;
  }
  if (t.length > 7500) t = t.slice(0, 7400).trimEnd() + '\n…(snapshot trimmed to save tokens)';
  return t;
}
function compactWindowsText(text) {
  let t = text.replace(/\r\n/g, '\n');
  // Condense the long coordinate-scaling tutorial into one crisp line.
  t = t.replace(/Screenshot Coordinate Scale:\s*([\d.]+)\s*—[^\n]*\n?/g, 'Scale: $1x (multiply image coords by $1)\n');
  t = t.replace(/Screenshot Origin:\s*(\([^)]+\))\s*—[^\n]*\n?/g, 'Origin: $1\n');
  t = t.replace(/^(?:Coordinate Space|UI Tree Scope|Screenshot Backend|UI Tree: Skipped)[^\n]*\n?/gm, '');
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > 7500) t = t.slice(0, 7400).trimEnd() + '\n…(UI tree trimmed to save tokens; pass region=[l,t,r,b] or use window_bg)';
  return t;
}
function compactResult(kind, res, state) {
  if (!res || !Array.isArray(res.content)) return res;
  const content = res.content.map(c => {
    if (c?.type === 'text' && typeof c.text === 'string') {
      const text = kind === 'windows' ? compactWindowsText(c.text) : compactPlaywrightText(c.text, state);
      return { ...c, text };
    }
    if (c?.type === 'image' && c.mimeType === 'image/png' && typeof c.data === 'string') {
      const jpg = shrinkPng(c.data);
      return jpg ? { ...c, ...jpg } : c;
    }
    return c;
  });
  return { ...res, content };
}

/* ---------- checking external tool updates (npm & PyPI) ---------- */
function toolSpec(s, vers = {}) {
  if (!s || s.app) return null;
  if (s.hands && HANDS[s.hands]) {
    const h = HANDS[s.hands];
    return { id: s.id, pkg: h.pkg, registry: h.registry, current: pickVer(h.ver, vers[s.hands]) };
  }
  const cmd = path.basename(String(s.command || '')).toLowerCase().replace(/\.(cmd|exe|bat)$/, '');
  const args = Array.isArray(s.args) ? s.args : [];
  if (cmd === 'npx' || cmd === 'npm') {
    for (const a of args) {
      const m = /^((?:@[\w.-]+\/)?[\w.-]+)@(\d+\.\d+\.\d+)$/.exec(String(a));
      if (m) return { id: s.id, pkg: m[1], registry: 'npm', current: m[2] };
    }
  }
  if (cmd === 'uvx' || cmd === 'pipx') {
    for (const a of args) {
      const m = /^([\w.-]+)==(\d+\.\d+\.\d+)$/.exec(String(a));
      if (m) return { id: s.id, pkg: m[1], registry: 'pypi', current: m[2] };
    }
  }
  return null;
}
function bumpArgs(s, latest) {
  if (!SEMVER.test(String(latest || ''))) throw new Error('Invalid version.');
  const spec = toolSpec(s); if (!spec) throw new Error('This tool does not use a pinned package version.');
  const sep = spec.registry === 'npm' ? '@' : '==', old = `${spec.pkg}${sep}${spec.current}`, next = `${spec.pkg}${sep}${latest}`;
  return (s.args || []).map(a => a === old ? next : a);
}
async function latestOf(registry, pkg, get = fetch) {
  const url = registry === 'npm'
    ? `https://registry.npmjs.org/${encodeURIComponent(pkg).replace('%40', '@')}/latest`
    : `https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`;
  const r = await get(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  const v = String(registry === 'npm' ? j?.version : j?.info?.version || '').replace(/^v/, '');
  return SEMVER.test(v) ? v : '';
}
async function checkToolUpdates(list, vers = {}, get = fetch) {
  const specs = (list || []).map(s => toolSpec(s, vers)).filter(Boolean);
  if (!specs.length) return { state: 'latest', at: Date.now(), items: {}, count: 0, error: '' };
  const uniq = new Map();
  for (const x of specs) uniq.set(`${x.registry}:${x.pkg}`, x);
  const found = new Map(); let failed = 0;
  await Promise.all([...uniq.entries()].map(async ([k, x]) => {
    try { const v = await latestOf(x.registry, x.pkg, get); if (v) found.set(k, v); else failed++; }
    catch { failed++; }
  }));
  if (!found.size && failed) return { state: 'error', at: Date.now(), items: {}, count: 0, error: 'Could not reach the package registries to check for tool updates.' };
  const items = {}; let count = 0;
  for (const x of specs) {
    const latest = found.get(`${x.registry}:${x.pkg}`) || x.current;
    const hasUpdate = newer(latest, x.current);
    if (hasUpdate) count++;
    items[x.id] = { pkg: x.pkg, current: x.current, latest, hasUpdate };
  }
  return { state: count ? 'ready' : 'latest', at: Date.now(), items, count, error: '' };
}

// What is kept in the settings names only which one it is. The command always comes from here, never from a backup.
const entry = (k, on = true, ver) => { const h = HANDS[k]; return { id: 'hands-' + k, hands: k, name: h.name, command: h.command, args: h.args(ver), on }; };
const renew = (list, vers = {}) => (list || []).filter(m => !m.hands || HANDS[m.hands]).map(m => m.hands ? entry(m.hands, m.on, vers?.[m.hands]) : m);
module.exports = { HANDS, entry, renew, kin, compactTool, compactResult, toolSpec, bumpArgs, checkToolUpdates };
