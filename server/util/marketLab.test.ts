import { describe, expect, it } from 'vitest';
// @ts-ignore a plain script without types
import { auctionRow, candles, dailyRange, earningsRow, fred, hourProfile, liquidity, ratio } from '../../scripts/collect-market-lab.mjs';
import { companyRow, usable } from '../marketLab.js';

const H = 3_600_000, DAY = 24 * H, START = Date.UTC(2026, 7, 3); // a Monday
const h1 = Array.from({ length: 100 }, (_, d) => Array.from({ length: 23 }, (_, h) => { const wide = h === 13 ? 4 : 1; return { t: START + d * DAY + h * H, o: 100, h: 100 + wide, l: 100 - wide, c: 100 }; })).flat();

describe('market lab collection', () => {
  it('measures the usual move per hour of real trading days and leaves weekends out', () => {
    const p = hourProfile(h1, 60)!; expect(p.days).toBe(60); expect(p.hours[13].pct).toBeCloseTo(8); expect(p.hours[4].pct).toBeCloseTo(2); expect(p.hours[23].pct).toBeNull(); expect(p.hours[13].turn).toBe(100); expect(p.week.map((w: any) => w.d)).toEqual([1, 2, 3, 4, 5]); expect(hourProfile(h1.slice(0, 200), 60)).toBeNull();
  });
  it('averages the daily range of closed days', () => { const d1 = Array.from({ length: 70 }, (_, i) => ({ t: START + i * DAY, o: 100, h: 100 + (i >= 63 ? 20 : 10), l: 100, c: 100 })); const r = dailyRange(d1)!; expect(r.adr5).toBe(20); expect(r.adr60).toBeLessThan(13); expect(dailyRange(d1.slice(0, 20))).toBeNull(); });
  it('reads the files of the sources and drops empty or broken lines', () => {
    expect(fred('observation_date,X\n2026-12-28,2.87\n2026-12-29,\n2026-12-30,.\n')).toEqual([['2026-12-28', 2.87]]); expect(candles('1798650000,1,3,0.5,2,9\nnonsense\n1798653600,1,0.2,0.5,2,9')).toHaveLength(1);
  });
  it('takes the Treasury account and the reverse repos off the Fed balance sheet, in billions', () => { expect(liquidity([['2026-12-23', 6_700_000]], [['2026-12-16', 1], ['2026-12-23', 840_000]], [['2026-12-22', 4]])).toEqual([['2026-12-23', 5856]]); expect(liquidity([['2026-12-23', 6_700_000]], [], [['2026-12-22', 4]])).toEqual([]); });
  it('reads an auction with the present and the former field names and never invents a share', () => {
    const a = auctionRow({ competitiveAuctionCloseDate: '2026-12-29T00:00:00', securityTerm: '7-Year', type: 'Note', highYield: '4.985', bidToCoverRatio: '2.30', indirectBiddersCompetitiveParAwarded: '50', directBiddersCompetitiveParAwarded: '34', primaryDealersCompetitiveParAwarded: '16' }); expect(a).toMatchObject({ date: '2026-12-29', yield: 4.985, cover: 2.3, indirect: 50, dealers: 16 });
    expect(auctionRow({ auctionDate: '2025-01-02', highYield: '4', indirectBidderAccepted: '1', directBidderAccepted: '1', primaryDealerAccepted: '2' })).toMatchObject({ indirect: 25, dealers: 50 }); expect(auctionRow({ auctionDate: '2025-01-02', highYield: '' })).toMatchObject({ yield: null, indirect: null });
  });
  it('refuses a file that is too old, from the future or of another kind', () => { const now = Date.UTC(2026, 11, 30), f = (at: number) => ({ version: 1, parts: {}, generatedAt: new Date(at).toISOString() }); expect(usable(f(now - H), now)).toBe(true); expect(usable(f(now - 60 * DAY), now)).toBe(false); expect(usable(f(now + DAY), now)).toBe(false); expect(usable({ parts: {} }, now)).toBe(false); });
  it('divides two markets only on days both traded and ranks today among them', () => {
    const line = (f: (i: number) => number) => Array.from({ length: 1000 }, (_, i) => ({ t: START - (1000 - i) * DAY, o: 1, h: 1, l: 1, c: f(i) })); const gold = line((i) => 4000 + i), silver = line(() => 50).filter((_, i) => i % 10 !== 3);
    const r = ratio(gold, silver)!; expect(r.rank).toBe(100); expect(r.now).toBeCloseTo(4996 / 50, 1); expect(r.high).toBe(r.now); expect(r.month!).toBeLessThan(r.now); expect(r.rows.length).toBeGreaterThan(130); expect(ratio(gold.slice(0, 100), silver)).toBeNull();
  });
  it('reads the earnings calendar and keeps missing figures missing', () => {
    expect(earningsRow({ symbol: 'NKE', name: 'Nike', time: 'time-after-hours', marketCap: '$98,765,432,100', epsForecast: '($0.12)', lastYearEPS: '$0.78', eps: '$0.53', surprise: '41.5' }, '2026-12-17')).toMatchObject({ when: 'after', cap: 98.8, forecast: -0.12, before: 0.78, eps: 0.53, surprise: 41.5 });
    expect(earningsRow({ symbol: 'X', time: 'time-not-supplied', marketCap: 'N/A', epsForecast: '', surprise: 'N/A' }, '2027-01-05')).toMatchObject({ when: null, cap: null, forecast: null, eps: null, surprise: null });
  });
});
describe('company list of the screener', () => {
  const rec = (x: any = {}) => ({ y: 'X', price: 100, currency: 'USD', change1y: 12.34, mcap: 1, fd: { revenueGrowth: 0.117, earningsGrowth: 0.141, profitMargins: 0.276, returnOnEquity: 1.42, debtToEquity: 84.286, analysts: 10, targetMeanPrice: 120, currentPrice: 100, ...x.fd }, sd: { trailingPE: 37.69, forwardPE: 32, dividendYield: 0.0031, ...x.sd }, ks: {}, ts: {} }) as any; const u = { symbol: 'X', name: 'X', sector: 'S', region: 'US' };
  it('turns the source’s fractions into percent', () => expect(companyRow(u, rec())).toMatchObject({ sales: 11.7, profit: 14.1, margin: 27.6, roe: 142, debt: 84.3, pe: 37.7, dividend: 0.3, upside: 20, year: 12.3 }));
  it('leaves missing figures empty, a loss without a P/E, and a target of two analysts out', () => { expect(companyRow(u, rec({ fd: { revenueGrowth: null, analysts: 2 }, sd: { trailingPE: -5 } }))).toMatchObject({ sales: null, pe: null, upside: null }); expect(companyRow(u, { ...rec(), fd: {}, sd: {}, price: null })).toMatchObject({ price: null, sales: null, dividend: null, upside: null, analysts: 0 }); });
});

it('never converts blank observations to zero and excludes invalid dates and candles',()=>{
 expect(fred('date,rate\r\n2026-02-30,5\r\n2026-02-20,  \r\n2026-02-21,0\r\n')).toEqual([['2026-02-21',0]])
 expect(candles('1798650000,1,3,0.5,4,9')).toEqual([])
})
