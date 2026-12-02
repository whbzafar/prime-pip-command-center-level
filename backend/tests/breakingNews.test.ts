import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBreakingNews } from '../../server/routes/breakingNewsRoutes.js';

describe('breaking news first-load behavior', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns a warming response instead of waiting for every feed on a cold cache', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      setTimeout(() => resolve(new Response('<rss><channel></channel></rss>')), 1700);
    })));

    const first = await getBreakingNews();
    expect(first.warming).toBe(true);
    expect(first.items).toEqual([]);

    await new Promise((resolve) => setTimeout(resolve, 300));
    const refreshed = await getBreakingNews();
    expect(refreshed.warming).toBeUndefined();
    expect(refreshed.sources).toEqual(expect.objectContaining({ 'Investing.com · Forex': 0 }));
  });
});
