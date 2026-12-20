import { describe, it, expect, vi } from 'vitest';
import { loadFred, fredStatusText, type FredLoadDeps } from '../marketFundamentalsFeed';

vi.mock('../util/calm.js', () => ({ calm: async () => {} }));

const day = (n: number) => new Date(Date.UTC(2026, 11, 20) - n * 86_400_000).toISOString().slice(0, 10);
const NOW = Date.UTC(2026, 11, 20);
const pts = (v: number, ageDays = 1) => [{ date: day(ageDays), value: v }, { date: day(ageDays + 1), value: v - 1 }];

function deps(over: Partial<FredLoadDeps> = {}): FredLoadDeps {
  return { fetchSeries: async () => pts(1), eia: async () => pts(2), cached: () => [], readCache: () => ({}), writeCache: () => {}, pause: async () => {}, now: () => NOW, ...over };
}

describe('loadFred', () => {
  it('uses fetched series as they are and reports nothing missing', async () => {
    const r = await loadFred(deps());
    expect(r.missing).toEqual([]);
    expect(r.fromMacro).toEqual([]);
    expect(fredStatusText(r)).toMatch(/^\d+ series$/);
  });

  it('retries a failed series once and counts it as recovered', async () => {
    const calls: Record<string, number> = {};
    const r = await loadFred(deps({ fetchSeries: async (id) => { calls[id] = (calls[id] || 0) + 1; return id === 'VIXCLS' && calls[id] === 1 ? null : pts(3); } }));
    expect(r.series.VIXCLS).toBeTruthy();
    expect(r.retried).toBe(1);
    expect(r.missing).not.toContain('VIXCLS');
    expect(fredStatusText(r)).toContain('1 recovered on retry');
  });

  it('fills a still-missing series from the macro engine only when that copy is current', async () => {
    const r = await loadFred(deps({
      fetchSeries: async (id) => (id === 'VIXCLS' || id === 'NFCI' ? null : pts(3)),
      cached: (id) => (id === 'VIXCLS' ? pts(17.5, 2) : id === 'NFCI' ? pts(-0.5, 60) : []),
    }));
    expect(r.fromMacro).toEqual(['VIXCLS']);
    expect(r.series.VIXCLS[0].value).toBe(17.5);
    expect(r.series.NFCI).toBeUndefined();
    expect(r.missing).toContain('NFCI');
    expect(fredStatusText(r)).toContain('missing: NFCI');
  });

  it('never invents values: a series with no data anywhere stays absent', async () => {
    const r = await loadFred(deps({ fetchSeries: async () => null, eia: async () => null }));
    expect(Object.keys(r.series)).toEqual([]);
    expect(r.missing.length).toBeGreaterThan(15);
  });

  it('rejects a stale macro copy (daily series older than 10 days)', async () => {
    const r = await loadFred(deps({ fetchSeries: async (id) => (id === 'DGS10' ? null : pts(4)), cached: (id) => (id === 'DGS10' ? pts(4.1, 30) : []) }));
    expect(r.series.DGS10).toBeUndefined();
  });

  it('falls back to the last good saved copy when fetching fails, and saves fresh series for next time', async () => {
    let written: Record<string, any> = {};
    const saved = { VIXCLS: pts(18.2, 1), OVXCLS: pts(30, 40) };
    const r = await loadFred(deps({
      fetchSeries: async (id) => (id === 'DGS10' ? pts(4.2) : null),
      eia: async () => null,
      readCache: () => saved as any,
      writeCache: (c) => { written = c; },
    }));
    expect(r.fromCache).toEqual(['VIXCLS']);
    expect(r.series.OVXCLS).toBeUndefined();
    expect(r.series.VIXCLS[0].value).toBe(18.2);
    expect(Object.keys(written)).toContain('DGS10');
    expect(Object.keys(written)).toContain('VIXCLS');
    expect(Object.keys(written)).not.toContain('OVXCLS');
  });

  it('does not overwrite the saved copy when nothing was fetched', async () => {
    const write = vi.fn();
    await loadFred(deps({ fetchSeries: async () => null, eia: async () => null, readCache: () => ({ VIXCLS: pts(18, 1) }) as any, writeCache: write }));
    expect(write).not.toHaveBeenCalled();
  });
});

import { betaVs } from '../marketFundamentalsFeed.js';
describe('betaVs', () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
  const mk = (ds: string[], f: (i: number) => number) => { let v = 100; return ds.map((d, i) => ({ date: d, value: (v *= 1 + f(i)) })).reverse(); };
  const ds = days(200); const mkt = (i: number) => (i % 7 === 0 ? 0.01 : -0.004) + (i % 3) * 0.001;
  it('is about 2 for a stock that moves twice as much as the market', () => {
    expect(betaVs(mk(ds, (i) => 2 * mkt(i)), mk(ds, mkt))!).toBeCloseTo(2, 1);
  });
  it('is null with too few matching days or no market data', () => {
    expect(betaVs(mk(days(30), mkt), mk(days(30), mkt))).toBeNull();
    expect(betaVs(mk(ds, mkt), null)).toBeNull();
  });
});

describe('release integrity', () => {
  it('rejects stale, future, empty and invalid responses and isolates network errors', async () => {
    const result = await loadFred(deps({
      fetchSeries: async id => {
        if (id === 'VIXCLS') throw Error('timeout');
        if (id === 'DGS10') return pts(2, -1);
        if (id === 'NFCI') return pts(3, 30);
        if (id === 'DGS2') return pts(NaN);
        if (id === 'DFF') return [];
        return pts(4);
      },
      eia: async () => pts(99, 40),
    }));
    expect(result.missing).toEqual(expect.arrayContaining(['VIXCLS','DGS10','NFCI','DGS2','DFF','WCESTUS1']));
    expect(result.series.INDPRO[0].value).toBe(4);
  });

  it('keeps the most recent observation and honors same-date revisions', async () => {
    const write = vi.fn();
    const result = await loadFred(deps({
      fetchSeries: async () => pts(8, 3),
      readCache: () => ({ DGS2: pts(1, 1), DGS10: pts(2, 3) }),
      cached: id => id === 'NFCI' ? pts(5, 1).reverse() : [],
      writeCache: write
    }));
    expect(result.series.DGS2[0].value).toBe(1);
    expect(result.series.DGS10[0].value).toBe(8);
    expect(result.series.NFCI[0].value).toBe(5);
    expect(write.mock.calls[0][0].DGS2[0].value).toBe(1);
  });
});
