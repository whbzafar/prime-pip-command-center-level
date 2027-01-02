import { describe, expect, it } from 'vitest';
import { byDay, capOf, demand, eps, placeOf, type Earning, earlier, liveliest, localHours, money, niceTicks, periodOf, termOf, widestGap, type Auction, type Hour, type SurpriseRow } from './lab';

const hours = (hot: number[]): Hour[] => Array.from({ length: 24 }, (_, h) => ({ h, pct: hot.includes(h) ? 0.4 : 0.2, turn: 4 }));
const auction = (date: string, cover: number, term = '10-Year'): Auction => ({ date, term, type: 'Note', yield: 4, cover, offered: null, indirect: null, dealers: null, reopening: false });

describe('market lab helpers', () => {
  it('writes a move the way traders say it', () => { expect(money('XAUUSD', 92.24)).toBe('$92.2'); expect(money('EURUSD', 0.0061)).toBe('61 pips'); expect(money('USDJPY', 0.85)).toBe('85 pips'); expect(money('US30', 412.4)).toBe('412 points'); });
  it('turns the hours into the reader’s time, half hours included', () => { const pk = localHours(hours([]), 300); expect(pk[0]).toMatchObject({ h: 19, label: '00:00' }); expect(localHours(hours([]), 330)[0]).toMatchObject({ h: 19, label: '00:30' }); expect(localHours(hours([]), -300)[0]).toMatchObject({ h: 5, label: '00:00' }); });
  it('finds the liveliest stretch, also over midnight, and says nothing about a flat day', () => {
    expect(liveliest(localHours(hours([13, 14, 15]), 300))).toEqual({ from: '18:00', to: '21:00', times: 2 }); expect(liveliest(localHours(hours([18, 19, 20]), 300))).toMatchObject({ from: '23:00', to: '02:00' }); expect(liveliest(localHours(hours([]), 0))).toBeNull();
  });
  it('compares an auction only with earlier ones of the same length', () => {
    const past = [2.5, 2.52, 2.48, 2.5].map((c, i) => auction(`2026-0${i + 1}-10`, c)); const strong = auction('2026-12-08', 2.8); expect(demand(strong, [strong, ...past])).toEqual({ average: 2.5, word: 'strong' });
    expect(demand(auction('2026-12-08', 2.2), past)!.word).toBe('weak'); expect(demand(auction('2026-12-08', 2.5), past)!.word).toBe('normal'); expect(demand(auction('2026-12-08', 2.5, '2-Year'), past)).toBeNull(); expect(termOf('9-Year 10-Month')).toBe('10-Year'); expect(termOf('29-Year 11-Month')).toBe('30-Year');
  });
  it('names the period of quarterly and monthly figures instead of an old-looking date', () => { expect(periodOf('GDPNOW', '2026-10-01')).toBe('Quarter 4, 2026'); expect(periodOf('SAHMREALTIME', '2026-11-01')).toBe('November 2026, published monthly'); expect(periodOf('T10Y3M', '2026-12-29')).toBe('Reading of 29 Dec'); });
  it('finds the value of a month ago and round axis numbers', () => { expect(earlier([['2026-11-20', 1], ['2026-11-29', 2], ['2026-12-29', 3]], 30)).toBe(2); expect(earlier([['2026-12-29', 3]], 30)).toBeNull(); expect(niceTicks(-88, 52)).toEqual([-50, 0, 50]); expect(niceTicks(13.2, 26.1)).toEqual([15, 20, 25]); expect(niceTicks(2, 2)).toEqual([2]); });
  it('names a gap only when both sides have enough releases', () => { const row = (currency: string, growth: number, count = 30) => ({ currency, growth, count }) as SurpriseRow; expect(widestGap([row('CAD', 34), row('AUD', -41), row('NZD', -102, 6)])).toMatchObject({ high: { currency: 'CAD' }, low: { currency: 'AUD' } }); expect(widestGap([row('CAD', 5), row('AUD', -5)])).toBeNull(); });
  it('puts a ratio into words and results into days', () => { expect([99, 85, 50, 15, 3].map(placeOf)).toEqual(['very high', 'high', 'normal', 'low', 'very low']); const e = (date: string, symbol: string) => ({ date, symbol }) as Earning; expect(byDay([e('2027-01-05', 'A'), e('2027-01-05', 'B'), e('2027-01-06', 'C')]).map((d) => d.rows.length)).toEqual([2, 1]); expect(eps(-0.5)).toBe('-$0.50'); expect(eps(null)).toBe('–'); expect(capOf(3421)).toBe('$3.4 tn'); expect(capOf(95.9)).toBe('$96 bn'); });
});

import { sessionRange, alignedTerms } from './lab'
it('expires daily bars and rejects future, inverted and non-numeric data',()=>{
  const now=Date.now(), bar={time:now-1000,high:2,low:1}
  expect(sessionRange([bar.time,1,2,1,2],now)?.range).toBe(1)
  expect(sessionRange(bar,now)?.range).toBe(1)
  expect(sessionRange({...bar,time:bar.time/1000},now)?.range).toBe(1)
  for(const time of [now+1000,now-86400000,NaN])expect(sessionRange({...bar,time},now)).toBeNull()
  expect(sessionRange({...bar,high:0},now)).toBeNull()
})
it('compares only matching observation dates across the volatility curve',()=>{
 const today=new Date().toISOString().slice(0,10), yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10)
 const terms=[{id:'A',days:30,rows:[[yesterday,1],[today,2]] as [string,number][]},{id:'B',days:90,rows:[[yesterday,3]] as [string,number][]}]
 expect(alignedTerms(terms)[0].rows).toEqual([[yesterday,1]])
 expect(alignedTerms([terms[1],{...terms[0],rows:[[today,2]]}])).toEqual([])
})
