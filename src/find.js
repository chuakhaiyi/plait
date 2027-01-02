// Where the vendors' programs are on this computer, also right after they were installed: Windows tells only programs started later about new folders.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const PROGRAM = { claude: 'claude', chatgpt: 'codex', gemini: 'agy', opencode: 'opencode' };
const PACK = { claude: /^Anthropic\.ClaudeCode_/, codex: /^OpenAI\.Codex_/, agy: /^Google\.AntigravityCLI_/, opencode: /^(Anomaly|SST)\.OpenCode_/i };
const at = (base, ...x) => base && path.isAbsolute(base) ? path.join(base, ...x) : '', local = (...x) => at(process.env.LOCALAPPDATA, ...x);
// The folders the official installers use.
const usual = () => [path.join(os.homedir(), '.local', 'bin'), local('Programs', 'OpenAI', 'Codex', 'bin'), at(process.env.CODEX_INSTALL_DIR), local('agy', 'bin'), at(process.env.APPDATA, 'npm'), local('Microsoft', 'WinGet', 'Links'), at(process.env.ProgramFiles, 'WinGet', 'Links')].filter(Boolean);

// Codex comes from winget as a folder of several programs, none of them called codex.exe. Its own list says which one is Codex.
// Any other codex-*.exe is a helper: started by mistake, it answers only "For more information, try '--help'."
function codexIn(dir) {
  let main; try { main = JSON.parse(fs.readFileSync(path.join(dir, 'codex-package.json'), 'utf8')).entrypoint; } catch { /* older packages have no list */ }
  const cpu = process.env.PROCESSOR_ARCHITEW6432 === 'ARM64' || process.arch === 'arm64' ? ['aarch64', 'x86_64'] : ['x86_64', 'aarch64'];
  return [typeof main === 'string' && main === path.basename(main) && /^codex[\w-]*\.exe$/i.test(main) ? main : '', ...cpu.map(c => `codex-${c}-pc-windows-msvc.exe`)].filter(Boolean).map(f => path.join(dir, f)).find(f => fs.existsSync(f));
}
function packed(name) {
  const all = local('Microsoft', 'WinGet', 'Packages'); if (process.platform !== 'win32' || !all || !PACK[name]) return null;
  let L; try { L = fs.readdirSync(all).filter(d => PACK[name].test(d)); } catch { return null; }
  for (const d of L) { const dir = path.join(all, d), exe = path.join(dir, name + '.exe'), f = fs.existsSync(exe) ? exe : name === 'codex' ? codexIn(dir) : null; if (f) return f; } return null;
}
// The OpenCode that Plait works with. Version 2 dropped commands Plait needs, so this one is kept beside whatever else is installed.
const OPENCODE = '1.19.5', ownCode = () => local('plait-programs', 'opencode-' + OPENCODE, 'opencode.exe');
// By its full path, or a node.exe in the project folder would be started instead.
const nodeIn = dirs => dirs.map(d => path.join(d, process.platform === 'win32' ? 'node.exe' : 'node')).find(f => fs.existsSync(f)) || 'node';
function find(name) {
  if (name === 'opencode' && ownCode() && fs.existsSync(ownCode())) return [ownCode()];
  const dirs = [...new Set([...(process.env.PATH || '').split(path.delimiter).filter(path.isAbsolute), ...usual()])];
  for (const d of dirs) {
    const exe = path.join(d, name + (process.platform === 'win32' ? '.exe' : '')); if (fs.existsSync(exe)) return [exe];
    const js = path.join(d, 'node_modules', '@openai', 'codex', 'bin', 'codex.js'); if (name === 'codex' && fs.existsSync(js)) return [nodeIn(dirs), js];
    if (name === 'opencode') for (const p of ['opencode-ai', '@opencode/cli']) { const oc = path.join(d, 'node_modules', p, 'bin', 'opencode.exe'); if (fs.existsSync(oc)) return [oc]; }
  }
  const f = packed(name); return f ? [f] : null;
}
// Without a right that only developers have, winget cannot give Codex its short name. Then "codex" is not found in a terminal, so the name is added here.
function nameCodex() { const f = packed('codex'); if (!f || path.basename(f).toLowerCase() === 'codex.exe') return false; try { fs.linkSync(f, path.join(path.dirname(f), 'codex.exe')); return true; } catch { return false; } }
module.exports = { find, PROGRAM, packed, codexIn, nameCodex, usual, OPENCODE, ownCode };
