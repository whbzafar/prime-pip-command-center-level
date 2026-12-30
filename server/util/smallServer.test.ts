import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('../dataPath.js', async (real) => ({ ...(await real<any>()), safeReadJsonFile: (_f: string, d: unknown) => d, safeWriteJsonFile: () => undefined }));
import { dailyNext, warmList } from '../gexService';
import { SentimentStorage } from '../sentiment/storage';
import { __mergeForTest, __setEventsForTest, getAllEvents } from '../macro/sources/tvCalendar';
import { findLatest, findNext } from '../macro/scoring';

afterEach(() => vi.useRealTimers());
describe('a small server does only what somebody needs', () => {
  const all = ['GOLD', 'SPX', 'NDX'], min = 60_000, now = Date.parse('2026-12-30T18:00:00Z');
  it('refreshes the options of markets that are being watched, and gold now and then', () => {
    expect(warmList(all, new Map([['SPX', now - 3 * min], ['NDX', now - 40 * min]]), true, now, () => now - 5 * min)).toEqual(['SPX']); expect(warmList(all, new Map(), true, now, () => now - 21 * min)).toEqual(['GOLD']); expect(warmList(all, new Map([['TSLA', now]]), false, now, () => now)).toEqual(['TSLA', ...all]);
  });
  it('still takes one reading of every market per trading day', () => {
    const at = (t: string) => Date.parse(`2026-12-30T${t}:00Z`); const last: Record<string, string> = { GOLD: '2026-12-30', SPX: '2026-12-29' }; expect(dailyNext(all, (s) => last[s], at('19:00'))).toBeNull(); expect(dailyNext(all, (s) => last[s], at('20:10'))).toBe('SPX'); last.SPX = last.NDX = '2026-12-30'; expect(dailyNext(all, (s) => last[s], at('20:10'))).toBeNull(); expect(dailyNext(all, () => undefined, Date.parse('2026-12-27T21:00:00Z'))).toBeNull();
  });
});
describe('the calendar keeps what it has found', () => {
  const e = (id: string, day: number, x: object = {}) => ({ id, country: 'US', key: 'inflation rate yoy', title: 'Inflation Rate YoY', indicatorKey: '', timestamp: Date.parse('2026-12-01T13:30:00Z') + day * 864e5, iso: '', actual: 3, forecast: 3, previous: 3, importance: 1, ...x }) as any;
  it('a refresh with the same numbers changes nothing, a new number is seen at once', () => {
    __setEventsForTest([e('a', 0), e('b', 30, { actual: null })]); const now = Date.parse('2026-12-20T00:00:00Z'); const first = getAllEvents(); const concept = 'cpi_yoy'; const before = findLatest(first, concept, 'US', now); expect(before?.event.id).toBe('a');
    __mergeForTest([e('a', 0), e('b', 30, { actual: null })]); expect(getAllEvents()).toBe(first); expect(findNext(first, concept, 'US', now)?.id).toBe('b');
    __mergeForTest([e('a', 0, { actual: 4.2 })]); const next = getAllEvents(); expect(next).not.toBe(first); expect(next.find((x) => x.id === 'a')!.actual).toBe(4.2); expect(findLatest(next, concept, 'US', now)!.event.actual).toBe(4.2);
    __mergeForTest([e('b', 30, { actual: 2.9 })]); expect(findNext(getAllEvents(), concept, 'US', now)).toBeNull(); __setEventsForTest([]);
  });
});
describe('the sentiment store', () => {
  const item = (symbol: string, longPct: number, t: number) => ({ symbol, longPct, shortPct: 100 - longPct, assetClass: 'CRYPTO', source: 'Test', traderGroup: 'x', timestamp: t, fetchedAt: t }) as any;
  it('gives the change over one hour of the right market, also with a month of entries', () => {
    vi.useFakeTimers(); let t = Date.parse('2026-12-01T00:00:00Z'); vi.setSystemTime(t); const s = new SentimentStorage(); for (let i = 0; i < 600; i++) { t += 5 * MIN; vi.setSystemTime(t); s.saveBatch([item('BTCUSDT', 50 + (i % 2), t), item('ETHUSDT', 40, t)]); }
    t += 5 * MIN; vi.setSystemTime(t); s.saveBatch([item('BTCUSDT', 60, t), item('ETHUSDT', 45, t)]); const one = s.getItem('ETHUSDT')!; expect(one.change1hPct).toBe(5); expect(one).toEqual(s.getAllItems().items.find((i) => i.symbol === 'ETHUSDT')); expect(s.getItem('GBPUSD')).toBeNull(); expect(s.getSymbolHistory('btcusdt', '24h').history).toHaveLength(289);
  });
  const MIN = 60_000;
});
