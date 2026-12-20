import { describe, it, expect } from 'vitest';
import { unscoredGroups, classLabel } from './unscored';

describe('unscoredGroups', () => {
  it('lists only unscored assets, grouped by class, with the scorer reason', () => {
    const g = unscoredGroups([
      { symbol: 'EURUSD', name: 'Euro', assetClass: 'FOREX', score: 12 },
      { symbol: 'PPL', name: 'Pakistan Petroleum', assetClass: 'STOCKS', score: null, summary: 'Not enough live data to score PPL yet.' },
      { symbol: 'OGDC', name: 'OGDC', assetClass: 'STOCKS', score: null },
      { symbol: 'KSE100', name: 'KSE 100', assetClass: 'INDICES', score: null, summary: 'Not enough live data to score KSE 100 yet.' },
    ]);
    expect(g.map((x) => [x.assetClass, x.assets.length])).toEqual([['STOCKS', 2], ['INDICES', 1]]);
    expect(g[0].assets[1].reason).toMatch(/Not enough live data/);
    expect(classLabel('STOCKS')).toBe('Stocks');
  });
  it('returns nothing when every asset has a score', () => {
    expect(unscoredGroups([{ symbol: 'A', name: 'A', assetClass: 'FOREX', score: 1 }])).toEqual([]);
  });
});
