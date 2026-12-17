import { afterEach, describe, expect, it, vi } from 'vitest';
import { chooseChartSurface } from './chartSurface';
import { chartCatalogFor, makeTvProvider } from './pineData';

afterEach(() => vi.unstubAllGlobals());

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
      return Response.json({ ok: true, bars: count === 800 ? [candle] : [{ ...candle, time: 500 }, candle] });
    }));
    const forex = makeTvProvider(ticker => `FOREXCOM:${ticker}`, onHistory, onLoad);
    const oanda = makeTvProvider(ticker => `OANDA:${ticker}`);
    const progress = forex as typeof forex & { getBarsProgressive: (...args: any[]) => Promise<unknown> };
    await progress.getBarsProgressive('TRADINGVIEW:GBPNZD', '4h', { limit: 5000 }, onBatch);
    await oanda.getBars('TRADINGVIEW:GBPNZD', '4h', { limit: 800 });
    expect(requests).toEqual(['FOREXCOM:GBPNZD|240|800', 'FOREXCOM:GBPNZD|240|5000', 'OANDA:GBPNZD|240|800']);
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
