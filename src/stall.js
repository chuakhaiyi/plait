// Notes when Plait's window could not answer for a while, and what ran then, so that the cause can be found. Kept on this computer: times and names of steps, never what was said.
const MOST = 40, SLOW = 60;
let steps = [];
// Runs fn and remembers its name when the part that holds the window up was slow.
function step(name, fn) { const t = performance.now(); try { return fn(); } finally { const ms = performance.now() - t; if (ms >= SLOW) { steps.push({ name, at: t, ms: Math.round(ms) }); if (steps.length > 60) steps.shift(); } } }
function watchStalls({ store, every = 250, most = 1000 }) {
  let last = performance.now(), cpu = process.cpuUsage();
  const t = setInterval(() => {
    const now = performance.now(), ms = Math.round(now - last - every), c = process.cpuUsage(cpu), from = last; last = now; cpu = process.cpuUsage();
    if (ms < most) return; const ran = steps.filter(s => s.at + s.ms >= from).map(({ name, ms }) => [name, ms]); steps = [];
    if (ms > 60000 && !ran.length) return; // the computer slept
    // busy: how long this program computed in that time. Far less than ms means that it waited for Windows.
    try { store.set('stalls', [...store.get('stalls', []), { at: Date.now(), ms, busy: Math.round((c.user + c.system) / 1000), ran }].slice(-MOST)); } catch { /* only a note */ }
  }, every); t.unref?.(); return () => clearInterval(t);
}
module.exports = { step, watchStalls };
