import { expect, it, vi } from 'vitest';
let wait = 0, markets: Record<string, boolean> | undefined = {};
vi.mock('../sbt/liveLevels.js', () => ({ matchesStrategy: () => true, getLiveLevels: () => null, onLiveLevels: () => () => {} })); vi.mock('../sbt/sbtScanner.js', () => ({})); vi.mock('../durableStore.js', () => ({})); vi.mock('../sbt/githubOidc.js', () => ({}));
vi.mock('../whatsappPreferences.js', () => ({ readBoardMarkets: async () => { await new Promise((r) => setTimeout(r, wait)); return { markets }; }, marketEnabled: (p: any, s: string) => p.markets?.[s] !== false }));
it('shows the last view of the same scan while the filters are slow, and the new filters as soon as they are read', async () => {
  vi.useFakeTimers(); const { sharedView } = await import('./levelPushRoutes'); const scan = { pairs: [{ symbol: 'XAUUSD' }, { symbol: 'EURUSD' }], events: [] }; const get = async (value: object, ms: number) => { let v: any; void sharedView(value).then((x) => (v = x)); await vi.advanceTimersByTimeAsync(ms); return v?.pairs?.length; };
  expect(await get(scan, 1)).toBe(2); await vi.advanceTimersByTimeAsync(6000); wait = 9000; markets = { EURUSD: false }; expect(await get(scan, 350)).toBeUndefined(); expect(await get(scan, 450)).toBe(2); await vi.advanceTimersByTimeAsync(9000); wait = 0; expect(await get(scan, 1)).toBe(1);
  wait = 3000; expect(await get({ ...scan }, 1000)).toBeUndefined(); // a new scan has no earlier view, so it waits for its filters
  vi.useRealTimers();
});
