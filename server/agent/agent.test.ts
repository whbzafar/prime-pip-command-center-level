import { describe, it, expect } from 'vitest';
import { validateRule, type Rule } from './rule.js';
import { backtest, ema, rsi, atr, type Bar } from './backtest.js';

// Synthetic fixtures — test scaffolding only, never shown to users as market data.
const mk = (closes: number[], range = 1): Bar[] => closes.map((c, i) => ({ timestamp: 1_700_000_000_000 + i * 3_600_000, open: i ? closes[i - 1] : c, high: Math.max(c, i ? closes[i - 1] : c) + range, low: Math.min(c, i ? closes[i - 1] : c) - range, close: c }));
const base: Rule = { name: 't', direction: 'long', entry: [{ type: 'breakout_high', lookback: 5 }], stop: { atrPeriod: 5, atrMult: 1 }, targetR: 2, maxBars: 20 };

describe('validateRule', () => {
  it('asks for what is missing instead of guessing', () => {
    const v = validateRule({ name: 'x' });
    expect(v.ok).toBe(false);
    if ('questions' in v) expect(v.questions.map((q) => q.field)).toEqual(expect.arrayContaining(['direction', 'entry', 'stop', 'targetR', 'maxBars']));
  });
  it('rejects unknown conditions and bad numbers', () => {
    expect(validateRule({ ...base, entry: [{ type: 'magic' }] }).ok).toBe(false);
    expect(validateRule({ ...base, entry: [{ type: 'ema_cross_up', fast: 50, slow: 20 }] }).ok).toBe(false);
    expect(validateRule({ ...base, targetR: -1 }).ok).toBe(false);
  });
  it('accepts a complete rule', () => expect(validateRule(base).ok).toBe(true));
});

describe('indicators', () => {
  it('ema of a constant is that constant', () => expect(ema(new Array(30).fill(5), 10)[29]).toBeCloseTo(5));
  it('rsi is 100 on a pure uptrend', () => expect(rsi(Array.from({ length: 40 }, (_, i) => i), 14)[39]).toBe(100));
  it('atr of constant-range bars equals the range', () => expect(atr(mk(new Array(40).fill(10), 1), 14)[39]).toBeCloseTo(2));
});

describe('backtest honesty', () => {
  it('enters at the NEXT bar open, never the signal bar', () => {
    const c = [...new Array(10).fill(100), 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120];
    const bars = mk(c);
    const rep = backtest(base, bars);
    const t = rep.trades[0];
    const sig = bars.findIndex((b, i) => i >= 10 && b.close === 110);
    expect(t.entryTime).toBe(bars[sig + 1].timestamp);
    expect(t.entry).toBe(bars[sig + 1].open);
  });
  it('assumes the stop is hit first when stop and target are in one bar', () => {
    const bars = mk([...new Array(10).fill(100), 110, 110, 110, 110, 110]);
    bars[11] = { ...bars[11], high: 200, low: 50 }; // huge bar touches both
    const rep = backtest({ ...base, entry: [{ type: 'breakout_high', lookback: 5 }] }, bars);
    expect(rep.trades[0].reason).toBe('stop');
    expect(rep.trades[0].r).toBeLessThan(0);
  });
  it('subtracts costs from every trade', () => {
    const bars = mk([...new Array(10).fill(100), ...Array.from({ length: 30 }, (_, i) => 110 + i)]);
    const a = backtest(base, bars, { costPerTradeR: 0 }), b = backtest(base, bars, { costPerTradeR: 0.3 });
    expect(a.trades[0].r - b.trades[0].r).toBeCloseTo(0.3, 2);
  });
  it('refuses to call a tiny sample promising', () => {
    const rep = backtest(base, mk(Array.from({ length: 60 }, (_, i) => 100 + i)));
    expect(rep.verdict.level).toBe('insufficient');
  });
});
