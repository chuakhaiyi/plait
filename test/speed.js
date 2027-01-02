// For speed tests. Measured against a fixed calculation on the same computer at the same moment, so that a busy or hot one slows both and says nothing.
const cpu = f => { const t = process.threadCpuUsage(); f(); const u = process.threadCpuUsage(t); return (u.user + u.system) / 1000; };
function yard() { const n = 1500, p = Float64Array.from({ length: n * 3 }, (_, i) => Math.sin(i) * 50); let sum = 0; for (let k = 0; k < 100; k++) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const x = p[i * 3] - p[j * 3], y = p[i * 3 + 1] - p[j * 3 + 1], z = p[i * 3 + 2] - p[j * 3 + 2]; sum += 1 / Math.sqrt(x * x + y * y + z * z + 1); } return sum; }
module.exports = { cpu, yard };
