import JSZip from 'jszip';
import { makePdf, docHasArabicScript, hasArabicScript, PdfCapabilityError } from './pdfEngine.js';

/**
 * DOCUMENT GENERATION — deterministic, no AI model needed. One structured spec becomes DOCX, PPTX, PDF, XLSX, CSV, HTML, Markdown or JSON.
 * Every output is re-opened and checked before it is returned (see validate); a file that fails its own checks is never stored.
 * Honest limits: Office files are built by hand (no template engine) and validated by structure; PDF uses the host's Chromium when present
 * (Urdu/Arabic and other scripts render) and a built-in Latin-only writer otherwise (non-Latin characters become "?", reported as a warning).
 */
export type DocFormat = 'docx' | 'pptx' | 'pdf' | 'xlsx' | 'csv' | 'html' | 'md' | 'json';
export const DOC_FORMATS: DocFormat[] = ['docx', 'pptx', 'pdf', 'xlsx', 'csv', 'html', 'md', 'json'];
export interface Table { headers: string[]; rows: Array<Array<string | number>> }
export interface Section { heading: string; paragraphs?: string[]; bullets?: string[]; table?: Table }
export interface DocSpec { title: string; subtitle?: string; author?: string; sections: Section[]; urduStyle?: 'nastaliq' | 'naskh' }
export interface Check { name: string; ok: boolean; detail: string }
export interface Generated { data: Buffer; name: string; format: DocFormat; warnings: string[]; checks: Check[]; engine: string; /** Only known for PDF. */ pages?: number }

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, n);
const rtl = (s: string) => /[֐-ࣿ]/.test(s);
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fileStem = (t: string) => (t.normalize('NFKC').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'document');

export function normalise(raw: any): DocSpec {
  if (!raw || typeof raw !== 'object') throw new Error('The document needs a title and sections.');
  const title = clean(raw.title, 120); if (!title) throw new Error('The document needs a title.');
  if (!Array.isArray(raw.sections) || !raw.sections.length) throw new Error('The document needs at least one section.'); if (raw.sections.length > 60) throw new Error('At most 60 sections.');
  const sections: Section[] = raw.sections.map((s: any, i: number) => {
    const heading = clean(s?.heading, 140) || `Section ${i + 1}`; const out: Section = { heading };
    if (Array.isArray(s?.paragraphs)) { if (s.paragraphs.length > 100) throw new Error('At most 100 paragraphs per section.'); out.paragraphs = s.paragraphs.map((p: any) => clean(p, 5000)).filter(Boolean); }
    if (Array.isArray(s?.bullets)) { if (s.bullets.length > 100) throw new Error('At most 100 bullets per section.'); out.bullets = s.bullets.map((p: any) => clean(p, 1000)).filter(Boolean); }
    if (s?.table) {
      const h = Array.isArray(s.table.headers) ? s.table.headers.map((x: any) => clean(x, 80)) : []; const rows = Array.isArray(s.table.rows) ? s.table.rows : [];
      if (!h.length || h.length > 20) throw new Error('A table needs 1 to 20 columns.'); if (rows.length > 200) throw new Error('A table can have at most 200 rows.');
      out.table = { headers: h, rows: rows.map((r: any) => { if (!Array.isArray(r)) throw new Error('Each table row must be a list of cells.'); const cells = r.slice(0, h.length).map((c: any) => (typeof c === 'number' && Number.isFinite(c) ? c : clean(c, 500))); while (cells.length < h.length) cells.push(''); return cells; }) };
    }
    return out;
  });
  return { title, subtitle: raw.subtitle ? clean(raw.subtitle, 200) : undefined, author: raw.author ? clean(raw.author, 80) : undefined, sections, urduStyle: raw.urduStyle === 'naskh' ? 'naskh' : undefined };
}

/** Plain-text/Markdown-ish notes → spec: "# Title", "## Heading", "- bullet", pipe tables, blank-line paragraphs. */
export function specFromMarkdown(text: string, fallbackTitle = 'Untitled'): DocSpec {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'); let title = fallbackTitle; const sections: Section[] = []; let cur: Section | null = null; let para: string[] = [];
  const ensure = () => { if (!cur) { cur = { heading: 'Overview' }; sections.push(cur); } return cur; }; const flush = () => { if (para.length) (ensure().paragraphs ||= []).push(para.join(' ')); para = []; }; // text before the first heading belongs to the document too
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trimEnd();
    if (/^#\s+/.test(l) && title === fallbackTitle && !sections.length) { title = l.replace(/^#\s+/, ''); continue; }
    if (/^#{1,3}\s+/.test(l)) { flush(); cur = { heading: l.replace(/^#{1,3}\s+/, '') }; sections.push(cur); continue; }
    if (/^\s*[-*•]\s+/.test(l)) { flush(); (ensure().bullets ||= []).push(l.replace(/^\s*[-*•]\s+/, '')); continue; }
    if (/^\|.*\|$/.test(l) && /^\|[\s:|-]+\|$/.test((lines[i + 1] || '').trim())) { flush(); const cells = (r: string) => r.trim().slice(1, -1).split('|').map((c) => c.trim()); const headers = cells(l); const rows: string[][] = []; i += 2; while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) { rows.push(cells(lines[i])); i++; } i--; ensure().table = { headers, rows: rows.map((r) => r.map((c) => (c !== '' && Number.isFinite(Number(c)) ? Number(c) : c))) }; continue; }
    if (!l.trim()) { flush(); continue; }
    para.push(l.trim());
  }
  flush(); if (!sections.length) sections.push({ heading: 'Overview', paragraphs: [] }); return normalise({ title, sections });
}

// ---------------- text formats ----------------
const csvCell = (c: string | number) => { if (typeof c === 'number') return String(c); let s = c; if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toMd = (d: DocSpec) => {
  const o = [`# ${d.title}`]; if (d.subtitle) o.push(`*${d.subtitle}*`); if (d.author) o.push(`By ${d.author}`);
  for (const s of d.sections) { o.push('', `## ${s.heading}`); for (const p of s.paragraphs || []) o.push('', p); if (s.bullets?.length) o.push('', ...s.bullets.map((b) => `- ${b}`)); if (s.table) { const c = (x: string | number) => String(x).replace(/\|/g, '\\|').replace(/\n/g, ' '); o.push('', `| ${s.table.headers.map(c).join(' | ')} |`, `| ${s.table.headers.map(() => '---').join(' | ')} |`, ...s.table.rows.map((r) => `| ${r.map(c).join(' | ')} |`)); } }
  return o.join('\n') + '\n';
};
const toHtml = (d: DocSpec) => {
  const dir = (t: string) => (rtl(t) ? ' dir="rtl"' : ''); let b = `<h1${dir(d.title)}>${esc(d.title)}</h1>`; if (d.subtitle) b += `<p class="sub"${dir(d.subtitle)}>${esc(d.subtitle)}</p>`; if (d.author) b += `<p class="by">By ${esc(d.author)}</p>`;
  for (const s of d.sections) { b += `<h2${dir(s.heading)}>${esc(s.heading)}</h2>`; for (const p of s.paragraphs || []) b += `<p${dir(p)}>${esc(p)}</p>`; if (s.bullets?.length) b += `<ul>${s.bullets.map((x) => `<li${dir(x)}>${esc(x)}</li>`).join('')}</ul>`; if (s.table) b += `<table><thead><tr>${s.table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title><style>body{font-family:"Noto Naskh Arabic","DejaVu Sans",Arial,sans-serif;max-width:820px;margin:32px auto;padding:0 20px;line-height:1.55;color:#111}h1{margin-bottom:4px}h2{margin-top:28px;border-bottom:1px solid #ddd;padding-bottom:4px}.sub{color:#555;margin-top:0}.by{color:#777;font-size:.9em}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #bbb;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f1f3f5}@page{margin:18mm}</style></head><body>${b}</body></html>`;
};

// ---------------- DOCX ----------------
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const wp = (text: string, o: { style?: string; bold?: boolean; ind?: boolean; shade?: boolean; size?: number } = {}) => {
  const r = rtl(text); const ppr = `${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${r ? '<w:bidi/>' : ''}${o.ind ? '<w:ind w:left="540" w:hanging="270"/>' : ''}`;
  const rpr = `${o.bold ? '<w:b/>' : ''}${o.size ? `<w:sz w:val="${o.size}"/>` : ''}${r ? '<w:rtl/>' : ''}`;
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
};
const wtable = (t: Table) => {
  const n = t.headers.length; const w = Math.floor(9000 / n); const cell = (v: string | number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E7EBF0"/>' : ''}</w:tcPr>${wp(String(v), { bold: head })}</w:tc>`;
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${t.headers.map(() => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>${t.headers.map((h) => cell(h, true)).join('')}</w:tr>${t.rows.map((r) => `<w:tr>${r.map((c) => cell(c, false)).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
};
async function toDocx(d: DocSpec): Promise<Buffer> {
  let body = wp(d.title, { style: 'Title' }); if (d.subtitle) body += wp(d.subtitle, { style: 'Subtitle' }); if (d.author) body += wp(`By ${d.author}`);
  for (const s of d.sections) { body += wp(s.heading, { style: 'Heading1' }); for (const p of s.paragraphs || []) body += wp(p); for (const b of s.bullets || []) body += wp(`• ${b}`, { ind: true }); if (s.table) body += wtable(s.table); }
  const z = new JSZip();
  z.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  z.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  z.file('word/_rels/document.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('word/styles.xml', `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="48"/><w:szCs w:val="48"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:qFormat/><w:rPr><w:i/><w:color w:val="555555"/><w:sz w:val="26"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3A5F"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`);
  z.file('word/document.xml', `${XML}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1247" w:bottom="1134" w:left="1247" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  z.file('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(d.title)}</dc:title><dc:creator>${esc(d.author || 'PrimePip Agent')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`);
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ---------------- PPTX ----------------
const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const EMU = 12700;
const run = (t: string, sz: number, o: { b?: boolean; color?: string } = {}) => `<a:r><a:rPr lang="en-US" sz="${sz}"${o.b ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${o.color || '1B1F27'}"/></a:solidFill></a:rPr><a:t>${esc(t)}</a:t></a:r>`;
const para = (t: string, sz: number, o: { b?: boolean; bullet?: boolean; color?: string } = {}) => `<a:p><a:pPr${rtl(t) ? ' algn="r" rtl="1"' : ''}${o.bullet ? ' marL="342900" indent="-342900"' : ''}>${o.bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${run(t, sz, o)}</a:p>`;
let shapeId = 1;
const box = (name: string, x: number, y: number, w: number, h: number, paras: string, anchor = 't') => `<p:sp><p:nvSpPr><p:cNvPr id="${++shapeId}" name="${esc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
const rect = (x: number, y: number, w: number, h: number, fill: string) => `<p:sp><p:nvSpPr><p:cNvPr id="${++shapeId}" name="Accent"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${h * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;
const tbl = (t: Table, x: number, y: number, w: number) => {
  const cw = Math.floor((w * EMU) / t.headers.length); const cell = (v: string | number, head: boolean) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr${rtl(String(v)) ? ' algn="r" rtl="1"' : ''}/>${run(String(v), 1200, { b: head, color: head ? 'FFFFFF' : '1B1F27' })}</a:p></a:txBody><a:tcPr><a:solidFill><a:srgbClr val="${head ? '1F3A5F' : 'F3F5F8'}"/></a:solidFill></a:tcPr></a:tc>`;
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++shapeId}" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${x * EMU}" y="${y * EMU}"/><a:ext cx="${w * EMU}" cy="${(t.rows.length + 1) * 28 * EMU}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${t.headers.map(() => `<a:gridCol w="${cw}"/>`).join('')}</a:tblGrid><a:tr h="${28 * EMU}">${t.headers.map((h) => cell(h, true)).join('')}</a:tr>${t.rows.map((r) => `<a:tr h="${28 * EMU}">${r.map((c) => cell(c, false)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
};
const slideXml = (shapes: string) => `${XML}<p:sld ${A}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
const THEME = `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="PrimePip"><a:themeElements><a:clrScheme name="PrimePip"><a:dk1><a:srgbClr val="1B1F27"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F3A5F"/></a:dk2><a:lt2><a:srgbClr val="F3F5F8"/></a:lt2><a:accent1><a:srgbClr val="1F3A5F"/></a:accent1><a:accent2><a:srgbClr val="2E8B8B"/></a:accent2><a:accent3><a:srgbClr val="C9A227"/></a:accent3><a:accent4><a:srgbClr val="B5483B"/></a:accent4><a:accent5><a:srgbClr val="5B6C8F"/></a:accent5><a:accent6><a:srgbClr val="7A8B3A"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="PrimePip"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="PrimePip"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
async function toPptx(d: DocSpec): Promise<Buffer> {
  shapeId = 1; const slides: string[] = [];
  slides.push(slideXml(rect(0, 0, 960, 540, '1F3A5F') + rect(60, 250, 80, 6, 'C9A227') + box('Title', 60, 150, 840, 100, para(d.title, 4000, { b: true, color: 'FFFFFF' }), 'b') + box('Subtitle', 60, 270, 840, 120, [d.subtitle, d.author ? `By ${d.author}` : ''].filter(Boolean).map((t) => para(t as string, 2000, { color: 'D5DCE8' })).join('') || para(' ', 2000))));
  for (const s of d.sections) {
    const items: Array<{ t: string; bullet: boolean }> = [...(s.paragraphs || []).map((t) => ({ t, bullet: false })), ...(s.bullets || []).map((t) => ({ t, bullet: true }))];
    const PER = 7; const chunks: Array<typeof items> = []; for (let i = 0; i < items.length; i += PER) chunks.push(items.slice(i, i + PER)); if (!chunks.length && !s.table) chunks.push([]);
    chunks.forEach((c, i) => { shapeId = 1; slides.push(slideXml(rect(0, 0, 960, 8, '1F3A5F') + box('Heading', 50, 28, 860, 70, para(i ? `${s.heading} (cont.)` : s.heading, 3200, { b: true, color: '1F3A5F' }), 'ctr') + box('Body', 50, 110, 860, 390, c.map((x) => para(x.t, c.length > 5 ? 1800 : 2000, { bullet: x.bullet })).join('') || para(' ', 2000)))); });
    if (s.table) { for (let i = 0; i < s.table.rows.length || i === 0; i += 9) { shapeId = 1; const part = { headers: s.table.headers, rows: s.table.rows.slice(i, i + 9) }; slides.push(slideXml(rect(0, 0, 960, 8, '1F3A5F') + box('Heading', 50, 28, 860, 70, para(i ? `${s.heading} (cont.)` : s.heading, 3200, { b: true, color: '1F3A5F' }), 'ctr') + tbl(part, 50, 120, 860))); } }
  }
  const z = new JSZip(); const n = slides.length;
  z.file('[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  z.file('_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  z.file('docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(d.title)}</dc:title><dc:creator>${esc(d.author || 'PrimePip Agent')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`);
  z.file('ppt/presentation.xml', `${XML}<p:presentation ${A}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  z.file('ppt/_rels/presentation.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>${slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`);
  z.file('ppt/theme/theme1.xml', THEME);
  z.file('ppt/slideMasters/slideMaster1.xml', `${XML}<p:sldMaster ${A}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`);
  z.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>`);
  z.file('ppt/slideLayouts/slideLayout1.xml', `${XML}<p:sldLayout ${A} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  z.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
  slides.forEach((x, i) => { z.file(`ppt/slides/slide${i + 1}.xml`, x); z.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`); });
  void n; return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

// ---------------- XLSX ----------------
async function toXlsx(d: DocSpec): Promise<Buffer> {
  const XLSX: any = await import('xlsx'); const lib = XLSX.utils ? XLSX : XLSX.default; const wb = lib.utils.book_new(); const used = new Set<string>();
  const name = (s: string) => { let b = s.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Sheet'; let n = b, i = 2; while (used.has(n.toLowerCase())) n = `${b.slice(0, 25)} ${i++}`; used.add(n.toLowerCase()); return n; };
  const summary: Array<Array<string | number>> = [[d.title]]; if (d.subtitle) summary.push([d.subtitle]); if (d.author) summary.push([`By ${d.author}`]); summary.push([]);
  for (const s of d.sections) { summary.push([s.heading]); for (const p of s.paragraphs || []) summary.push([p]); for (const b of s.bullets || []) summary.push([`• ${b}`]); if (s.table) summary.push([`(table: see sheet “${s.heading.slice(0, 28)}”)`]); summary.push([]); }
  const ws0 = lib.utils.aoa_to_sheet(summary); ws0['!cols'] = [{ wch: 100 }]; lib.utils.book_append_sheet(wb, ws0, name('Summary'));
  for (const s of d.sections) if (s.table) { const ws = lib.utils.aoa_to_sheet([s.table.headers, ...s.table.rows]); ws['!cols'] = s.table.headers.map((h, i) => ({ wch: Math.min(48, Math.max(10, h.length + 2, ...s.table!.rows.slice(0, 50).map((r) => String(r[i] ?? '').length + 2))) })); lib.utils.book_append_sheet(wb, ws, name(s.heading)); }
  wb.Props = { Title: d.title, Author: d.author || 'PrimePip Agent' };
  return Buffer.from(lib.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

// ---------------- PDF ----------------
const WIN: Record<number, number> = { 0x20ac: 128, 0x2018: 145, 0x2019: 146, 0x201c: 147, 0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2026: 133 };
function pdfBasic(d: DocSpec): { data: Buffer; lossy: boolean } {
  let lossy = false; const enc = (s: string) => { let o = ''; for (const ch of s) { const c = ch.codePointAt(0)!; const b = c < 256 ? c : WIN[c]; if (b === undefined) { lossy = true; o += '?'; continue; } o += b === 0x28 || b === 0x29 || b === 0x5c ? '\\' + String.fromCharCode(b) : b < 32 ? ' ' : b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : String.fromCharCode(b); } return o; };
  const wrap = (s: string, max: number) => { const out: string[] = []; let line = ''; for (const w of s.split(/\s+/)) { if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out.length ? out : ['']; };
  type L = { t: string; size: number; font: 'F1' | 'F2'; gap: number }; const lines: L[] = [{ t: d.title, size: 20, font: 'F2', gap: 6 }];
  if (d.subtitle) lines.push(...wrap(d.subtitle, 80).map((t) => ({ t, size: 12, font: 'F1' as const, gap: 2 }))); if (d.author) lines.push({ t: `By ${d.author}`, size: 10, font: 'F1', gap: 8 });
  for (const s of d.sections) { lines.push({ t: s.heading, size: 14, font: 'F2', gap: 10 }); for (const p of s.paragraphs || []) wrap(p, 95).forEach((t, i, a) => lines.push({ t, size: 10.5, font: 'F1', gap: i === a.length - 1 ? 6 : 0 })); for (const b of s.bullets || []) wrap(b, 90).forEach((t, i, a) => lines.push({ t: (i ? '   ' : '- ') + t, size: 10.5, font: 'F1', gap: i === a.length - 1 ? 3 : 0 })); if (s.table) { lines.push({ t: s.table.headers.join('  |  '), size: 10, font: 'F2', gap: 0 }); for (const r of s.table.rows) wrap(r.join('  |  '), 100).forEach((t, i, a) => lines.push({ t, size: 10, font: 'F1', gap: i === a.length - 1 ? 2 : 0 })); lines.push({ t: '', size: 6, font: 'F1', gap: 4 }); } }
  const pages: string[] = []; let cur = ''; let y = 800; const open = () => { cur = ''; y = 800; };
  open(); for (const l of lines) { const step = l.size * 1.35; if (y - step < 50) { pages.push(cur); open(); } y -= step; if (l.t) cur += `BT /${l.font} ${l.size} Tf 50 ${y.toFixed(1)} Td (${enc(l.t)}) Tj ET\n`; y -= l.gap; } pages.push(cur);
  const objs: string[] = []; const add = (s: string) => objs.push(s); const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  add('<< /Type /Catalog /Pages 2 0 R >>'); add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  pages.forEach((c, i) => { add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`); add(`<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}endstream`); });
  let out = '%PDF-1.4\n'; const off: number[] = []; objs.forEach((o, i) => { off.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { data: Buffer.from(out, 'latin1'), lossy };
}

// ---------------- validation (re-open what we made) ----------------
/** Minimal well-formedness check for XML we generate: balanced tags, no stray "<" or "&". Not a schema validator. */
export function wellFormed(xml: string): string | null {
  const body = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, ''); const st: string[] = []; const re = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/g; let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(body))) { const between = body.slice(last, m.index); if (/[<]/.test(between)) return 'stray "<"'; if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(between)) return 'unescaped "&"'; last = re.lastIndex; if (m[4]) continue; if (m[1]) { if (st.pop() !== m[2]) return `mismatched </${m[2]}>`; } else st.push(m[2]); }
  if (/[<]/.test(body.slice(last))) return 'stray "<"'; return st.length ? `unclosed <${st[st.length - 1]}>` : null;
}
const need = (cond: boolean, name: string, detail: string): Check => ({ name, ok: cond, detail });
export async function validate(format: DocFormat, data: Buffer, d: DocSpec): Promise<Check[]> {
  const c: Check[] = [];
  try {
    if (format === 'docx' || format === 'pptx') {
      const z = await JSZip.loadAsync(data); const names = Object.keys(z.files).filter((n) => !z.files[n].dir); const core = format === 'docx' ? ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml'] : ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml', 'ppt/slides/slide1.xml'];
      c.push(need(core.every((n) => names.includes(n)), 'required parts present', core.filter((n) => !names.includes(n)).join(', ') || `${names.length} parts`));
      const bad: string[] = []; for (const n of names.filter((x) => /\.(xml|rels)$/.test(x))) { const e = wellFormed(await z.files[n].async('string')); if (e) bad.push(`${n}: ${e}`); } c.push(need(!bad.length, 'every XML part is well-formed', bad.slice(0, 3).join('; ') || 'ok'));
      const text = (await Promise.all(names.filter((n) => (format === 'docx' ? n === 'word/document.xml' : /^ppt\/slides\/slide\d+\.xml$/.test(n))).map((n) => z.files[n].async('string')))).join(' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
      c.push(need(text.includes(d.title), 'title text is present', d.title.slice(0, 50))); const heads = d.sections.filter((s) => !text.includes(s.heading)); c.push(need(!heads.length, 'every section heading is present', heads.map((h) => h.heading).join(', ') || `${d.sections.length} headings`));
      if (format === 'pptx') { const n = names.filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x)).length; c.push(need(n >= d.sections.length + 1, 'one slide per section plus a title slide', `${n} slides`)); }
    } else if (format === 'xlsx') {
      const XLSX: any = await import('xlsx'); const lib = XLSX.read ? XLSX : XLSX.default; const wb = lib.read(data, { type: 'buffer' }); c.push(need(wb.SheetNames.length >= 1, 'workbook opens', `${wb.SheetNames.length} sheet(s)`));
      for (const s of d.sections) if (s.table) { const sheet = wb.SheetNames.find((n: string) => wb.Sheets[n]['A1']?.v === s.table!.headers[0]); const rows = sheet ? lib.utils.sheet_to_json(wb.Sheets[sheet], { header: 1 }) as any[][] : []; c.push(need(!!sheet && rows.length === s.table.rows.length + 1 && rows[1]?.[0] === s.table.rows[0]?.[0] || (!!sheet && s.table.rows.length === 0), `table "${s.heading.slice(0, 30)}" round-trips`, `${rows.length - 1}/${s.table.rows.length} rows`)); }
    } else if (format === 'pdf') {
      const head = data.slice(0, 5).toString() === '%PDF-'; const tail = data.slice(-1024).toString('latin1').includes('%%EOF'); c.push(need(head && tail, 'PDF header and trailer', `${data.length} bytes`));
      const { PDFParse } = await import('pdf-parse'); const p = new PDFParse({ data: new Uint8Array(data) }); const r: any = await p.getText(); const txt = String(r.text || '').replace(/\s+/g, ' '); c.push(need((r.pages || []).length >= 1, 'PDF opens', `${(r.pages || []).length} page(s)`)); if (docHasArabicScript(d)) { const src = [d.title, ...d.sections.flatMap((s) => [s.heading, ...(s.paragraphs || [])])].filter(hasArabicScript).join(' '); const srcLetters = (src.match(/[\u0600-\u06FF]/g) || []).length; const outLetters = (txt.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length; c.push(need(outLetters > 0, 'Arabic-script text is present in the PDF text layer (partial: shaped glyphs do not map back one-to-one)', `${Math.min(100, Math.round((outLetters / Math.max(1, srcLetters)) * 100))}% of letters recovered by pdf-parse`)); const raw = data.toString('latin1'); c.push(need(/\/FontFile2|\/FontFile3/.test(raw) && /Noto(Nastaliq|Naskh)/i.test(raw), 'Noto Arabic-script font is embedded in the PDF', 'embedded subset')); } else { const want = d.title.replace(/\s+/g, ' ').slice(0, 30); c.push(need(txt.includes(want), 'title text is extractable', want)); } try { await p.destroy?.(); } catch { /* none */ }
    } else if (format === 'json') { const j = JSON.parse(data.toString('utf8')); c.push(need(j.title === d.title && j.sections.length === d.sections.length, 'JSON parses and matches the spec', `${j.sections.length} sections`)); }
    else if (format === 'csv') { const rows = data.toString('utf8').replace(/^﻿/, '').trim().split('\n'); const t = d.sections.find((s) => s.table)!.table!; c.push(need(rows.length === t.rows.length + 1, 'CSV has a header and every row', `${rows.length} lines`)); }
    else if (format === 'md') c.push(need(data.toString('utf8').startsWith(`# ${d.title}`) && d.sections.every((s) => data.toString('utf8').includes(`## ${s.heading}`)), 'Markdown headings present', `${d.sections.length} sections`));
    else if (format === 'html') { const h = data.toString('utf8'); const e = wellFormed(h.replace(/<!doctype html>/i, '').replace(/<meta[^>]*>/g, '').replace(/<style>[\s\S]*?<\/style>/, '')); c.push(need(!e && h.includes(`<title>${esc(d.title)}</title>`) && !/<script/i.test(h), 'HTML is well-formed, titled and contains no script', e || 'ok')); }
  } catch (e: any) { c.push({ name: 'output could be re-opened', ok: false, detail: String(e?.message || e).slice(0, 160) }); }
  return c;
}

export const needsUnicodeCompanion = (raw: unknown, format: string) => format === 'pdf' && docHasArabicScript(normalise(raw));
export const toMarkdown = (raw: unknown) => toMd(normalise(raw));
export async function generateDocument(raw: unknown, format: DocFormat): Promise<Generated> {
  if (!DOC_FORMATS.includes(format)) throw new Error(`Unknown format. Choose one of: ${DOC_FORMATS.join(', ')}.`); const d = normalise(raw); const warnings: string[] = []; let data: Buffer; let engine = 'built-in'; let pages: number | undefined;
  switch (format) {
    case 'md': data = Buffer.from(toMd(d), 'utf8'); break; case 'html': data = Buffer.from(toHtml(d), 'utf8'); break; case 'json': data = Buffer.from(JSON.stringify(d, null, 2), 'utf8'); break;
    case 'csv': { const tables = d.sections.filter((s) => s.table); if (!tables.length) throw new Error('CSV needs a table. Add a table to a section, or choose another format.'); if (tables.length > 1) warnings.push(`CSV holds one table; only “${tables[0].heading}” was exported. Use XLSX for several tables.`); const t = tables[0].table!; data = Buffer.from('﻿' + [t.headers, ...t.rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n', 'utf8'); break; }
    case 'docx': data = await toDocx(d); break; case 'pptx': data = await toPptx(d); break; case 'xlsx': data = await toXlsx(d); break;
    case 'pdf': {
      const arabic = docHasArabicScript(d);
      try { const r = await makePdf(d); data = r.data; pages = r.pages; engine = r.engine === 'light' ? 'built-in + bundled Noto fonts' : `chromium ${r.chromium} + bundled Noto fonts (${r.fontsLoaded.length} faces loaded)`; if (arabic) warnings.push('Copying or searching text inside an Urdu/Arabic PDF can return scrambled letters, because the shaped glyphs do not map back one-to-one. The exact Unicode text is saved alongside as a Markdown file.'); }
      catch (e: any) {
        if (arabic) throw e instanceof PdfCapabilityError ? e : new PdfCapabilityError(String(e?.message || e), 'render-failed'); // never a silent Latin-only fallback for Urdu/Arabic
        const b = pdfBasic(d); data = b.data; engine = 'built-in (Latin text only)'; warnings.push(`${e?.message || 'Chromium is not available'} A simple built-in PDF was written instead; layout is basic.`); if (b.lossy) warnings.push('Some characters could not be written and were replaced with "?".');
      }
      break;
    }
  }
  const checks = await validate(format, data, d); const failed = checks.filter((x) => !x.ok); if (failed.length) throw new Error(`The generated ${format} failed its own checks: ${failed.map((f) => `${f.name} (${f.detail})`).join('; ')}`);
  return { data, name: `${fileStem(d.title)}.${format}`, format, warnings, checks, engine, ...(pages ? { pages } : {}) };
}
