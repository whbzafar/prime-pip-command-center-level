import { describe, it, expect } from 'vitest';
import { computeIndiaBias } from '../indiaBias';

const idx = (name: string, o: any = {}) => ({ name, last: 100, change: 0, changePct: 1, open: null, high: null, low: null, prevClose: null, yearHigh: 120, yearLow: 80, pe: 22, pb: 3, divYield: 1, advances: 40, declines: 10, unchanged: 0, chg30d: 3, chg365d: 15, posIn52w: 70, asOf: 'x', ...o });
describe('india bias', () => {
  it('bullish index has bullish% > 50 and factors sum to the score', () => {
    const d: any = { updatedAt: '', indices: [idx('NIFTY 50'), idx('INDIA VIX', { changePct: -3 })], stocks: [], macro: [], usdinr: null, sensex: null, status: {} };
    const [b] = computeIndiaBias(d);
    expect(b.short.bullishPct).toBeGreaterThan(50);
    expect(b.short.bullishPct + b.short.bearishPct).toBe(100);
    const sum = b.short.factors.reduce((a, f) => a + f.points, 0);
    expect(Math.abs(sum - b.short.score)).toBeLessThan(1.5);
  });
  it('bearish index and missing data are handled', () => {
    const d: any = { updatedAt: '', indices: [idx('NIFTY BANK', { changePct: -2.5, chg30d: -8, chg365d: -10, posIn52w: 10, advances: 3, declines: 9 })], stocks: [], macro: [], usdinr: null, sensex: null, status: {} };
    const [b] = computeIndiaBias(d);
    expect(b.short.side).toBe('bear'); expect(b.long.bearishPct).toBeGreaterThan(50);
  });
});
