// Which pages of a PDF hold something that their text does not tell: pictures, charts, drawings, handwriting, scans. Those are shown to an AI as pictures, beside their text.
// The same question for slides and Word files is answered in office.js, where their parts are read.
// A page is never sorted into "typed" or "handwritten": most are both. What counts is only whether the text alone would leave something out. No AI is used for this.
const COST = 1500, EACH = 10, DIRECT = 20; // tokens a page costs as a picture (an estimate), the most one reader looks at, the most that go straight to the AI of the chat
const LITTLE = 20; // letters: a page with fewer has its content somewhere else

// What one page paints, from the list of operations of pdf.js. Gives { pics: [{ key, part, same }], strokes: [{ key, n }] }: pictures with the part of the page they cover, and lines with how much drawing they are.
function painted(o, OPS, [x0, y0, x1, y1]) {
  const whole = Math.max(1, (x1 - x0) * (y1 - y0)), pics = [], strokes = [], up = []; let m = [1, 0, 0, 1, 0, 0];
  const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]], at = () => m.map(v => Math.round(v)).join();
  const pic = (name, w, h, k = m) => pics.push({ key: `${w}x${h}@${k.map(v => Math.round(v)).join()}`, part: Math.min(1, Math.abs(k[0] * k[3] - k[1] * k[2]) / whole), same: /^g_/.test(name) });
  o.fnArray.forEach((f, i) => {
    const a = o.argsArray[i] || [];
    if (f === OPS.save) up.push(m); else if (f === OPS.restore) m = up.pop() || m; else if (f === OPS.transform) m = times(m, a);
    else if (f === OPS.paintFormXObjectBegin) { up.push(m); if (a[0]) m = times(m, a[0]); } else if (f === OPS.paintFormXObjectEnd) m = up.pop() || m;
    else if (f === OPS.beginAnnotation) { up.push(m); } else if (f === OPS.endAnnotation) m = up.pop() || m;
    else if (f === OPS.paintImageXObject) pic(a[0], a[1], a[2]); else if (f === OPS.paintInlineImageXObject) pic('', a[0]?.width, a[0]?.height); else if (f === OPS.paintImageMaskXObject) pic(a[0]?.data, a[0]?.width, a[0]?.height);
    else if (f === OPS.paintImageXObjectRepeat) for (let j = 0; j < (a[3]?.length || 0) && j < 400; j += 2) pic(a[0], 1, 1, times(m, [a[1], 0, 0, a[2], a[3][j], a[3][j + 1]]));
    else if (f === OPS.paintImageMaskXObjectGroup || f === OPS.paintInlineImageXObjectGroup || f === OPS.paintImageMaskXObjectRepeat) pics.push({ key: `group@${at()}`, part: .02, same: false });
    else if (f === OPS.constructPath && a[0] !== OPS.endPath) {
      // 0 move, 1 line, 2 curve, 3 quadratic, 4 close. Curves and slanting lines are drawing. Upright and flat ones are mostly rules, boxes and tables.
      const d = a[1]?.[0], box = a[2] || [0, 0, 0, 0], w = Math.abs((box[2] - box[0]) * (Math.hypot(m[0], m[1]) || 1)), h = Math.abs((box[3] - box[1]) * (Math.hypot(m[2], m[3]) || 1)); if (!d || Math.max(w, h) < 3) return; let n = 0, x = 0, y = 0; let flat = 0, up = 0; const sx = Math.hypot(m[0], m[1]) || 1, sy = Math.hypot(m[2], m[3]) || 1;
      for (let j = 0; j < d.length && n < 400;) { const k = d[j]; if (k === 0) { x = d[j + 1]; y = d[j + 2]; j += 3; } else if (k === 1) { const u = d[j + 1], v = d[j + 2]; const dx = Math.abs(u - x), dy = Math.abs(v - y); if (dx > .7 && dy > .7) n++; else if (dx * sx > 8) flat++; else if (dy * sy > 8) up++; x = u; y = v; j += 3; } else if (k === 2) { n++; x = d[j + 5]; y = d[j + 6]; j += 7; } else if (k === 3) { n++; x = d[j + 3]; y = d[j + 4]; j += 5; } else j++; }
      if (Math.min(w, h) < 3) { flat = +(w > 8); up = +(h > 8); } // a thin box is one line
      else if (n) flat = up = 0; else if (flat && up && (flat < 3 || up < 3) && w > 6 && h > 6) { n = .7; flat = up = 0; } // a box, not lines of a table
      if (n || flat || up) strokes.push({ key: `${d.length}:${[...box].map(v => Math.round(v)).join()}@${at()}`, n, flat, up });
    }
  });
  return { pics, strokes };
}
// pages: [{ n, text: how many letters, pics, strokes, marks }]. marks: pen marks, stamps and shapes a reader laid over the page.
// What stands on nearly every page is the design of the slides, not their content. A scan of each page has the same size and place too, but is never the same picture.
function pick(pages) {
  const often = Math.max(4, pages.length * .6), count = new Map(), add = k => count.set(k, (count.get(k) || 0) + 1), shared = new Set();
  for (const p of pages) { new Set([...p.pics.map(x => x.key), ...p.strokes.map(x => x.key)]).forEach(add); for (const x of p.pics) if (x.same) shared.add(x.key); }
  // Lines both ways make a table. Its text comes out cell by cell in any order, so what stands in which row and column is lost.
  const design = k => count.get(k) >= often, grid = L => ['flat', 'up'].every(d => L.reduce((n, x) => n + (x[d] || 0), 0) >= 3);
  return pages.filter(p => {
    const pics = p.pics.filter(x => !(design(x.key) && shared.has(x.key))), strokes = p.strokes.filter(x => !design(x.key)); if (p.text < LITTLE) return pics.length || strokes.length || p.marks;
    return p.marks || pics.reduce((n, x) => n + x.part, 0) >= .008 || strokes.reduce((n, x) => n + x.n, 0) >= 3.5 || grid(strokes);
  }).map(p => p.n);
}
// x: what pdf.js of Plait gives after looking. typed: the pages with words on them. all: every page was looked at.
const ofPdf = x => x.of ? { pages: pick(x.seen), of: x.of, typed: x.seen.filter(p => p.text >= LITTLE).map(p => p.n), all: x.seen.length >= x.of } : null;
module.exports = { COST, EACH, DIRECT, painted, pick, ofPdf };
