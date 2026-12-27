// What changed between two texts, line by line.
function diff(a, b) {
  const A = a === '' ? [] : a.replace(/\r\n/g, '\n').split('\n'), B = b === '' ? [] : b.replace(/\r\n/g, '\n').split('\n');
  let s = 0, e = 0; while (s < A.length && s < B.length && A[s] === B[s]) s++;
  while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const x = A.slice(s, A.length - e), y = B.slice(s, B.length - e), mid = [];
  // shortcut: a very large rewrite is shown as all old, then all new lines, use a linear-space diff if that ever matters
  if (x.length * y.length > 4e6) mid.push(...x.map(t => ['-', t]), ...y.map(t => ['+', t]));
  else {
    const w = y.length + 1, L = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i * w + j] = x[i] === y[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    let i = 0, j = 0; while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { mid.push([' ', x[i++]]); j++; } else if (j >= y.length || (i < x.length && L[(i + 1) * w + j] >= L[i * w + j + 1])) mid.push(['-', x[i++]]); else mid.push(['+', y[j++]]);
    }
  }
  const all = [...A.slice(0, s).map(t => [' ', t]), ...mid, ...A.slice(A.length - e).map(t => [' ', t])], near = new Set();
  all.forEach(([k], i) => { if (k !== ' ') for (let n = i - 3; n <= i + 3; n++) near.add(n); });
  const lines = []; let gap = false; all.forEach((l, i) => { if (near.has(i)) { if (gap && lines.length) lines.push(['~', '']); gap = false; lines.push(l); } else gap = true; });
  return { add: mid.filter(l => l[0] === '+').length, del: mid.filter(l => l[0] === '-').length, lines };
}
module.exports = { diff };
