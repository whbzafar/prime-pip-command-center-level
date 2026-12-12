import { describe, expect, it, vi } from 'vitest';
import type { TvBar } from '../tvFeed.js';
import { acceptPublishedLevels, BROKER_H1_SOURCE, currentH1Notices, getLiveLevels, startLiveLevels } from './liveLevels.js';
import { toState } from './levelEvents.js';

const feeds = vi.hoisted(() => ({
  subscribe: vi.fn<(symbols: string[], onBars: (symbol: string, bars: TvBar[]) => void) => () => void>(() => () => undefined),
}));
vi.mock('../tvFeed.js', () => ({ followTvH1: feeds.subscribe }));
vi.mock('../dataPath.js', () => ({ safeReadJsonFile: () => null, safeWriteJsonFile: vi.fn() }));

describe('live H1 updates without a strategy evaluation on the web server', () => {
  it('follows a confirmed broker level and publishes a deduplicated touch', async () => {
    vi.useFakeTimers();
    try {
      const h = 3_600_000, bar = Date.UTC(2026, 11, 11, 14);
      vi.setSystemTime(bar + 5 * 60_000);
      const pair = toState({ symbol: 'EURUSD', display: 'EUR/USD', market: 'forex', side: 1, score: 12 }, {
        ok: true, lastCandle: bar - h, lastClose: 1.064, pip: 0.0001, dir: 1, stale: false, inTrade: false,
        level1: { top: 1.062, bottom: 1.06, modelReady: false }, level2: null, signals: [],
      } as Parameters<typeof toState>[1]);
      const send = vi.fn();
      startLiveLevels(send, async () => null);
      const batch = { generatedAt: new Date().toISOString(), bar, pairs: [pair], fresh: [], events: [] };
      expect(acceptPublishedLevels(batch)).toBe(false);
      expect(feeds.subscribe).not.toHaveBeenCalled();
      expect(acceptPublishedLevels({ ...batch, brokerInputs: BROKER_H1_SOURCE })).toBe(true);
      expect(feeds.subscribe.mock.calls[0][0]).toEqual(['FOREXCOM:EURUSD']);
      const onPrice = feeds.subscribe.mock.calls[0][1];
      const touch = { time: bar, open: 1.064, high: 1.065, low: 1.061, close: 1.0615, volume: 23 };
      onPrice('FOREXCOM:EURUSD', [touch, { ...touch, time: bar - h }]);
      onPrice('FOREXCOM:EURUSD', [touch]);
      await vi.advanceTimersByTimeAsync(400);
      expect(getLiveLevels()?.events).toHaveLength(1);
      expect(send).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ kind: 'TOUCHED', feed: 'FOREXCOM:EURUSD' })]);
      expect(currentH1Notices()).toEqual([]);

      vi.setSystemTime(bar + 56 * 60_000 + 50_000);
      onPrice('FOREXCOM:EURUSD', [{ ...touch, close: 1.063 }]);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(currentH1Notices()).toEqual([]);
      onPrice('FOREXCOM:EURUSD', [touch]);
      onPrice('FOREXCOM:EURUSD', [touch]);
      expect(currentH1Notices()).toEqual([expect.objectContaining({ kind: 'TOUCHED', level: 1, liveBar: touch, feed: 'FOREXCOM:EURUSD' })]);
      expect(currentH1Notices(bar + h)).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
