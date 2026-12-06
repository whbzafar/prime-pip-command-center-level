import { describe, it, expect } from 'vitest';
import { goldOutlook, horizonScore, biasOf } from './goldOutlook.js';
import type { AssetResult, MacroSnapshot, PillarResult } from './types.js';

const pil = (id: string, score: number | null, coverage = 1): PillarResult => ({ id, name: id, description: '', weight: 10, score, bullishPct: null, coverage, indicators: [], reasoning: '' });
const gold = (scores: Record<string, number | null>, confidence = 80): AssetResult => ({ symbol: 'XAU', name: 'Gold', assetClass: 'COMMODITIES', score: 0, bullishPct: 50, bearishPct: 50, bias: 'NEUTRAL', confidence,
  pillars: Object.entries(scores).map(([k, v]) => pil(k, v)), summary: '', topDrivers: [], updatedAt: new Date().toISOString() });
const snap = (a: AssetResult): MacroSnapshot => ({ generatedAt: new Date().toISOString(), assets: [a], pairs: [], correlations: { w30: null, w90: null }, releases: [], upcoming: [], sources: [], methodologyVersion: 't' });

describe('gold outlook', () => {
  it('weights are renormalised and bounded', () => {
    const a = gold({ rates: 50, dollar: 50, risk: 50, usd: 50, positioning: 50, inflation: 50 });
    for (const h of ['daily', 'short', 'long'] as const) expect(horizonScore(a, h).score).toBe(50);
  });
  it('long-term ignores fear and short-term dollar', () => {
    const a = gold({ rates: 40, dollar: -100, risk: -100, usd: 40, positioning: 40, inflation: 40 });
    expect(horizonScore(a, 'long').score).toBe(40);
    expect(horizonScore(a, 'daily').score!).toBeLessThan(0);
  });
  it('missing pillars are skipped, none gives null', () => {
    expect(horizonScore(gold({ rates: null, dollar: null }), 'daily').score).toBeNull();
    expect(horizonScore(gold({ rates: 20, dollar: null }), 'daily').score).toBe(20);
  });
  it('bias thresholds', () => { expect(biasOf(30)).toBe('BULLISH'); expect(biasOf(9.9)).toBe('NEUTRAL'); expect(biasOf(-60)).toBe('STRONG_BEARISH'); });
  it('builds three horizons with honest conviction', () => {
    const o = goldOutlook(snap(gold({ rates: 60, dollar: 50, risk: 40, usd: 50, positioning: 40, inflation: 30 })))!;
    expect(o.horizons.map((h) => h.horizon)).toEqual(['daily', 'short', 'long']);
    expect(o.horizons[0].conviction).toBe('high');
    const m = goldOutlook(snap(gold({ rates: 5, dollar: -4, risk: 3, usd: 2, positioning: -2, inflation: 1 }, 30)))!;
    expect(m.horizons.every((h) => h.conviction === 'low')).toBe(true);
  });
});
