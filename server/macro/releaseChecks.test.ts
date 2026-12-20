import { it, expect, vi } from 'vitest';
import { fundamentalSymbol } from '../../src/utils/fundamentalSymbol';
import { fetchCotMarketSummaries, fetchCotMarketHistory } from '../../src/services/cotService';
import { __setSnapshotForTest } from './sources/snapshot';
import { GLOBAL_STOCK_SPECS } from './globalStocks';
import { scoreAsset } from './scoring';

it('resolves index aliases without changing stock listings or basket keys', () => {
  expect(['Nas100','SP500','PPL','NESN.SW','PK-TECH','EUR/USD'].map(fundamentalSymbol))
    .toEqual(['US100','US500','PPL','NESN.SW','PK-TECH','EURUSD']);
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

it('resolves changed tickers and excludes delisted shares from active baskets', async () => {
  const { basketMembers } = await import('./globalStocks');
  expect(fundamentalSymbol('ICI')).toBe('LCI');
  expect(fundamentalSymbol('ROG.SW')).toBe('ROP.SW');
  expect(basketMembers('PK-AUTO')).not.toContain('PSMC');
  expect(GLOBAL_STOCK_SPECS.map(x=>x.symbol)).toEqual(expect.arrayContaining(['LCI','ROP.SW']));
});

it('expires cached daily and weekly data on their own publication schedules', async () => {
  const { currentFred } = await import('./sources/fred');
  const now = Date.UTC(2026,11,20);
  const rows = [{ date:'2026-12-09',value:1 }];
  expect(currentFred('DGS2',rows,now)).toBe(false);
  expect(currentFred('NFCI',rows,now)).toBe(true);
  expect(currentFred('NFCI',rows,now + 7*86400000)).toBe(false);
  expect(currentFred('DGS2',[{ date:'2026-12-21', value:3 }],now)).toBe(false);
});

it('keeps the latest H.10 through the weekend, rolls at 16:15 Eastern and respects DST', async () => {
  const { currentFred } = await import('./sources/fred');
  const rows = [{date:'2026-12-11',value:1.079}];
  expect(currentFred('DEXUSEU',rows,Date.parse('2026-12-20T16:00Z'))).toBe(true);
  expect(currentFred('DEXUSEU',rows,Date.parse('2026-12-21T21:14Z'))).toBe(true);
  expect(currentFred('DEXUSEU',rows,Date.parse('2026-12-21T21:15Z'))).toBe(false);
  expect(currentFred('DEXUSEU',[{date:'2026-06-05',value:1}],Date.parse('2026-06-15T20:15Z'))).toBe(false);
  expect(currentFred('DEXUSEU',[{date:'2026-12-04',value:1}],Date.parse('2026-12-20T10:00Z'))).toBe(false);
});
