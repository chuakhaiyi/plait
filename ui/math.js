// Formulas in answers: $x$, $$x$$, \(x\) and \[x\]. Used by the window and by export, so both read them the same way.
// A price is not a formula: the closing $ may not follow a space or stand before a digit.
const BLOCK = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n|$)/, INLINE = /^(?:\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?![\s$])((?:\\.|[^$\\\n])*?[^\s\\$])\$(?!\d))/;
const mathRules = show => ({ extensions: [
  { name: 'mathBlock', level: 'block', start: s => { const i = s.search(/\$\$|\\\[/); return i < 0 ? undefined : i; }, tokenizer(s) { const m = s.match(BLOCK); if (m) return { type: 'mathBlock', raw: m[0], text: (m[1] ?? m[2]).trim() }; }, renderer: t => `<p>${show(t.text, true)}</p>` },
  { name: 'math', level: 'inline', start: s => { const i = s.search(/\$|\\[([]/); return i < 0 ? undefined : i; }, tokenizer(s) { const m = s.match(INLINE); if (m) return { type: 'math', raw: m[0], text: (m[1] ?? m[2] ?? m[3] ?? m[4]).trim(), wide: m[1] !== undefined || m[2] !== undefined }; }, renderer: t => show(t.text, t.wide) },
] });
if (typeof module !== 'undefined') module.exports = { mathRules };
