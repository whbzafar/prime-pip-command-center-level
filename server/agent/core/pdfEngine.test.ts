import { describe, it, expect } from 'vitest';
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
import { verifyFonts, fontDir, scriptOf, hasArabicScript, docHasArabicScript, bidiSafe, toPrintHtml, renderPdf, chromiumPath, pdfSelfTest, PdfCapabilityError, FONT_FILES } from './pdfEngine';

describe('pdf engine: fonts', () => {
  it('bundled fonts exist and match their SHA-256 list', () => { const v = verifyFonts(true); expect(v.problems).toEqual([]); expect(v.ok).toBe(true); expect(v.files.length).toBe(FONT_FILES.length); });
  it('a corrupted font is detected and refused (never rendered with a wrong font)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fnt-')); for (const f of fs.readdirSync(fontDir())) fs.copyFileSync(path.join(fontDir(), f), path.join(tmp, f));
    const b = fs.readFileSync(path.join(tmp, FONT_FILES[0])); b[1000] ^= 0xff; fs.writeFileSync(path.join(tmp, FONT_FILES[0]), b);
    process.env.PDF_FONT_DIR = tmp; try { const v = verifyFonts(true); expect(v.ok).toBe(false); expect(v.problems.join()).toMatch(/checksum mismatch/); await expect(renderPdf({ title: 'اردو', sections: [{ heading: 'a', paragraphs: ['سونا'] }] })).rejects.toBeInstanceOf(PdfCapabilityError); } finally { delete process.env.PDF_FONT_DIR; verifyFonts(true); fs.rmSync(tmp, { recursive: true, force: true }); }
  }, 60_000);
});
describe('pdf engine: language handling', () => {
  it('detects Urdu vs Arabic vs English per block', () => { expect(scriptOf('سونے کی قیمت')).toBe('ur'); expect(scriptOf('ارتفع سعر الذهب')).toBe('ar'); expect(scriptOf('Gold price')).toBe('en'); expect(hasArabicScript('abc')).toBe(false); expect(docHasArabicScript({ title: 'x', sections: [{ heading: 'ب', paragraphs: [] }] })).toBe(true); });
  it('isolates numbers and currency inside RTL text only', () => { expect(bidiSafe('قیمت $2,650.50 ہے')).toContain('<span dir="ltr">$2,650.50</span>'); expect(bidiSafe('ٹریڈ 1:2 اور −0.75%')).toMatch(/<span dir="ltr">1:2<\/span>.*<span dir="ltr">−0\.75%<\/span>/); expect(bidiSafe('Price $2,650.50')).toBe('Price $2,650.50'); });
  it('escapes markup in every block', () => { const h = toPrintHtml({ title: '<b>ٹریڈ</b>', sections: [{ heading: 'h', paragraphs: ['<script>x</script> سونا'] }] }, '/f'); expect(h).not.toMatch(/<script/i); expect(h).toContain("default-src 'none'"); expect(h).toContain('dir="auto"'); expect(h).toContain("lang=\"ur\""); });
  it('a hostile title cannot break out of the CSS string or the page', () => { const h = toPrintHtml({ title: '"}</style><script>alert(1)</script>', sections: [{ heading: 'h' }] }, '/f'); expect(h).not.toMatch(/<script/i); expect((h.match(/<\/style>/g) || []).length).toBe(1); expect(h).toContain('\\3C '); });
  it('only local files can load (fonts are bundled, never downloaded)', () => { const h = toPrintHtml({ title: 't', sections: [{ heading: 'h' }] }, '/fonts'); expect(h).not.toMatch(/https?:\/\//); expect(h).toContain('file:///fonts/'); });
});
describe('pdf engine: real render (needs a browser)', () => {
  const have = !!chromiumPath();
  (have ? it : it.skip)('multi-page mixed Urdu/English PDF: fonts loaded, embedded, footer present, several pages', async () => {
    const para = 'سونے کی قیمت آج امریکی ڈالر کے مقابلے میں مستحکم رہی۔ تاجروں کو چاہیے کہ ہر ٹریڈ میں اپنے اکاؤنٹ کا صرف ایک فیصد خطرہ مول لیں۔ Risk 1% per trade, $2,650.50.';
    const r = await renderPdf({ title: 'ٹریڈنگ رپورٹ — Report', sections: Array.from({ length: 8 }, (_, i) => ({ heading: `باب ${i + 1} — Chapter ${i + 1}`, paragraphs: [para, para, para], table: { headers: ['نام', 'Value'], rows: [['ایک', 1], ['دو', '2,000']] } })) });
    expect(r.pages).toBeGreaterThanOrEqual(3); expect(r.fontsLoaded.join()).toMatch(/Nastaliq/); expect(r.fontsLoaded.join()).toMatch(/PP Sans/);
    const f = path.join(os.tmpdir(), `acc-${Date.now()}.pdf`); fs.writeFileSync(f, r.data);
    try { const fonts = execFileSync('pdffonts', [f]).toString(); expect(fonts).toMatch(/NotoNastaliqUrdu/); expect(fonts).toMatch(/NotoSans/); expect(fonts.split('\n').filter((l) => /yes yes yes/.test(l)).length).toBeGreaterThanOrEqual(3); const t = execFileSync('pdftotext', [f, '-']).toString(); expect(t).toMatch(/Page 1 \/ \d+/); expect(t).toMatch(/Page 3 \/ \d+/); } catch (e: any) { if (e.code !== 'ENOENT') throw e; } finally { fs.rmSync(f, { force: true }); }
  }, 120_000);
  (have ? it : it.skip)('self-test (the production health check) passes here', async () => { const h = await pdfSelfTest(true); expect(h.error).toBeUndefined(); expect(h.ok).toBe(true); expect(h.embeddedFonts.join()).toMatch(/NotoNastaliq/); }, 120_000);
});
