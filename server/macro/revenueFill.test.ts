import { describe, it, expect } from 'vitest';
import { fillRevenue, trailingFromQuarterly, type TsMap } from './sources/revenueFill.js';

describe('fillRevenue', () => {
  it('rebuilds revenue as gross profit + cost of revenue on shared dates only', () => {
    const { ts, basis } = fillRevenue({
      annualGrossProfit: [['2024-12-31', 60], ['2025-12-31', 71.24]],
      annualCostOfRevenue: [['2025-12-31', 252.665]],
    } as TsMap);
    expect(ts.annualTotalRevenue).toEqual([['2025-12-31', 323.905]]);
    expect(basis).toMatch(/gross profit \+ cost of revenue/);
    expect(ts.annualGrossProfit).toBeUndefined(); // helper series are removed again
  });
  it('falls back to reported operating revenue, never to an invented number', () => {
    const { ts, basis } = fillRevenue({ annualOperatingRevenue: [['2025-12-31', 100], ['2024-12-31', 90]] } as TsMap);
    expect(ts.annualTotalRevenue).toEqual([['2024-12-31', 90], ['2025-12-31', 100]]);
    expect(basis).toMatch(/operating revenue/);
    expect(fillRevenue({} as TsMap).ts.annualTotalRevenue).toBeUndefined();
  });
  it('keeps a direct TotalRevenue series untouched', () => {
    const { ts, basis } = fillRevenue({ annualTotalRevenue: [['2025-12-31', 5]], annualOperatingRevenue: [['2025-12-31', 9]] } as TsMap);
    expect(ts.annualTotalRevenue).toEqual([['2025-12-31', 5]]);
    expect(basis).toBeNull();
  });
  it('builds trailing revenue only from four genuinely consecutive quarters', () => {
    const q = [['2025-03-31', 10], ['2025-06-30', 11], ['2025-09-30', 12], ['2025-12-31', 13]] as [string, number][];
    expect(trailingFromQuarterly(q)).toEqual([['2025-12-31', 46]]);
    const gap = [['2025-03-31', 10], ['2025-09-30', 12], ['2025-12-31', 13], ['2026-03-31', 14]] as [string, number][];
    expect(trailingFromQuarterly(gap)).toEqual([]);
    const r = fillRevenue({ quarterlyGrossProfit: q.map(([d, v]) => [d, v / 2] as [string, number]), quarterlyCostOfRevenue: q.map(([d, v]) => [d, v / 2] as [string, number]) } as TsMap);
    expect(r.ts.trailingTotalRevenue).toEqual([['2025-12-31', 46]]);
  });
});

it('keeps annual and quarterly provenance separate and rejects reversed dates', () => {
  const result = fillRevenue({
    annualOperatingRevenue: [['2025-12-31', 80]],
    quarterlyGrossProfit: [['2025-09-30', 20]],
    quarterlyCostOfRevenue: [['2025-09-30', 2]],
  });
  expect(result.bases.annual).toContain('operating revenue');
  expect(result.bases.quarterly).toContain('gross profit');
  expect(trailingFromQuarterly([['2025-12-31',1],['2025-09-30',2],['2025-06-30',3],['2025-03-31',4]])).toEqual([]);
});
