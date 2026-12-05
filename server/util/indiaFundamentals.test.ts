import { describe, it, expect } from 'vitest';
import { parseStock, parseIndices, addSectorContext, INDIA_STOCKS } from '../indiaFundamentals';

const base = { price: { regularMarketPrice: { raw: 1335.5 }, currency: 'INR', regularMarketTime: { raw: 1764900000 } }, summaryDetail: { trailingPE: { raw: 24 }, dividendRate: { raw: 10 }, fiftyTwoWeekHigh: { raw: 1600 }, fiftyTwoWeekLow: { raw: 1100 } }, defaultKeyStatistics: { priceToBook: { raw: 2.1 } }, financialData: { returnOnEquity: { raw: 0.09 }, debtToEquity: { raw: 45 } } };
describe('india fundamentals', () => {
  it('converts units correctly', () => { const r = parseStock(INDIA_STOCKS[0], base, 1)!; expect(r.roe).toBe(9); expect(r.debtToEquity).toBe(0.45); expect(r.divYield).toBe(0.75); });
  it('refuses a price far outside its own 52-week range', () => { expect(parseStock(INDIA_STOCKS[0], { ...base, price: { ...base.price, regularMarketPrice: { raw: 3000 } } }, 1)).toBeNull(); });
  it('nulls impossible ratios instead of showing them', () => { const r = parseStock(INDIA_STOCKS[0], { ...base, summaryDetail: { ...base.summaryDetail, trailingPE: { raw: 90000 } } }, 1)!; expect(r.pe).toBeNull(); });
  it('reads NSE index rows and the 52-week position', () => { const i = parseIndices({ data: [{ index: 'NIFTY 50', last: 100, pe: 22, pb: 3, dy: 1.2, yearHigh: 120, yearLow: 80 }, { index: 'OTHER', last: 5 }] }); expect(i).toHaveLength(1); expect(i[0].posIn52w).toBe(50); });
  it('judges valuation against the sector median', () => { const mk = (sym: string, pe: number) => ({ ...parseStock({ ...INDIA_STOCKS[0], sym }, { ...base, summaryDetail: { ...base.summaryDetail, trailingPE: { raw: pe } } }, 1)! }); const rows = addSectorContext([mk('A', 10), mk('B', 20), mk('C', 30), mk('D', 20)]); expect(rows[0].valuation).toBe('cheaper'); expect(rows[2].valuation).toBe('dearer'); });
});
