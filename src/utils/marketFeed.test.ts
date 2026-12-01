import { describe, expect, it } from 'vitest';
import { candlesUrl, normSymbol, normTf, parseDate, tvChartUrl } from './marketFeed';

describe('market feed helpers', () => {
  it('normalises symbols students say', () => {
    expect(normSymbol('gold')).toBe('XAUUSD'); expect(normSymbol('XAU/USD')).toBe('XAUUSD'); expect(normSymbol('eur usd')).toBe('EURUSD');
    expect(normSymbol('btcusdt')).toBe('BTCUSD'); expect(normSymbol('nasdaq')).toBe('US100'); expect(normSymbol('banana')).toBeNull();
  });
  it('normalises timeframes', () => { expect(normTf('4H')).toBe('h4'); expect(normTf('daily')).toBe('d1'); expect(normTf('m15')).toBe('m15'); expect(normTf('weird')).toBe('h1'); });
  it('parses dates as end of that UTC day', () => {
    const now = Date.UTC(2026, 11, 1, 12);
    expect(parseDate('2025-03-14', now)).toBe(Date.UTC(2025, 2, 15));
    expect(parseDate('14/03/2025', now)).toBe(Date.UTC(2025, 2, 15));
    expect(parseDate('today', now)).toBeNull(); expect(parseDate('nonsense', now)).toBeNull();
  });
  it('builds feed and TradingView urls', () => {
    expect(candlesUrl('XAUUSD', 'h1', 100)).toContain('id=xauusd');
    expect(candlesUrl('EURUSD', 'h4', 100, 5)).toContain('alt=EURUSD%3DX');
    expect(tvChartUrl('XAUUSD', 'h4')).toBe('https://www.tradingview.com/chart/?symbol=FOREXCOM%3AXAUUSD&interval=240');
  });
});
