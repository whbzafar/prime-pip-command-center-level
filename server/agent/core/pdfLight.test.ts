import { describe, expect, it } from 'vitest';
import { inline, renderPdfLight } from './pdfLight';
import { bidiSafe, makePdf } from './pdfEngine';
import { generateDocument } from './documents';

const read = async (data: Buffer) => { const { PDFParse } = await import('pdf-parse'); const p = new PDFParse({ data: new Uint8Array(data) }); const r: any = await p.getText(); await p.destroy?.(); return { pages: r.pages.length as number, text: String(r.text).replace(/\s+/g, ' ') }; };

describe('light PDF writer (no browser)', () => {
  it('writes every word, the title and the page numbers', async () => {
    const r = await makePdf({ title: 'Gold check: weekly summary', subtitle: 'XAUUSD', author: 'Prime', sections: [{ heading: 'Market', paragraphs: ['**Price held above 3,640**, the low of last week.'], bullets: ['Resistance 3,690', 'Café, “quotes”, €1,200'] }] });
    expect(r.engine).toBe('light'); expect(r.pages).toBe(1); expect(r.data.subarray(0, 5).toString()).toBe('%PDF-'); const t = await read(r.data);
    for (const w of ['Gold check: weekly summary', 'XAUUSD', 'Market', 'Price held above 3,640', ', the low of last week.', 'Resistance 3,690', 'Café, “quotes”, €1,200', '1 / 1']) expect(t.text).toContain(w); expect(t.text).not.toContain('**');
  });
  it('a long table goes over several pages: the head is repeated and no row is lost', async () => {
    const rows = Array.from({ length: 150 }, (_, i) => [`Row-${i + 1}`, 'USD', i % 7 ? 'Core PCE Price Index' : 'Commitments of Traders, speculative net positions in gold futures and options', i]);
    const r = await renderPdfLight({ title: 'Events', sections: [{ heading: 'All', table: { headers: ['Number', 'Currency', 'Event', 'Value'], rows } }] }); const t = await read(r.data);
    expect(r.pages).toBeGreaterThan(3); expect(t.pages).toBe(r.pages); expect(t.text.match(/Number Currency Event Value/g)?.length).toBe(r.pages); for (let i = 1; i <= 150; i++) expect(t.text).toContain(`Row-${i} `); expect(r.ms).toBeLessThan(5000);
  });
  it('one enormous cell and a word without spaces neither hang it nor lose text', async () => {
    const words = Array.from({ length: 2500 }, (_, i) => `w${i}`).join(' '); const r = await renderPdfLight({ title: 'Big', sections: [{ heading: 'One', paragraphs: ['x'.repeat(900)], table: { headers: ['A', 'B'], rows: [[words, 'end']] } }] }); const t = await read(r.data);
    expect(r.pages).toBeGreaterThan(2); for (const i of [0, 1200, 2499]) expect(t.text).toMatch(new RegExp(`\\bw${i}\\b`)); expect(t.text.replace(/\s/g, '').match(/x{20,}/g)!.join('').length).toBeGreaterThanOrEqual(900);
  });
  it('Urdu and Arabic use their own embedded fonts and pass the checks of the document maker', async () => {
    const g = await generateDocument({ title: 'سونے کا خلاصہ', sections: [{ heading: 'خلاصہ', paragraphs: ['سونے کی قیمت $3,646.70 پر بند ہوئی اور D1 پر رجحان نیچے ہے۔'], table: { headers: ['وقت', 'واقعہ'], rows: [['26 دسمبر', 'مہنگائی']] } }, { heading: 'ملخص', paragraphs: ['استقر سعر الذهب اليوم.'] }] }, 'pdf');
    const raw = g.data.toString('latin1'); expect(raw).toMatch(/NotoNastaliqUrdu/); expect(raw).toMatch(/NotoNaskhArabic/); expect(g.engine).toMatch(/built-in/); expect(g.pages).toBe(1); expect(g.checks.every((c) => c.ok)).toBe(true);
  });
  it('a comma stays at its bold word, and a timeframe keeps its order inside Urdu text', () => {
    expect(inline('**Price 3,640**, low').map((w) => [w.s, w.bold, !!w.glued])).toEqual([['Price', true, false], ['3,640', true, false], [',', false, true], ['low', false, false]]);
    expect(bidiSafe('رجحان D1 پر')).not.toContain('<span'); expect(bidiSafe('قیمت $2,650.50 ہے')).toContain('<span dir="ltr">$2,650.50</span>');
  });
  it('a letter that no font here has is never dropped silently', async () => { await expect(renderPdfLight({ title: 'x \u{12000}', sections: [{ heading: 'h' }] })).rejects.toThrow(/No font/); });
});
