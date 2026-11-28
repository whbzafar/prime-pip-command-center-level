import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillGoldGaps } from '../../server/history/historyService';

const bar = (t: number, c: number) => ({ timestamp: t, open: c, high: c + 1, low: c - 1, close: c, volume: 0 });
describe('fillGoldGaps', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('fills a closed-market hole with shifted PAXG bars, no jump at either edge', async () => {
    const M = 300_000, t0 = 1_800_000_000_000;
    const real = [bar(t0, 3000), bar(t0 + M, 3001), bar(t0 + 8 * M, 3010), bar(t0 + 9 * M, 3011)];
    const rows = Array.from({ length: 10 }, (_, i) => [t0 + i * M, String(3100 + i), String(3101 + i), String(3099 + i), String(3100 + i)]);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => rows })));
    const out = await fillGoldGaps(real, 'm5');
    expect(out.length).toBe(10); const mid = out.filter((c) => c.timestamp > t0 + M && c.timestamp < t0 + 8 * M);
    expect(mid.length).toBe(6); expect(mid[0].close).toBeGreaterThan(3000); expect(mid[0].close).toBeLessThan(3011);
    expect(out.map((c) => c.timestamp)).toEqual([...out.map((c) => c.timestamp)].sort((a, b) => a - b));
  });
  it('never fills the weekend close', async () => {
    const fri = Date.UTC(2026, 10, 27, 21, 55), mon = Date.UTC(2026, 10, 29, 22, 0); const f = vi.fn(async () => ({ ok: true, json: async () => [] })); vi.stubGlobal('fetch', f);
    const out = await fillGoldGaps([bar(fri - 300_000, 1), bar(fri, 1), bar(mon, 1)], 'm5'); expect(out.length).toBe(3); expect(f).not.toHaveBeenCalled();
  });
  it('leaves the series alone when PAXG is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    const real = [bar(0, 1), bar(300_000, 1), bar(3_000_000, 1)]; expect((await fillGoldGaps(real, 'm5')).length).toBe(3);
  });
});
