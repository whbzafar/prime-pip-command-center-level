import { describe, expect, it } from 'vitest';
import { detectPatterns, patternKey, type Candle } from './patterns';

const k = (i: number, o: number, h: number, l: number, c: number): Candle => ({ time: i * 3600, open: o, high: h, low: l, close: c });
const down = (n: number, start = 120): Candle[] => Array.from({ length: n }, (_, i) => k(i, start - i * 2, start - i * 2 + 0.5, start - i * 2 - 2.5, start - i * 2 - 2));
const upTrend = (n: number, start = 100): Candle[] => Array.from({ length: n }, (_, i) => k(i, start + i * 2, start + i * 2 + 2.5, start + i * 2 - 0.5, start + i * 2 + 2));

describe('candlestick patterns', () => {
  it('finds a bullish engulfing after a decline', () => {
    const cs = down(8); const last = cs[cs.length - 1];
    cs.push(k(8, last.close - 0.5, last.open + 1.5, last.close - 1, last.open + 1));
    expect(detectPatterns(cs, ['bull_engulfing']).map((h) => h.index)).toContain(8);
  });
  it('finds a hammer only after a decline and calls the same shape a hanging man after a rise', () => {
    const d = down(8); const lc = d[d.length - 1].close; d.push(k(8, lc, lc + 0.3, lc - 3, lc + 0.25));
    expect(detectPatterns(d, ['hammer']).some((h) => h.index === 8)).toBe(true);
    const u = upTrend(8); const uc = u[u.length - 1].close; u.push(k(8, uc, uc + 0.3, uc - 3, uc + 0.25));
    expect(detectPatterns(u, ['hanging_man']).some((h) => h.index === 8)).toBe(true);
    expect(detectPatterns(u, ['hammer']).some((h) => h.index === 8)).toBe(false);
  });
  it('finds a morning star', () => {
    const cs = down(6); const lc = cs[5].close;
    cs.push(k(6, lc, lc + 0.5, lc - 8.5, lc - 8)); cs.push(k(7, lc - 9, lc - 8.5, lc - 10, lc - 9.3)); cs.push(k(8, lc - 9, lc - 2, lc - 9.5, lc - 2.5));
    expect(detectPatterns(cs, ['morning_star']).some((h) => h.index === 8)).toBe(true);
  });
  it('maps free text to pattern keys', () => {
    expect(patternKey('show me bearish engulfing')).toBe('bear_engulfing');
    expect(patternKey('engulfing candle')).toBe('bull_engulfing');
    expect(patternKey('Morning Star dikhao')).toBe('morning_star');
    expect(patternKey('random')).toBeNull();
  });
});
