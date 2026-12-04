import { describe, expect, it } from 'vitest';
import { normalizePhone, setupCaption } from '../whatsapp';
import { renderSetupImage } from '../setupChart';

describe('WhatsApp numbers', () => {
  it('normalises Pakistani and international formats', () => {
    expect(normalizePhone('03406671495')).toBe('923406671495');
    expect(normalizePhone('+92 340 6671495')).toBe('923406671495');
    expect(normalizePhone('00923406671495')).toBe('923406671495');
    expect(normalizePhone('3406671495')).toBe('923406671495');
    expect(normalizePhone('0501234567', 'United Arab Emirates')).toBe('971501234567');
    expect(normalizePhone('+447911123456')).toBe('447911123456');
    expect(normalizePhone('12345')).toBeNull(); expect(normalizePhone('')).toBeNull(); expect(normalizePhone(undefined)).toBeNull();
  });
});
describe('setup message', () => {
  const ev: any = { id: 'x', kind: 'ACTIVATED', symbol: 'XAUUSD', display: 'XAUUSD', side: 1, level: 2, time: Date.UTC(2026, 11, 4, 9), price: 4286.2, stop: 4277.2, target: 4304.2, zoneTop: 4287.2, zoneBottom: 4281.2, models: ['SBT 7A', 'SBT 9B'] };
  it('carries model, level, entry, stop and target', () => {
    const t = setupCaption(ev);
    expect(t).toMatch(/BUY XAUUSD/); expect(t).toMatch(/Level 2/); expect(t).toMatch(/SBT 7A \+ SBT 9B/); expect(t).toMatch(/4277\.20/); expect(t).toMatch(/4304\.20/);
  });
  it('draws a PNG picture', async () => {
    const bars = Array.from({ length: 60 }, (_, i) => ({ time: Date.UTC(2026, 11, 1) + i * 3_600_000, open: 4200 + i, high: 4206 + i, low: 4195 + i, close: 4203 + i }));
    const img = await renderSetupImage({ symbol: 'XAUUSD', display: 'XAUUSD', side: 1, level: 2, kind: 'ACTIVATED', models: ['SBT 7A'], price: 4260, stop: 4250, target: 4280, zoneTop: 4262, zoneBottom: 4256, asOf: bars[59].time + 3_600_000 }, bars);
    expect(img.subarray(0, 4).toString('hex')).toBe('89504e47'); expect(img.length).toBeGreaterThan(20_000);
  });
});
