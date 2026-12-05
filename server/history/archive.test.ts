import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { archiveBefore, clearArchiveCache } from './archive.js';

describe('minute archive downloads', () => {
  afterEach(() => {
    clearArchiveCache();
    vi.unstubAllGlobals();
  });

  it('shares concurrent downloads and returns the right month across gzip chunks', async () => {
    const june = Date.UTC(2024, 5, 1);
    const july = Date.UTC(2024, 6, 1);
    const minute = 60_000;
    const row = (time: number) => `${time / 1000},10,14,9,12,8`;
    const dates = Array.from({ length: 1000 }, (_, i) => june + i * minute);
    const invalid = `${(june + 1000 * minute) / 1000},12,12,12,12,0`;
    const file = Uint8Array.from(gzipSync([row(june - minute), ...dates.map(row), invalid, row(july)].join('\n')));
    const fetchAsset = vi.fn(async (url: string) => {
      if (url.endsWith('/manifest.json')) return Response.json({ m1Months: [], h1Years: [], m1Complete: true });
      if (url.endsWith('/hist_m1.json')) return Response.json({ months: ['2024-06'], years: { 2024: ['2024-06'] } });
      if (url.endsWith('/m1y_2024.csv.gz')) return new Response(file);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchAsset);

    const results = await Promise.all([
      archiveBefore('EURUSD', 'm1', july, 2),
      archiveBefore('EURUSD', 'm1', july, 3),
    ]);
    expect(results[0]?.candles.map(c => c.timestamp)).toEqual(dates.slice(-2));
    expect(results[1]?.candles.map(c => c.timestamp)).toEqual(dates.slice(-3));
    expect(fetchAsset.mock.calls.filter(([url]) => url.endsWith('/m1y_2024.csv.gz'))).toHaveLength(1);
  });
});
