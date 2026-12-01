import { describe, it, expect } from 'vitest';
import { scanRule, lastClosedIndex } from './scan.js';
import type { Bar } from './backtest.js';

const H = 3_600_000;
const bars: Bar[] = Array.from({ length: 200 }, (_, i) => { const c = 2000 + i * 0.5 + (i === 199 ? 10 : 0); return { timestamp: i * H, open: c - 0.2, high: c + 0.5, low: c - 0.5, close: c }; });
const rule = { name: 'Uptrend breakout', direction: 'long' as const, entry: [{ type: 'price_above_ema' as const, period: 50 }, { type: 'breakout_high' as const, lookback: 20 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 };

describe('live scan', () => {
  it('reports every condition with real values and a ready signal with a trade plan', () => {
    const s = scanRule(rule, bars);
    expect(s.total).toBe(2); expect(s.met).toBe(2); expect(s.ready).toBe(true);
    expect(s.checks[0].text).toMatch(/EMA50/);
    expect(s.plan!.stop).toBeLessThan(s.plan!.entry); expect(s.plan!.target).toBeGreaterThan(s.plan!.entry);
  });
  it('is not ready when a condition fails', () => {
    const s = scanRule({ ...rule, entry: [{ type: 'rsi_below', period: 14, level: 30 }] }, bars);
    expect(s.ready).toBe(false); expect(s.met).toBe(0);
  });
  it('never uses the candle that is still forming', () => {
    expect(lastClosedIndex(bars, H, 199 * H + 10)).toBe(198);
    expect(lastClosedIndex(bars, H, 200 * H)).toBe(199);
  });
});
