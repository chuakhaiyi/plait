// Saves conversations as Word, PDF or Markdown.
const zlib = require('node:zlib'), { Marked } = require('marked'), temml = require('temml'), { mathRules } = require('../ui/math.js'), { NAME } = require('./lib');

const day = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }), who = (m, s) => m.r === 'you' ? 'You' : `${NAME[m.ai || s.ai] || 'AI'}${m.r === 'aside' ? ' (asked on the side)' : ''}`;
// What was said, without the steps in between.
const said = w => w.segs.flatMap(s => s.m.filter(m => ['you', 'ai', 'aside'].includes(m.r) && m.t).map(m => ({ who: who(m, s), t: m.t, you: m.r === 'you' })));
const markdown = works => works.map(w => `# ${w.t}\n\n*${day(w.created)}*\n\n${said(w).map(m => `## ${m.who}\n\n${m.t}`).join('\n\n')}${w.statement ? `\n\n## AI-use statement\n\n${w.statement}` : ''}`).join('\n\n---\n\n') + '\n';

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), tex = (t, wide) => { try { return temml.renderToString(t, { displayMode: wide, trust: false, throwOnError: true }); } catch { return `<code>${esc(t)}</code>`; } };
const plain = new Marked({ gfm: true, breaks: true }, mathRules(tex));
// The page it goes into runs no scripts and loads nothing, see main.js.
const html = works => `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(works[0]?.t || 'Plait')}</title><style>
body{font:11pt/1.55 "Segoe UI",sans-serif;color:#1b2228;margin:0}h1{font-size:20pt;line-height:1.2;margin:0 0 4pt}h2,h3,h4{line-height:1.3}article+article{break-before:page}.day{color:#5a6670;margin:0 0 18pt}.who{font-weight:650;font-size:10pt;color:#4a5660;margin:16pt 0 3pt;break-after:avoid}.you{background:#eef2f5;border-radius:8pt;padding:7pt 11pt;white-space:pre-wrap;overflow-wrap:anywhere}
pre{background:#f3f5f7;border-radius:6pt;padding:8pt 10pt;white-space:pre-wrap;overflow-wrap:anywhere;font-size:9.5pt}code{font-family:"Cascadia Code",Consolas,monospace;font-size:.92em}table{border-collapse:collapse}td,th{border:.6pt solid #b9c3cb;padding:4pt 8pt;text-align:left}blockquote{margin:0;padding-left:12pt;border-left:1.5pt solid #b9c3cb;color:#4a5660}a{color:#235a8c}math{font-family:"Cambria Math",math}.st{white-space:pre-wrap}</style>
${works.map(w => `<article><h1>${esc(w.t)}</h1><p class="day">${esc(day(w.created))}</p>${said(w).map(m => `<p class="who">${esc(m.who)}</p>${m.you ? `<div class="you">${esc(m.t)}</div>` : plain.parse(m.t)}`).join('')}${w.statement ? `<p class="who">AI-use statement</p><div class="st">${esc(w.statement)}</div>` : ''}</article>`).join('')}`;

/* ---------- Word ---------- */
const x = s => String(s).replace(/&(amp|lt|gt|quot|#39);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[n]).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function docx(works) {
  const links = [], out = [], code = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>'; let lists = 0;
  const run = (t, p = '') => String(t).split('\n').map((l, i) => `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ''}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
  const inline = (L, p = '') => (L || []).map(t => t.type === 'strong' ? inline(t.tokens, p + '<w:b/>') : t.type === 'em' ? inline(t.tokens, p + '<w:i/>') : t.type === 'del' ? inline(t.tokens, p + '<w:strike/>') : t.type === 'codespan' ? run(t.text, code + p) : t.type === 'br' ? '<w:r><w:br/></w:r>'
    : t.type === 'math' ? run(t.text, '<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>' + p) : t.type === 'image' ? run(t.text || 'Picture', p) : t.type === 'link' && /^(https?|mailto):/i.test(t.href) ? `<w:hyperlink r:id="l${links.push(t.href) - 1}">${inline(t.tokens, p + '<w:color w:val="235A8C"/><w:u w:val="single"/>')}</w:hyperlink>` : t.tokens ? inline(t.tokens, p) : run(t.text ?? t.raw, p)).join('');
  const para = (inner, p = '') => out.push(`<w:p>${p ? `<w:pPr>${p}</w:pPr>` : ''}${inner}</w:p>`), style = s => `<w:pStyle w:val="${s}"/>`;
  const blocks = (L, p = '', deep = 0) => { for (const t of L) {
    if (t.type === 'heading') para(inline(t.tokens), style(`Heading${Math.min(t.depth + 2, 5)}`));
    else if (t.type === 'code') para(run(t.text), style('Code')); else if (t.type === 'mathBlock') para(run(t.text, '<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>'), '<w:jc w:val="center"/>');
    else if (t.type === 'blockquote') blocks(t.tokens, '<w:ind w:left="567"/>', deep); else if (t.type === 'hr') para('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B9C3CB"/></w:pBdr>');
    else if (t.type === 'list') { const n = t.ordered ? ++lists + 1 : 1; for (const i of t.items) { let first = true; for (const c of i.tokens) if (['text', 'paragraph'].includes(c.type)) { para((first && i.task ? run(i.checked ? '\u2611 ' : '\u2610 ') : '') + inline(c.tokens || [c]), first ? `<w:numPr><w:ilvl w:val="${Math.min(deep, 5)}"/><w:numId w:val="${n}"/></w:numPr>` : `<w:ind w:left="${(deep + 1) * 425}"/>`); first = false; } else if (c.type !== 'space') blocks([c], p, deep + 1); } }
    else if (t.type === 'table') { const row = (cs, b) => `<w:tr>${cs.map(c => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p>${inline(c.tokens, b ? '<w:b/>' : '')}</w:p></w:tc>`).join('')}</w:tr>`; out.push(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="B9C3CB"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${t.header.map(() => '<w:gridCol/>').join('')}</w:tblGrid>${row(t.header, true)}${t.rows.map(r => row(r)).join('')}</w:tbl>`); para(''); }
    else if (t.type === 'space' || t.type === 'def') continue; else para(inline(t.tokens || [t]), p);
  } };
  works.forEach((w, i) => { para(run(w.t), style('Heading1') + (i ? '<w:pageBreakBefore/>' : '')); para(run(day(w.created), '<w:color w:val="5A6670"/>')); for (const m of said(w)) { para(run(m.who), style('Heading2')); m.you ? para(run(m.t)) : blocks(plain.lexer(m.t)); } if (w.statement) { para(run('AI-use statement'), style('Heading2')); para(run(w.statement)); } });
  const level = (n, bullet) => `<w:abstractNum w:abstractNumId="${n}">${[...Array(6)].map((_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3]}"/><w:lvlText w:val="${bullet ? '\u2022' : `%${i + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(i + 1) * 425}" w:hanging="425"/></w:pPr></w:lvl>`).join('')}</w:abstractNum>`;
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const hs = (n, size, c = '1B2228') => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${n < 3 ? 260 : 180}" w:after="60"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="${c}"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  return zip({
    '[Content_Types].xml': `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${T}numbering+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="s" Type="${R}/styles" Target="styles.xml"/><Relationship Id="n" Type="${R}/numbering" Target="numbering.xml"/>${links.map((l, i) => `<Relationship Id="l${i}" Type="${R}/hyperlink" Target="${x(l)}" TargetMode="External"/>`).join('')}</Relationships>`,
    'word/styles.xml': `${head}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Microsoft YaHei"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${hs(1, 36)}${hs(2, 21, '4A5660')}${hs(3, 28)}${hs(4, 25)}${hs(5, 23)}<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F3F5F7"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:rPr>${code}<w:sz w:val="19"/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': `${head}<w:numbering ${W}>${level(0, true)}${level(1)}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${[...Array(lists)].map((_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`,
    'word/document.xml': `${head}<w:document ${W}><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1304" w:right="1304" w:bottom="1304" w:left="1304" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}
function zip(files) {
  const parts = [], dir = []; let at = 0, n = 0;
  for (const [name, text] of Object.entries(files)) {
    const f = Buffer.from(name), raw = Buffer.from(text), data = zlib.deflateRawSync(raw), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(zlib.crc32(raw), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(f.length, 26);
    d.writeUInt32LE(0x02014b50); d.writeUInt16LE(20, 4); h.copy(d, 6, 4, 28); d.writeUInt32LE(at, 42); parts.push(h, f, data); dir.push(d, f); at += 30 + f.length + data.length; n++;
  }
  const c = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, c, e]);
}
module.exports = { markdown, html, docx };
