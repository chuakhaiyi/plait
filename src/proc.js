// Windows' own programs, always by their full path: by name alone, Windows would first take one that lies in the project folder.
const { execFile } = require('node:child_process'), path = require('node:path');
const system = (...x) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...x), powershell = () => system('WindowsPowerShell', 'v1.0', 'powershell.exe');
// Programs start helpers of their own, so the whole tree ends.
function kill(child) {
  if (!child?.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') execFile(system('taskkill.exe'), ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else child.kill();
}
module.exports = { system, powershell, kill };
