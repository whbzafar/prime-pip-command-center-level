import { it, expect, vi } from 'vitest';
import { fundamentalSymbol } from '../../src/utils/fundamentalSymbol';
import { fetchCotMarketSummaries, fetchCotMarketHistory } from '../../src/services/cotService';
import { __setSnapshotForTest } from './sources/snapshot';
import { GLOBAL_STOCK_SPECS } from './globalStocks';
import { scoreAsset } from './scoring';

it('resolves index aliases without changing stock listings or basket keys', () => {
  expect(['Nas100','SP500','PPL','ROG.SW','PK-TECH','EUR/USD'].map(fundamentalSymbol))
    .toEqual(['US100','US500','PPL','ROG.SW','PK-TECH','EURUSD']);
});

it('keeps the server stale flag and original timestamp for COT summaries and histories', async () => {
  const fetchedAt = '2026-01-10T08:00:00Z';
  vi.stubGlobal('fetch', async () => Response.json({ ok: true, data: [{}], stale: true, fetchedAt }));
  try {
    for (const result of [await fetchCotMarketSummaries(), await fetchCotMarketHistory('123')]) {
      expect(result.isStale).toBe(true);
      expect(result.cachedAt).toBe(fetchedAt);
    }
  } finally { vi.unstubAllGlobals(); }
});

it('never invents capex or combines debt and equity across fiscal periods', () => {
  const now = Date.now(), end = new Date(now - 86400000).toISOString().slice(0,10);
  const prior = new Date(now - 366*86400000).toISOString().slice(0,10);
  const stock = { y:'PPL.KA', price:null, currency:'PKR', change1y:null, mcap:null, fd:{}, sd:{}, ks:{},
    revenueBases:{annual:'operating revenue (reported)'}, ts:{
      annualTotalRevenue:[[prior,80],[end,100]], annualOperatingCashFlow:[[end,60]],
      annualTotalDebt:[[prior,20]], annualStockholdersEquity:[[end,50]]
    } };
  __setSnapshotForTest({generatedAt:new Date(now).toISOString(),version:1,count:1,stocks:{PPL:stock as any},edgar:{},unavailable:[]});
  try {
    const a=scoreAsset(GLOBAL_STOCK_SPECS.find(s=>s.symbol==='PPL')!,{now,events:[],results:new Map(),policy:new Map()});
    const find=(key:string)=>a.pillars.flatMap(p=>p.indicators).find(i=>i.id==='PPL_'+key)!;
    expect(find('de').score).toBeNull();
    expect(find('fcf').score).toBeNull();
    expect(find('rev').reasoning).toContain('operating revenue (reported)');
  } finally { __setSnapshotForTest(null); }
});
