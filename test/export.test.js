const test = require('node:test'), assert = require('node:assert/strict'), zlib = require('node:zlib'), { markdown, html, docx } = require('../src/export');
const w = { t: 'Osmosis <b>', created: 0, statement: 'I used AI.', segs: [{ ai: 'claude', m: [{ r: 'you', t: 'What is <x>?' }, { r: 'tool', name: 'Read', t: 'secret step' }, { r: 'ai', t: '# Water\n\nCosts $5 and $10. **Bold** \\(x^2\\) [site](https://a.example/?a=1&b=2)\n\n1. one\n   - in\n2. two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nlet a = "<b>";\n```\n\n$$\\frac{a}{b}$$\n\n<script>alert(1)</script>' }] }] };
test('conversations are saved as Markdown and as a page', () => {
  assert.match(markdown([w]), /# Osmosis <b>[\s\S]*## You[\s\S]*## Claude[\s\S]*AI-use statement/); assert.doesNotMatch(markdown([w]), /secret step/);
  const h = html([w]); assert.match(h, /<mfrac>/); assert.match(h, /<msup>/); assert.match(h, /Costs \$5 and \$10\./); assert.match(h, /default-src 'none'/); assert.match(h, /What is &#60;x&#62;/);
});
test('the Word file is a whole zip of well-formed parts', () => {
  const b = docx([w, w]), parts = {}; for (let p = 0; b.readUInt32LE(p) === 0x04034b50;) { const n = b.readUInt16LE(p + 26), size = b.readUInt32LE(p + 18), raw = zlib.inflateRawSync(b.subarray(p + 30 + n, p + 30 + n + size)); assert.equal(zlib.crc32(raw), b.readUInt32LE(p + 14)); parts[b.toString('utf8', p + 30, p + 30 + n)] = raw.toString(); p += 30 + n + size; }
  const d = parts['word/document.xml']; assert.match(d, /Osmosis &#60;b&#62;/); assert.match(d, /<w:tbl>/); assert.match(parts['word/_rels/document.xml.rels'], /a=1&#38;b=2/);
  for (const t of Object.values(parts)) { const open = []; for (const [, end, name, self] of t.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) { if (self) continue; if (end) assert.equal(open.pop(), name); else open.push(name); } assert.deepEqual(open, []); }
});
