import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseChartSurface } from './chartSurface';
import { FullHistoryDatafeed } from '../chartAnalysis/fullHistoryDatafeed';
import { joinBrokerTail, chartCatalogFor, makeProvider, makeTvProvider, normTf, primeMarket } from './pineData';

afterEach(() => {vi.restoreAllMocks();vi.unstubAllGlobals()});

describe('TradingView indicator chart', () => {
  const tradingView = { selection: 'tv' as const, supported: true, selected: 0, restoring: false, originalWidget: false };

  it('lets a FOREX.com chart open additional currency pairs by exact symbol', () => {
    expect(chartCatalogFor('FOREXCOM:SGD/JPY', 'FOREXCOM')).toMatchObject({ ticker: 'SGDJPY', market: 'forex', pricePrecision: 3 });
    expect(chartCatalogFor('EURPLN', 'FOREXCOM')).toMatchObject({ ticker: 'EURPLN', market: 'forex' });
    expect(chartCatalogFor('EURPLN')).toBeUndefined();
    expect(chartCatalogFor('FOOBAR', 'FOREXCOM')).toBeUndefined();
  });

  it('waits for the private grant, then keeps the selected indicator in TradingView mode', () => {
    expect(chooseChartSurface({ ...tradingView, restoring: true })).toBe('loading');
    expect(chooseChartSurface({ ...tradingView, selected: 1 })).toBe('broker');
    expect(chooseChartSurface(tradingView)).toBe('broker');
    expect(chooseChartSurface({...tradingView,originalWidget:true})).toBe('widget');
    expect(chooseChartSurface({...tradingView,supported:false})).toBe('widget');
    expect(chooseChartSurface({ ...tradingView, selected: 1, originalWidget: true })).toBe('widget');
    expect(chooseChartSurface({ ...tradingView, selection: 'pro', selected: 1 })).toBe('pro');
  });

  it('loads the exact broker and timeframe, then extends the history behind the first batch', async () => {
    const requests: string[] = [];
    const onHistory = vi.fn();
    const onBatch = vi.fn();
    const onLoad = vi.fn();
    const candle = { time: 1000, open: 1, high: 2, low: 0, close: 1.5, volume: 0 };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const q = new URL(url, 'https://example.test').searchParams;
      const count = Number(q.get('count'));
      requests.push(`${q.get('symbol')}|${q.get('tf')}|${count}`);
      return Response.json({ ok: true, bars: count === 1200 ? [candle] : [{ ...candle, time: 500 }, candle] });
    }));
    const forex = makeTvProvider(ticker => `FOREXCOM:${ticker}`, onHistory, onLoad);
    const oanda = makeTvProvider(ticker => `OANDA:${ticker}`);
    const progress = forex as typeof forex & { getBarsProgressive: (...args: any[]) => Promise<unknown> };
    await progress.getBarsProgressive('TRADINGVIEW:GBPNZD', '4h', { limit: 5000 }, onBatch);
    await oanda.getBars('TRADINGVIEW:GBPNZD', '4h', { limit: 800 });
    expect(requests).toEqual(['FOREXCOM:GBPNZD|240|1200', 'FOREXCOM:GBPNZD|240|5000', 'OANDA:GBPNZD|240|800']);
    expect(onBatch.mock.calls.map(([bars]) => bars.length)).toEqual([1, 2]);
    expect(onHistory).toHaveBeenCalledWith('FOREXCOM:GBPNZD', '240', null);
    expect(onLoad).toHaveBeenCalledExactlyOnceWith('FOREXCOM:GBPNZD', '240');
    expect(await forex.getSymbolInfo?.('TRADINGVIEW:GBPNZD')).toMatchObject({ exchange: 'FOREXCOM' });
  });

  it('reuses recent full history for a smaller request on the same broker and timeframe', async () => {
    const candles = Array.from({ length: 1500 }, (_, i) => ({ time: 1000 + i, open: 1, high: 2, low: 0, close: 1.5, volume: 0 }));
    const fetchBars = vi.fn(async () => Response.json({ ok: true, bars: candles }));
    vi.stubGlobal('fetch', fetchBars);
    const provider = makeTvProvider(ticker => `FOREXCOM:${ticker}`);
    await provider.getBars('TRADINGVIEW:EURCAD', 'D', { limit: 1500 });
    expect(await provider.getBars('TRADINGVIEW:EURCAD', '1D', { limit: 800 })).toEqual(candles.slice(-800));
    expect(fetchBars).toHaveBeenCalledTimes(1);
  });

  it('recovers a transient gateway error without changing broker or timeframe', async()=>{
    const fetchBars = vi.fn().mockResolvedValueOnce(new Response('',{status:503})).mockResolvedValueOnce(Response.json({ok:true,bars:[{time:10,close:9}]}));
    vi.stubGlobal('fetch',fetchBars);
    const provider=makeTvProvider(()=> 'FOREXCOM:USDJPY');
    expect(normTf('4H')).toBe('240');
    expect(await provider.getBars('USDJPY','4H',{limit:1200})).toHaveLength(1);
    expect(fetchBars).toHaveBeenCalledTimes(2);
    expect(fetchBars.mock.calls[1][0]).toBe(fetchBars.mock.calls[0][0]);
  });
  it.each(['{"ok":true,"bars":[]}', '{"ok":true,"bars":['])('recovers an empty or interrupted 200 on the same broker (%s)',async body=>{
    const fetchBars=vi.fn().mockResolvedValueOnce(new Response(body))
      .mockResolvedValueOnce(Response.json({ok:true,bars:[[1000,1,3,1,2,0]]}));
    vi.stubGlobal('fetch',fetchBars);
    const pair=body.endsWith('}')?'GBPUSD':'GBPAUD';
    const provider=makeTvProvider(()=> 'FOREXCOM:'+pair);
    expect(await provider.getBars(pair,'4H',{limit:1200})).toMatchObject([{time:1000,close:2}]);
    expect(fetchBars).toHaveBeenCalledTimes(2);
    expect(fetchBars.mock.calls[1][0]).toEqual(fetchBars.mock.calls[0][0]);
  });
  it('shares the Pro download while a cancelled chart cannot paint over the next chart', async()=>{
    const api = vi.spyOn(FullHistoryDatafeed.prototype,'getHistoryKLineData').mockResolvedValue([{timestamp:1234,open:1,high:3,low:1,close:2,volume:0}] as any);
    const p = makeProvider() as any;
    const a=new AbortController(), b=new AbortController();
    const left=vi.fn(),right=vi.fn();
    const first=p.getBarsProgressive('EURUSD','1H',{limit:1},left,{signal:a.signal});
    const second=p.getBarsProgressive('EURUSD','60',{limit:1},right,{signal:b.signal});
    a.abort();
    expect(await first).toEqual([]);
    expect(await second).toHaveLength(1);
    expect(api).toHaveBeenCalledTimes(1);
    expect(left).not.toHaveBeenCalled();
    expect(right).toHaveBeenCalledTimes(1);
  });
  it('reports an unavailable broker without silently using another feed', async () => {
    const fetchBars = vi.fn(async () => Response.json({ ok: false, error: 'Symbol unavailable' }, { status: 502 }));
    vi.stubGlobal('fetch', fetchBars);
    const onHistory = vi.fn();
    const provider = makeTvProvider(ticker => `FX_IDC:${ticker}`, onHistory);
    const progress = provider as typeof provider & { getBarsProgressive: (...args: any[]) => Promise<unknown> };
    const onBatch = vi.fn();
    expect(await progress.getBarsProgressive('TRADINGVIEW:GBPNZD', '15', { limit: 5000 }, onBatch)).toEqual([]);
    expect(fetchBars).toHaveBeenCalledTimes(1);
    expect(onBatch).not.toHaveBeenCalled();
    expect(onHistory).toHaveBeenCalledWith('FX_IDC:GBPNZD', '15', 'Symbol unavailable');
  });
});

it('restores compact broker candles without rounding OHLC or volume',async()=>{
  const fetchBars=vi.fn(async (_url:string)=>Response.json({ok:true,bars:[[1000,1.12345,2,0,1.23456,123]]}));
  vi.stubGlobal('fetch',fetchBars);
  const provider=makeTvProvider(()=> 'FOREXCOM:EURCHF',undefined,undefined,()=>true);
  expect(await provider.getBars('EURCHF','60',{limit:1200})).toEqual([{time:1000,open:1.12345,high:2,low:0,close:1.23456,volume:123}]);
  expect(fetchBars.mock.calls[0][0]).toContain('context=sbt');
});

it('paints the first broker window before backfill and skips abandoned deep requests',async()=>{
  const ctrl=new AbortController();
  const fetchBars=vi.fn(async()=>Response.json({ok:true,bars:[[1,1,1,1,1,1]]}));
  vi.stubGlobal('fetch',fetchBars);
  const provider=makeTvProvider(()=> 'FOREXCOM:GBPCAD') as any;
  const paint=vi.fn(()=>ctrl.abort());
  await provider.getBarsProgressive('GBPCAD','15',{limit:5000},paint,{signal:ctrl.signal});
  expect(paint).toHaveBeenCalledTimes(1);
  expect(fetchBars).toHaveBeenCalledTimes(1);
});

it('joins early selection and foreground reads with SBT context on the requested broker', async () => {
  const send = vi.fn(async (_url:string)=>Response.json({ok:true,bars:[[15,2,3,1,2,1]]}));
  vi.stubGlobal('fetch',send);
  primeMarket('FOREXCOM:NZDJPY','240',true);
  const p = makeTvProvider(()=> 'FOREXCOM:NZDJPY');
  expect(await p.getBars('NZDJPY','4H',{limit:1200})).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toContain('context=sbt');
});

it('does not restore an older large snapshot after a fresh small window',async()=>{
  let time = 5;
  const send = vi.fn(async ()=>Response.json({ok:true,bars:[[time++,2,3,1,2,1]]}));
  vi.stubGlobal('fetch',send);
  const p = makeTvProvider(()=> 'FOREXCOM:AUDCHF') as any;
  await p.getBars('AUDCHF','60',{limit:5000});
  await p.getBars('AUDCHF','60',{limit:1200});
  const paint = vi.fn();
  await p.getBarsProgressive('AUDCHF','60',{limit:5000},paint);
  expect(paint.mock.calls[0][0][0].time).toBe(6);
  expect(paint.mock.calls[1][0][0].time).toBe(7);
});

it('updates matching live candle history without bridging gaps or altering prior snapshots',()=>{
  const bar=(time:number, close=1)=>({time,open:1,high:4,low:1,close,volume:2});
  const old=[bar(1),bar(2),bar(3),bar(4)];
  expect(joinBrokerTail(old,[bar(3),bar(4,3),bar(5)])).toEqual([bar(2),bar(3),bar(4,3),bar(5)]);
  expect(old.at(-1)?.close).toBe(1);
  expect(joinBrokerTail(old,[bar(5),bar(6)])).toBeUndefined();
  expect(joinBrokerTail(old,[bar(1),bar(4)])).toBeUndefined();
  expect(joinBrokerTail(old,[bar(3),{...bar(4),open:3}])).toBeUndefined();
});
