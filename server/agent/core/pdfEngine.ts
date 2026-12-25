import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'module';
import { withContext, poolStats } from './browserPool.js';

/**
 * MULTILINGUAL PDF ENGINE — Chromium (via playwright-core) + bundled OFL fonts. No network is touched while rendering.
 * Urdu uses Noto Nastaliq Urdu, Arabic uses Noto Naskh Arabic, Latin uses Noto Sans; Chromium's HarfBuzz does the joining/shaping and bidi.
 * If Arabic-script text is requested and this cannot render it, it THROWS PdfCapabilityError (never a silent Latin-only fallback).
 */
export class PdfCapabilityError extends Error { constructor(msg: string, public code: 'no-browser' | 'fonts-missing' | 'fonts-not-loaded' | 'render-failed') { super(msg); this.name = 'PdfCapabilityError'; } }
export interface PdfTable { headers: string[]; rows: Array<Array<string | number>> }
export interface PdfSection { heading: string; paragraphs?: string[]; bullets?: string[]; table?: PdfTable }
export interface PdfDoc { title: string; subtitle?: string; author?: string; sections: PdfSection[]; /** Urdu face: 'nastaliq' (traditional look, default) or 'naskh' (plainer, text extracts back reliably). */ urduStyle?: 'nastaliq' | 'naskh' }

const ARABIC_RE = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const URDU_ONLY_RE = /[ٹڈڑںھہۃےۓگچپژکی]/; // ٹ ڈ ڑ ں ھ ہ ۃ ے ۓ گ چ پ ژ ک ی
export const hasArabicScript = (s: string) => ARABIC_RE.test(s);
export const docHasArabicScript = (d: PdfDoc) => [d.title, d.subtitle, d.author, ...d.sections.flatMap((s) => [s.heading, ...(s.paragraphs || []), ...(s.bullets || []), ...(s.table ? [...s.table.headers, ...s.table.rows.flat().map(String)] : [])])].some((t) => !!t && ARABIC_RE.test(t));
/** Urdu when the text contains Urdu-specific letters, otherwise Arabic. Decided per text block so a mixed document picks the right face per block. */
export const scriptOf = (s: string): 'ur' | 'ar' | 'en' => (!ARABIC_RE.test(s) ? 'en' : URDU_ONLY_RE.test(s) ? 'ur' : 'ar');

// ---------------- fonts ----------------
export const FONT_FILES = ['noto-nastaliq-urdu-arabic-400-normal.woff2', 'noto-nastaliq-urdu-arabic-700-normal.woff2', 'noto-naskh-arabic-arabic-400-normal.woff2', 'noto-naskh-arabic-arabic-700-normal.woff2', 'noto-sans-latin-400-normal.woff2', 'noto-sans-latin-700-normal.woff2', 'noto-sans-latin-ext-400-normal.woff2'];
export function fontDir(): string { for (const d of [process.env.PDF_FONT_DIR, path.join(process.cwd(), 'dist', 'fonts', 'pdf'), path.join(process.cwd(), 'public', 'fonts', 'pdf')]) if (d && fs.existsSync(path.join(d, FONT_FILES[0]))) return d; return ''; }
let fontCheck: { dir: string; ok: boolean; problems: string[]; files: Array<{ file: string; bytes: number; sha256: string }> } | null = null;
/** Verifies every bundled font exists and matches SHA256SUMS.txt (tamper/corruption check). Cached. */
export function verifyFonts(force = false) {
  if (fontCheck && !force) return fontCheck; const dir = fontDir(); const problems: string[] = []; const files: Array<{ file: string; bytes: number; sha256: string }> = [];
  if (!dir) problems.push('Font directory not found (expected dist/fonts/pdf or public/fonts/pdf).');
  else { let sums: Record<string, string> = {}; try { for (const l of fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').split('\n')) { const m = l.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/); if (m) sums[m[2]] = m[1]; } } catch { problems.push('SHA256SUMS.txt is missing.'); }
    for (const f of FONT_FILES) { try { const b = fs.readFileSync(path.join(dir, f)); const h = crypto.createHash('sha256').update(b).digest('hex'); files.push({ file: f, bytes: b.length, sha256: h }); if (sums[f] && sums[f] !== h) problems.push(`${f}: checksum mismatch`); else if (!sums[f]) problems.push(`${f}: no checksum listed`); } catch { problems.push(`${f}: missing`); } } }
  return (fontCheck = { dir, ok: problems.length === 0, problems, files });
}

// ---------------- browser ----------------
export function chromiumPath(): string { if (process.env.PRIMEPIP_DISABLE_CHROMIUM === '1') return ''; for (const p of [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']) if (p && fs.existsSync(p)) return p; return ''; }
let queue: Promise<unknown> = Promise.resolve(); const serial = <T>(fn: () => Promise<T>): Promise<T> => { const r = queue.then(fn, fn); queue = r.catch(() => undefined); return r; };

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const AR_RANGE = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200F,U+0660-0669,U+06F0-06F9,U+060C,U+061B,U+061F,U+066A-066C';
const LATIN_RANGE = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02AF,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0,U+A720-A7FF';
function fontCss(dir: string, ref: (f: string) => string): string {
  const face = (fam: string, file: string, w: number, range: string) => `@font-face{font-family:'${fam}';src:url('${ref(file)}') format('woff2');font-weight:${w};font-style:normal;font-display:block;unicode-range:${range}}`;
  return [face('PP Nastaliq', FONT_FILES[0], 400, AR_RANGE), face('PP Nastaliq', FONT_FILES[1], 700, AR_RANGE), face('PP Naskh', FONT_FILES[2], 400, AR_RANGE), face('PP Naskh', FONT_FILES[3], 700, AR_RANGE), face('PP Sans', FONT_FILES[4], 400, LATIN_RANGE), face('PP Sans', FONT_FILES[5], 700, LATIN_RANGE), face('PP Sans', FONT_FILES[6], 400, LATIN_EXT)].join('\n');
}
const cell = (c: string | number) => (typeof c === 'number' ? String(c) : c);
const attrs = (t: string) => { const s = scriptOf(t); return s === 'en' ? ' dir="auto"' : ` dir="auto" lang="${s === 'ur' ? 'ur' : 'ar'}" class="${s}"`; };
const cssStr = (t: string) => `"${t.replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/</g, '\\3C ').replace(/>/g, '\\3E ')}"`;
/** Numbers and prices, or a Latin word with its digits. The word is found first, so the 1 of "D1" is never moved in front of the D. */
export const NUMBER_RUN = /[A-Za-z][A-Za-z0-9]*|(?:[$€£¥₨₹+\u2212-]\s?)?\d[\d,.:/]*\d?(?:\s?[%$€£¥₨₹])?/g;
/** Inside Arabic-script text, number/currency runs are isolated left-to-right so "$2,650.50", "1:2", "−0.75%" keep their symbol on the correct side (UBA rule W2 would otherwise flip it). */
export const bidiSafe = (t: string) => { const e = esc(t); return scriptOf(t) === 'en' ? e : e.replace(NUMBER_RUN, (m) => (/^[A-Za-z]/.test(m) ? m : `<span dir="ltr">${m}</span>`)); };
export function toPrintHtml(d: PdfDoc, dir: string, marginBoxes = true): string {
  const block = (tag: string, t: string, extra = '') => `<${tag}${attrs(t)}${extra}>${bidiSafe(t)}</${tag}>`;
  let b = block('h1', d.title); if (d.subtitle) b += block('p', d.subtitle, ' style="color:#555"'); if (d.author) b += `<p class="by" dir="auto">${esc(d.author)}</p>`;
  for (const s of d.sections) {
    b += `<section>${block('h2', s.heading)}`; for (const p of s.paragraphs || []) b += block('p', p); if (s.bullets?.length) b += `<ul>${s.bullets.map((x) => block('li', x)).join('')}</ul>`;
    if (s.table) { const all = [...s.table.headers, ...s.table.rows.flat().map(String)]; const rtlCells = all.filter((x) => scriptOf(x) !== 'en').length; const tdir = rtlCells > all.length / 2 ? 'rtl' : 'ltr'; b += `<table dir="${tdir}"><thead><tr>${s.table.headers.map((h) => `<th${attrs(h)}>${bidiSafe(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map((r) => `<tr>${r.map((c) => `<td${attrs(String(c))}>${bidiSafe(cell(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
    b += '</section>';
  }
  const css = `${fontCss(dir, (f) => dir.startsWith('/') ? pathToFileURL(path.posix.join(dir, f), { windows: false }).href : pathToFileURL(path.join(dir, f)).href)}
html{-webkit-print-color-adjust:exact}body{font-family:'PP Sans','PP Naskh',sans-serif;font-size:11pt;line-height:1.6;color:#111;margin:0;text-rendering:optimizeLegibility;font-kerning:normal}
.ur{font-family:'PP Nastaliq','PP Sans',serif;line-height:2.35;font-size:12pt}.ar,.naskh-ur .ur{font-family:'PP Naskh','PP Sans',serif;line-height:1.9;font-size:12pt}.naskh-ur h1.ur{line-height:1.6}
h1{font-size:22pt;margin:0 0 4pt;line-height:1.5}h1.ur{font-size:22pt;line-height:2.2}h2{font-size:15pt;margin:18pt 0 6pt;border-bottom:1px solid #ccc;padding-bottom:3pt;break-after:avoid}h2.ur{font-size:15pt}p{margin:0 0 7pt;orphans:3;widows:3}
.by{color:#666;font-size:9.5pt}ul{margin:0 0 8pt;padding:0;list-style:none}li{margin:0 0 3pt;position:relative;padding-inline-start:16pt}li::before{content:'\\2022';position:absolute;inset-inline-start:3pt}section{break-inside:auto}
table{border-collapse:collapse;width:100%;margin:8pt 0 12pt;break-inside:auto}th,td{border:1px solid #aaa;padding:4pt 6pt;vertical-align:top;text-align:start}th{background:#eef1f5;font-weight:700}tr{break-inside:avoid}thead{display:table-header-group}
@page{size:A4;margin:20mm 16mm 18mm}${marginBoxes ? `
@page{@top-left{content:${cssStr(d.title.length > 90 ? d.title.slice(0, 89) + '…' : d.title)};font-family:'PP Nastaliq','PP Naskh','PP Sans',sans-serif;font-size:8pt;color:#666;vertical-align:bottom;padding-bottom:4mm;unicode-bidi:plaintext;white-space:nowrap;overflow:hidden}@bottom-center{content:'Page ' counter(page) ' / ' counter(pages);font-family:'PP Sans',sans-serif;font-size:8pt;color:#666;vertical-align:top;padding-top:4mm}}` : ''}`;
  return `<!doctype html><html lang="en" class="${d.urduStyle === 'naskh' ? 'naskh-ur' : ''}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src file:"><title>${esc(d.title)}</title><style>${css}</style></head><body>${b}</body></html>`;
}
/** Chromium < 131 has no @page margin boxes: use a plain-font footer template instead (no fonts embedded in templates; they are rejected when large). */
const legacyFooter = { header: '<div style="font-size:1px"></div>', footer: '<div style="font-size:8pt;color:#666;width:100%;text-align:center;font-family:sans-serif">Page <span class="pageNumber"></span> / <span class="totalPages"></span></div>' };

export interface PdfResult { data: Buffer; engine: string; chromium: string; fontsLoaded: string[]; pages: number; ms: number; browserMs?: number }
/** Renders a document to PDF. Throws PdfCapabilityError when it cannot do so faithfully. */
export function renderPdf(d: PdfDoc): Promise<PdfResult> {
  return serial(async () => {
    const t0 = Date.now(); const bin = chromiumPath(); if (!bin) throw new PdfCapabilityError('No Chromium/Chrome is installed on this host, so a faithful PDF (joined Arabic-script letters, right-to-left layout) cannot be produced here. Your text is preserved; export DOCX or HTML instead, or run this on the production container, which includes Chromium.', 'no-browser');
    const fc = verifyFonts(); if (!fc.ok) throw new PdfCapabilityError(`The bundled PDF fonts failed verification: ${fc.problems.slice(0, 3).join('; ')}`, 'fonts-missing');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfeng-'));
    try { return await withContext('plain', { javaScriptEnabled: true, offline: true }, async (ctx: any, browser: any) => {
      const tBrowser = Date.now() - t0; const page = await ctx.newPage(); const f = path.join(tmp, 'doc.html'); const major = parseInt(String(browser.version?.() || '0').split('.')[0], 10) || 0; const boxes = major >= 131; fs.writeFileSync(f, toPrintHtml(d, fc.dir, boxes));
      await page.route((u: URL) => u.protocol !== 'file:', (r: any) => r.abort()); // nothing but local files can ever load
      await page.goto(pathToFileURL(f).href, { waitUntil: 'load', timeout: 30_000 });
      // Wait for every face that the text needs, then confirm — a missing face must never become a silent substitute.
      const need = docHasArabicScript(d); const info = await page.evaluate(async (sample: string) => { await document.fonts.ready; const faces = [...document.fonts].map((x: any) => ({ f: x.family.replace(/['"]/g, ''), w: String(x.weight), s: x.status })); const loaded = faces.filter((x) => x.s === 'loaded').map((x) => `${x.f} ${x.w}`); return { loaded, faces, arabicOk: sample ? document.fonts.check('16px "PP Nastaliq"', sample) || document.fonts.check('16px "PP Naskh"', sample) : true }; }, need ? (d.sections.flatMap((s) => s.paragraphs || []).concat([d.title]).find((t) => ARABIC_RE.test(t)) || [...d.sections.map((s) => s.heading), d.title].find((t) => ARABIC_RE.test(t)) || '').slice(0, 40) : '');
      if (need) { const arabicLoaded = info.loaded.some((x: string) => /^PP (Nastaliq|Naskh)/.test(x)); if (!arabicLoaded || !info.arabicOk) throw new PdfCapabilityError('The Arabic-script font did not load, so the PDF was not produced (a fallback font would draw disconnected letters).', 'fonts-not-loaded'); }
      const data: Buffer = boxes ? await page.pdf({ printBackground: true, displayHeaderFooter: false, preferCSSPageSize: true, tagged: false, outline: false }) : await page.pdf({ format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: legacyFooter.header, footerTemplate: legacyFooter.footer, margin: { top: '20mm', bottom: '18mm', left: '16mm', right: '16mm' }, tagged: false, outline: false });
      const pages = (data.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length || 1; const version = String(browser.version?.() || '');
      return { data, engine: 'chromium+playwright', chromium: version, fontsLoaded: info.loaded, pages, ms: Date.now() - t0, browserMs: tBrowser };
    }); } catch (e: any) { if (e instanceof PdfCapabilityError) throw e; throw new PdfCapabilityError(`PDF rendering failed: ${String(e?.message || e).split('\n')[0].slice(0, 200)}`, 'render-failed'); }
    finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* none */ } }
  });
}

/** Writes the PDF without a browser, and starts the browser only when that is not possible: on the live 1 GB server a starting browser held up every visitor for over a minute. */
export async function makePdf(d: PdfDoc): Promise<PdfResult> {
  if (process.env.PRIME_PDF_BROWSER !== '1') try { const { renderPdfLight } = await import('./pdfLight.js'); return await renderPdfLight(d); }
  catch (e: any) { if (e?.code === 'fonts-missing') throw e; console.warn('[pdf] The light writer could not make this document, the browser is used:', String(e?.message || e).slice(0, 160)); }
  return renderPdf(d);
}

/** Diagnostic snapshot used by the health endpoint and the acceptance report. */
export function pdfHealth() { const fc = verifyFonts(); const bin = chromiumPath(); return { chromium: bin || null, fontsOk: fc.ok, fontDir: fc.dir || null, fontProblems: fc.problems, fonts: fc.files.map((f) => `${f.file} (${f.bytes} B)`), arabicScriptPdf: !!bin && fc.ok }; }

let selfTestCache: { at: number; value: any } | null = null;
/** Renders a tiny Urdu + English PDF in THIS container and checks fonts, embedding and joined-letter shaping evidence. Cached 10 minutes. */
let selfTestRun: Promise<any> | null = null;
export async function pdfSelfTest(force = false) {
  if (!force && selfTestCache && Date.now() - selfTestCache.at < 600_000) return selfTestCache.value;
  if (selfTestRun) return selfTestRun; // concurrent callers share one run, so a burst of requests cannot queue many renders
  selfTestRun = pdfSelfTestNow().finally(() => { selfTestRun = null; }); return selfTestRun;
}
async function pdfSelfTestNow() {
  const base = pdfHealth(); let value: any;
  try {
    const r = await makePdf({ title: 'ٹریڈنگ — Trading', sections: [{ heading: 'خلاصہ', paragraphs: ['سونے کی قیمت مستحکم رہی۔ XAUUSD $2,650.50'] }] });
    const raw = r.data.toString('latin1'); const embedded = [...new Set((raw.match(/\/BaseFont\s*\/[A-Z]{6}\+([A-Za-z-]+)/g) || []).map((m) => m.replace(/.*\+/, '')))];
    const ok = r.data.slice(0, 5).toString() === '%PDF-' && embedded.some((n) => /NotoNastaliq/.test(n)) && embedded.some((n) => /NotoSans/.test(n));
    value = { ok, ...base, engine: r.engine, chromiumVersion: r.chromium, bytes: r.data.length, pages: r.pages, renderMs: r.ms, browserReadyMs: r.browserMs, pool: poolStats(), fontsLoaded: r.fontsLoaded, embeddedFonts: embedded, testedAt: new Date().toISOString() };
  } catch (e: any) { value = { ok: false, ...base, error: String(e?.message || e).slice(0, 240), code: e?.code, testedAt: new Date().toISOString() }; }
  selfTestCache = { at: Date.now(), value }; return value;
}
