import { describe, it, expect } from 'vitest';
import { planChallenge } from './fundedMath';

const base = { balance: 100000, targetPct: 8, dailyLossPct: 5, maxLossPct: 10, riskPct: 0.5, winRatePct: 45, rr: 2, stopDollars: 5, days: 30 };
describe('planChallenge', () => {
  it('converts percentages to dollars', () => {
    const p = planChallenge(base);
    expect(p.riskUsd).toBe(500); expect(p.targetUsd).toBe(8000); expect(p.dailyLossUsd).toBe(5000); expect(p.maxLossUsd).toBe(10000);
  });
  it('counts losses to each limit and R needed', () => {
    const p = planChallenge(base);
    expect(p.lossesToDaily).toBe(10); expect(p.lossesToMax).toBe(20); expect(p.rNeeded).toBe(16);
  });
  it('expectancy and trades needed', () => {
    const p = planChallenge(base); // 0.45*2 - 0.55 = 0.35R
    expect(p.expectancyR).toBeCloseTo(0.35, 10); expect(p.tradesNeeded).toBe(Math.ceil(16 / 0.35));
    expect(p.tradesPerDay).toBeCloseTo(Math.round((p.tradesNeeded! / 30) * 10) / 10, 10);
  });
  it('XAUUSD lots: $500 risk / ($5 stop x 100 oz) = 1.00 lot', () => { expect(planChallenge(base).lotsXau).toBe(1); });
  it('flags negative expectancy and no trades estimate', () => {
    const p = planChallenge({ ...base, winRatePct: 30, rr: 1 });
    expect(p.tradesNeeded).toBeNull(); expect(p.safe).toBe(false); expect(p.warnings.join(' ')).toMatch(/expectancy/i);
  });
  it('warns on oversized risk', () => { const p = planChallenge({ ...base, riskPct: 2.5 }); expect(p.warnings.join(' ')).toMatch(/above 1%/); });
  it('never returns NaN for empty input', () => {
    const p = planChallenge({ balance: NaN, targetPct: 0, dailyLossPct: 0, maxLossPct: 0, riskPct: 0, winRatePct: 0, rr: 0, stopDollars: 0, days: 0 });
    for (const v of [p.riskUsd, p.targetUsd, p.lossesToDaily, p.rNeeded, p.lotsXau]) expect(Number.isFinite(v)).toBe(true);
  });
});
