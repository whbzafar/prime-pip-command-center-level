import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { generateDocument, normalise, specFromMarkdown, wellFormed, DOC_FORMATS, type DocFormat } from './documents';

const SPEC = {
  title: 'Gold Weekly Plan & Review', subtitle: 'XAUUSD <session notes>', author: 'Wahab',
  sections: [
    { heading: 'Summary', paragraphs: ['Gold held above support "2650" & bounced.', 'Second paragraph.'], bullets: ['Wait for the sweep', 'Risk 1% per trade'] },
    { heading: 'Levels', table: { headers: ['Level', 'Price', 'Note'], rows: [['Support', 2650.5, 'daily'], ['Resistance', 2712, '=HYPERLINK("x")'], ['Pivot', 2680, 'a,b "q"']] } },
    { heading: 'Urdu', paragraphs: ['سونے کی قیمت آج مستحکم رہی'] },
  ],
};
const soffice = fs.existsSync('/usr/bin/soffice');

describe('document generation', () => {
  for (const f of DOC_FORMATS) {
    it(`${f}: generates, passes its own checks, is non-empty`, async () => {
      const g = await generateDocument(SPEC, f as DocFormat);
      expect(g.data.length).toBeGreaterThan(50); expect(g.name.endsWith(`.${f}`)).toBe(true);
      expect(g.checks.length).toBeGreaterThan(0); expect(g.checks.every((c) => c.ok)).toBe(true);
    }, 60_000);
  }

  it('CSV neutralises formula injection and quotes correctly', async () => {
    const g = await generateDocument(SPEC, 'csv'); const t = g.data.toString('utf8');
    expect(t).toContain(`'=HYPERLINK`); expect(t).toContain('"a,b ""q"""'); expect(t.startsWith('﻿')).toBe(true);
  });
  it('CSV without a table is refused, not faked', async () => { await expect(generateDocument({ title: 'x', sections: [{ heading: 'a', paragraphs: ['b'] }] }, 'csv')).rejects.toThrow(/needs a table/); });
  it('HTML escapes markup and has no script', async () => { const g = await generateDocument({ title: '<script>alert(1)</script>', sections: [{ heading: 'h', paragraphs: ['<img src=x onerror=1>'] }] }, 'html'); const h = g.data.toString(); expect(h).not.toMatch(/<script/i); expect(h).not.toContain('<img'); });
  it('rejects bad input', () => { expect(() => normalise(null)).toThrow(); expect(() => normalise({ title: '', sections: [{}] })).toThrow(/title/); expect(() => normalise({ title: 'a', sections: [] })).toThrow(/section/); expect(() => normalise({ title: 'a', sections: [{ heading: 'h', table: { headers: [], rows: [] } }] })).toThrow(/column/); });
  it('unknown format refused', async () => { await expect(generateDocument(SPEC, 'exe' as any)).rejects.toThrow(/Unknown format/); });
  it('file names are safe', async () => { const g = await generateDocument({ title: '../../etc/pass:wd*?', sections: [{ heading: 'h', paragraphs: ['x'] }] }, 'md'); expect(g.name).toMatch(/^[\p{L}\p{N} _.-]+$/u); expect(g.name).not.toContain('/'); });
  it('markdown input becomes sections, bullets and tables', () => { const s = specFromMarkdown('# T\n\n## A\ntext one\ntext two\n- b1\n- b2\n\n## B\n| x | y |\n|---|---|\n| 1 | two |\n'); expect(s.title).toBe('T'); expect(s.sections[0].paragraphs![0]).toBe('text one text two'); expect(s.sections[0].bullets).toEqual(['b1', 'b2']); expect(s.sections[1].table!.rows[0]).toEqual([1, 'two']); });
  it('well-formed checker catches broken XML', () => { expect(wellFormed('<a><b>x</b></a>')).toBeNull(); expect(wellFormed('<a><b>x</a></b>')).toMatch(/mismatched/); expect(wellFormed('<a>x & y</a>')).toMatch(/&/); expect(wellFormed('<a>')).toMatch(/unclosed/); });
  it('built-in PDF fallback reports non-Latin loss honestly', async () => {
    const old = process.env.CHROME_PATH; const g = await generateDocument(SPEC, 'pdf'); expect(g.engine.length).toBeGreaterThan(0); if (g.engine.startsWith('built-in')) expect(g.warnings.join(' ')).toMatch(/\?/); void old;
  }, 60_000);
  it('a corrupted file fails validation', async () => { const { validate } = await import('./documents'); const g = await generateDocument(SPEC, 'docx'); const bad = Buffer.from(g.data.subarray(0, 200)); const c = await validate('docx', bad, normalise(SPEC)); expect(c.some((x) => !x.ok)).toBe(true); });

  (soffice ? describe : describe.skip)('opens in real LibreOffice (independent of our own validator)', () => {
    for (const f of ['docx', 'pptx', 'xlsx'] as const) {
      it(`${f} converts to PDF and keeps the text`, async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-')); const file = path.join(dir, `in.${f}`); fs.writeFileSync(file, (await generateDocument(SPEC, f)).data);
        execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/p`, '--convert-to', 'pdf', '--outdir', dir, file], { timeout: 120_000, stdio: 'pipe' });
        const pdf = fs.readFileSync(path.join(dir, 'in.pdf')); const { PDFParse } = await import('pdf-parse'); const r: any = await new PDFParse({ data: new Uint8Array(pdf) }).getText(); const txt = String(r.text || '');
        expect(txt).toContain('Gold Weekly Plan'); expect(txt).toMatch(/Support|2650/); fs.rmSync(dir, { recursive: true, force: true });
      }, 150_000);
    }
  });
});
