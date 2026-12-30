import { describe, expect, it } from 'vitest';
// @ts-ignore a plain script without types
import { auctionRow, candles, dailyRange, fred, hourProfile, liquidity } from '../../scripts/collect-market-lab.mjs';
import { usable } from '../marketLab.js';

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
});
