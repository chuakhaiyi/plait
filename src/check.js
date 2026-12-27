// Runs the check the user gave for a folder, such as "npm test", and keeps the end of what it prints.
const { spawn } = require('node:child_process'), { kill } = require('./ais');

// Resolves to { ok, out }. started(stop) hands over a way to end it.
const run = (command, cwd, started = () => {}, ms = 600000) => new Promise(done => {
  const child = spawn(command, { cwd, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', why = '';
  const add = d => { out = (out + d).slice(-20000); }; child.stdout.setEncoding('utf8').on('data', add); child.stderr.setEncoding('utf8').on('data', add);
  const stop = text => { why ||= text; kill(child); }, t = setTimeout(() => stop('Stopped after ten minutes.'), ms); started(() => stop('Stopped.'));
  const end = ok => { clearTimeout(t); done({ ok: ok && !why, out: (out.trim().slice(-8000) + (why ? `\n${why}` : '')).trim() }); };
  child.on('error', e => { why ||= e.message; end(false); }).on('close', code => end(code === 0));
});
module.exports = { run };
