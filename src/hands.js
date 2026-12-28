// Three ways to let every AI work in a browser or in Windows programs. Made by others and started only when the user set them up.
// The versions are fixed to the ones that were tried, so that a new one never arrives by itself. Raise them on purpose.
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const at = p => [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, p)).find(f => fs.existsSync(f));
// Every browser tells Windows where it is. The tool can drive those built like Chrome, such as Brave, Vivaldi or Helium, but not Firefox.
const KIN = /^"?([a-z]:\\[^"]*\\(?:chrome|msedge|brave|vivaldi|chromium|thorium)\.exe)"?/i;
const kin = text => [...String(text).matchAll(/REG_(?:EXPAND_)?SZ\s+(.+)/g)].map(m => KIN.exec(m[1].trim())?.[1]).filter(Boolean);
function listed() {
  for (const h of ['HKCU', 'HKLM']) { try { const f = kin(execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), ['query', `${h}\\SOFTWARE\\Clients\\StartMenuInternet`, '/s', '/ve'], { encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] })).find(x => fs.existsSync(x)); if (f) return f; } catch { /* no list there */ } }
}
const main = () => at('Google/Chrome/Application/chrome.exe') ? 'chrome' : at('Microsoft/Edge/Application/msedge.exe') ? 'msedge' : '';
// A window of its own: Edge first, so that it is easy to tell from the browser most people use.
function own() { if (at('Microsoft/Edge/Application/msedge.exe')) return ['--browser', 'msedge']; if (main()) return ['--browser', 'chrome']; const f = process.platform === 'win32' && listed(); return f ? ['--browser', 'chrome', '--executable-path', f] : null; }
const web = ['-y', '@playwright/mcp@0.0.88'];
// hide: tools that would run any code in one step. The AIs have commands of their own, which show you each command first.
const HANDS = {
  browser: { name: 'Browser window', need: 'node', command: 'npx', args: () => [...web, ...(own() || ['--browser', 'msedge'])], lacks: () => own() ? '' : 'This needs a browser such as Edge, Chrome or Brave, and none was found on this computer. Install one, then press Set up again.', hide: ['browser_run_code_unsafe'] },
  mine: { name: 'Your browser', need: 'node', command: 'npx', args: () => [...web, '--extension', '--browser', main() || 'msedge'], lacks: () => main() ? '' : 'This works only with Chrome or Edge, and neither was found on this computer. “A browser window of its own” also works with other browsers.', hide: ['browser_run_code_unsafe'] },
  windows: { name: 'Windows programs', need: 'uv', command: 'uvx', args: () => ['windows-mcp==0.9.1', 'serve', '--exclude-tools', 'PowerShell,Registry,FileSystem,Process'], hide: ['PowerShell', 'Registry', 'FileSystem', 'Process'], env: { ANONYMIZED_TELEMETRY: 'false' } },
};
// What is kept in the settings names only which one it is. The command always comes from here, never from a backup.
const entry = (k, on = true) => { const h = HANDS[k]; return { id: 'hands-' + k, hands: k, name: h.name, command: h.command, args: h.args(), on }; };
const renew = list => (list || []).filter(m => !m.hands || HANDS[m.hands]).map(m => m.hands ? entry(m.hands, m.on) : m);
module.exports = { HANDS, entry, renew, kin };
