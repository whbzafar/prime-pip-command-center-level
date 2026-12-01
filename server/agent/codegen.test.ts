import { describe, it, expect } from 'vitest';
import { ruleToMql5, ruleToPine, setupStats } from './codegen.js';
const rule = { name: 'SBT1 London', direction: 'long' as const, entry: [{ type: 'price_above_ema' as const, period: 50 }, { type: 'breakout_high' as const, lookback: 20 }, { type: 'rsi_above' as const, period: 14, level: 50 }, { type: 'hours_utc' as const, from: 7, to: 16 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 };
describe('code generation', () => {
  it('MQL5 EA has every condition, closed-bar logic, risk sizing and the real-account guard', () => {
    const c = ruleToMql5(rule);
    expect(c).toContain('iMA(_Symbol,_Period,50'); expect(c).toContain('iHighest(_Symbol,_Period,MODE_HIGH,20,2)'); expect(c).toContain('iRSI(_Symbol,_Period,14');
    expect(c).toContain('Hour1UTC()>=7'); expect(c).toContain('stopDist*2'); expect(c).toContain('AllowRealAccount'); expect(c).toContain('trade.Buy(');
    expect((c.match(/\{/g) || []).length).toBe((c.match(/\}/g) || []).length);
  });
  it('Pine strategy mirrors the rule', () => {
    const p = ruleToPine({ ...rule, direction: 'short' });
    expect(p).toContain('//@version=5'); expect(p).toContain('ta.highest(high, 20)[1]'); expect(p).toContain('strategy.short'); expect(p).toContain('alertcondition');
  });
  it('setup stats count occurrences and win/loss by session', () => {
    const t = [{ entryTime: Date.UTC(2026, 0, 5, 8), r: 2, reason: 'target' }, { entryTime: Date.UTC(2026, 0, 6, 14), r: -1, reason: 'stop' }, { entryTime: Date.UTC(2026, 1, 6, 9), r: 2, reason: 'target' }];
    const s = setupStats(t);
    expect(s.occurrences).toBe(3); expect(s.wins).toBe(2); expect(s.winLossRatio).toBe(2);
    expect(s.bySession.find((x) => x.key.startsWith('London'))).toMatchObject({ trades: 2, wins: 2 });
  });
});

import { robustness } from './codegen.js';
it('robustness returns a 5x5 grid, a verdict and a Monte Carlo drawdown range', () => {
  const bars = Array.from({ length: 1500 }, (_, i) => { const c = 2000 + Math.sin(i / 9) * 20 + i * 0.03; return { timestamp: i * 3_600_000, open: c - 0.5, high: c + 3, low: c - 3, close: c }; });
  const r = robustness({ name: 'x', direction: 'long', entry: [{ type: 'price_above_ema', period: 20 }, { type: 'breakout_high', lookback: 10 }], stop: { atrPeriod: 14, atrMult: 1.5 }, targetR: 2, maxBars: 24 } as any, bars);
  expect(r.grid).toHaveLength(5); expect(r.grid[0]).toHaveLength(5); expect(typeof r.verdict).toBe('string');
  if (r.drawdown.median !== null) expect(r.drawdown.worst5pct!).toBeGreaterThanOrEqual(r.drawdown.median);
});
