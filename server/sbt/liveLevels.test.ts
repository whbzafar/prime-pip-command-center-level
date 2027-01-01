import { describe, expect, it, vi } from 'vitest';
import type { TvBar } from '../tvFeed.js';
import { selectStrategy, acceptPublishedLevels, BROKER_H1_SOURCE, currentH1Notices, getLiveLevels, startLiveLevels } from './liveLevels.js';
import { toState } from './levelEvents.js';

const feeds = vi.hoisted(() => ({
  subscribe: vi.fn<(symbols: string[], onBars: (symbol: string, bars: TvBar[]) => void) => () => void>(() => () => undefined),
  scan: vi.fn((): unknown => 'disabled'),
}));
vi.mock('../tvFeed.js', () => ({ followTvH1: feeds.subscribe }));
vi.mock('./oracleHourly.js', () => ({ scanOnOracle: feeds.scan }));
vi.mock('../dataPath.js', () => ({ safeReadJsonFile: () => null, safeWriteJsonFile: vi.fn() }));

describe('live H1 updates', () => {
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
      selectStrategy('fixture');
      startLiveLevels(send, async () => null);
      const batch = { strategyVersion:'fixture', generatedAt: new Date().toISOString(), bar, pairs: [pair], fresh: [], events: [] };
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

  it('uses a fresh Oracle result when the scheduled data is stale and keeps it through a delayed release', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    try {
      const live = await import('./liveLevels.js');
      const h = 3_600_000, bar = Date.UTC(2026, 11, 12, 8);
      vi.setSystemTime(bar + 4 * 60_000);
      const zone = { top: 2000, bottom: 1950, modelReady: true };
      const pair = toState({ symbol: 'ETHUSDT', display: 'ETH/USDT', market: 'crypto', side: 1, score: 9 }, {
        ok: true, lastCandle: bar - 2 * h, dir: 1, stale: true, level1: zone, inTrade: false, signals: [],
      });
      feeds.scan.mockReturnValueOnce('waiting-for-memory');
      feeds.scan.mockResolvedValueOnce({ result: { ok: true, lastCandle: bar - h, dir: 1, stale: false, level1: zone, inTrade: false, signals: [] } });
      live.selectStrategy('fixture');
      live.startLiveLevels(vi.fn(), async () => null);
      const batch = { strategyVersion:'fixture', generatedAt: new Date().toISOString(), bar, brokerInputs: live.BROKER_H1_SOURCE, pairs: [pair], fresh: [], events: [] };
      live.acceptPublishedLevels(batch);
      await vi.advanceTimersByTimeAsync(43_000);
      expect(feeds.scan).toHaveBeenLastCalledWith('ETHUSDT', bar, 'fixture');
      expect(live.getLiveLevels()).toMatchObject({ oracleScanStatus: 'waiting-for-memory', oracleFreshMarkets: 0 });
      await vi.advanceTimersByTimeAsync(42_000);
      expect(live.getLiveLevels()).toMatchObject({ oracleScanStatus: 'refreshed', oracleFreshMarkets: 1, pairs: [{ stale: false, lastCandle: bar - h }] });
      live.acceptPublishedLevels({ ...batch, generatedAt: new Date().toISOString() });
      await vi.advanceTimersByTimeAsync(400);
      expect(live.getLiveLevels()?.pairs[0]).toMatchObject({ stale: false, lastCandle: bar - h });
      vi.setSystemTime(bar + 57 * 60_000);
      const quote = { time: bar, open: 2015, high: 2020, low: 1970, close: 1990, volume: 10 };
      const track = feeds.subscribe.mock.calls.at(-1);
      expect(track?.[0]).toEqual(['BINANCE:ETHUSDT']);
      track?.[1]('BINANCE:ETHUSDT', [quote]);
      track?.[1]('BINANCE:ETHUSDT', [quote]);
      expect(live.currentH1Notices()).toEqual([expect.objectContaining({ kind: 'TOUCHED', feed: 'BINANCE:ETHUSDT', level: 1 })]);
    } finally {
      feeds.scan.mockReset();
      vi.useRealTimers();
    }
  });
});

it('moves to a different stale market after a timeout, with one worker at a time', async () => {
  vi.resetModules();
  vi.useFakeTimers();
  try {
    const live = await import('./liveLevels.js');
    const bar = Date.UTC(2026, 11, 12, 8);
    vi.setSystemTime(bar + 60000);
    const pairs = ['ETHUSDT', 'BTCUSDT'].map(symbol => toState({
      symbol, display:symbol, market:'crypto', side:1, score:9
    }, {ok:true, lastCandle:bar-7200000, dir:1, stale:true, inTrade:false, signals:[]} as any));
    feeds.scan.mockReset();
    feeds.scan.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve({stopped:'timed-out'}), 50000)));
    feeds.scan.mockReturnValueOnce('waiting-for-memory');
    live.selectStrategy('fixture');
    live.startLiveLevels(vi.fn(), async () => null);
    live.acceptPublishedLevels({strategyVersion:'fixture', generatedAt:new Date().toISOString(),bar,brokerInputs:live.BROKER_H1_SOURCE,pairs,fresh:[],events:[]});
    await vi.advanceTimersByTimeAsync(90000);
    expect(feeds.scan).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(feeds.scan).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(32000);
    expect(feeds.scan).toHaveBeenNthCalledWith(1, 'ETHUSDT', bar, 'fixture');
    expect(feeds.scan).toHaveBeenNthCalledWith(2, 'BTCUSDT', bar, 'fixture');
  } finally {
    feeds.scan.mockReset();
    vi.useRealTimers();
  }
});

it('reports an early H1 L2 wick once in Announcements without treating it as a confirmed entry',async()=>{
  vi.useFakeTimers();
  try {
    vi.resetModules();
    const live=await import('./liveLevels');
    const h=3600000, bar=Date.UTC(2026,11,11,14);
    vi.setSystemTime(bar+10000);
    const send=vi.fn();
    live.selectStrategy('test-panel');
    live.startLiveLevels(send,async()=>null);
    const frame=(dir:number)=>({dir,time:bar-h,shift:false,level1:null,level2:null});
    const pair={symbol:'EURUSD',display:'EUR/USD',market:'forex',side:-1 as const,score:-1,ok:true,
      lastCandle:bar-h,dir:1 as const,trend:1,digits:5,level2:{top:1.06,bottom:1.05,modelReady:false},
      context:{Weekly:frame(-1),Daily:frame(-1),H4:frame(1)}};
    live.acceptPublishedLevels({strategyVersion:'test-panel',generatedAt:new Date().toISOString(),bar,
      brokerInputs:live.BROKER_H1_SOURCE,pairs:[pair],fresh:[],events:[]});
    const tick=feeds.subscribe.mock.calls.at(-1)![1];
    const wick={time:bar,open:1.07,low:1.06,high:1.08,close:1.07,volume:1};
    tick('FOREXCOM:EURUSD',[{...wick,time:bar-h}]);
    tick('FOREXCOM:EURUSD',[{...wick,low:1.065}]);
    await vi.advanceTimersByTimeAsync(400);
    expect(live.getLiveLevels()?.events).toEqual([]);
    tick('FOREXCOM:EURUSD',[wick]);tick('FOREXCOM:EURUSD',[wick]);
    await vi.advanceTimersByTimeAsync(400);
    expect(live.getLiveLevels()?.events).toEqual([expect.objectContaining({
      kind:'TOUCHED',frame:'H1',level:2,side:0,feed:'FOREXCOM:EURUSD',
      contextLabel:'Weekly Bearish · Daily Bearish · H4 Bullish · H1 Bullish'
    })]);
    expect(send).not.toHaveBeenCalled();
    expect(live.currentH1Notices()).toEqual([]);
  } finally { vi.useRealTimers(); }
});
