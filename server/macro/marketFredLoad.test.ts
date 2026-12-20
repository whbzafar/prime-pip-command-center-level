import { describe, it, expect, vi } from 'vitest';
import { loadFred, fredStatusText, type FredLoadDeps } from '../marketFundamentalsFeed';

vi.mock('../util/calm.js', () => ({ calm: async () => {} }));

const day = (n: number) => new Date(Date.UTC(2026, 11, 20) - n * 86_400_000).toISOString().slice(0, 10);
const NOW = Date.UTC(2026, 11, 20);
const pts = (v: number, ageDays = 1) => [{ date: day(ageDays), value: v }, { date: day(ageDays + 1), value: v - 1 }];

function deps(over: Partial<FredLoadDeps> = {}): FredLoadDeps {
  return { fetchSeries: async () => pts(1), eia: async () => pts(2), cached: () => [], pause: async () => {}, now: () => NOW, ...over };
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
});
