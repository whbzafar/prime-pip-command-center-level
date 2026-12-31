import { describe, expect, it } from 'vitest';
import { accept, buildRound, emptyBuilder, published, switchTool } from '../evolution/builder';
import { allRecipes, RECIPES, regionRecipes, young, type Context } from '../evolution/recipes';
import { cell } from '../../src/components/marketLab/auto';
import { goldRows, insiderRow, listingRows, policyRows, shortRows, tickers } from '../../scripts/collect-builder.mjs';

const now = Date.parse('2026-12-31T12:00:00Z'), DAY = 86_400_000, day = (n: number) => new Date(now - n * DAY).toISOString().slice(0, 10), URDU = /[؀-ۿ]/;
const asset = (symbol: string, score: number, assetClass = 'FOREX', meta: any = {}) => ({ symbol, name: symbol, assetClass, score, confidence: 80, meta, topDrivers: [], pillars: [], summary: '', updatedAt: new Date(now).toISOString() }) as any;
const company = (symbol: string, region: string, sales: number | null, profit: number | null) => ({ symbol, name: symbol, sector: 'Banks', region, currency: 'USD', price: 10, year: 5, pe: 10, ahead: 9, sales, profit, margin: 20, roe: 20, debt: 10, dividend: 4, upside: 5, analysts: 5 });
const empty: Context = { now, assets: [], pairs: [], surprise: [], companies: [], companiesAt: null, lab: null, tables: {}, events: [], history: {} };
const gold = { ok: true, asOf: '2026-11', maxAgeDays: 150, source: 'IMF', rows: ['USA', 'DEU', 'CHN', 'IND', 'POL', 'TUR', 'KAZ', 'PAK', 'CZE', 'HUN', 'SAU'].map((country, i) => ({ country, at: '2026-11', tonnes: 100 + i, quarter: i, year: i * 3 })) };
const row = (r: ReturnType<typeof buildRound>, id: string) => r.board.find((x) => x.id === id)!;

describe('tool builder', () => {
  it('builds a tool only from complete, young, dated data and says why it waits otherwise', () => {
    const none = buildRound(emptyBuilder(), empty); expect(Object.keys(none.state.tools)).toEqual([]); for (const b of none.board) { expect(b.state).toBe('waiting'); expect(b.reason).toBeTruthy(); }
    const r = buildRound(emptyBuilder(), { ...empty, tables: { gold } }); expect(row(r, 'centralgold')).toMatchObject({ state: 'live', rows: 11, asOf: '2026-11' }); expect(r.state.log[0]).toMatchObject({ id: 'centralgold', what: 'built' }); expect(r.state.tools.centralgold.rows[0]).toMatchObject({ country: 'Saudi Arabia', reading: 'Buys' });
    const old = buildRound(emptyBuilder(), { ...empty, tables: { gold: { ...gold, asOf: '2026-05' } } }); expect(row(old, 'centralgold')).toMatchObject({ state: 'waiting', reason: expect.stringContaining('days old') });
  });
  it('keeps the last good answer for a short gap, takes the tool away after it, and brings it back', () => {
    const a = buildRound(emptyBuilder(), { ...empty, tables: { gold } }).state; const gap = buildRound(a, { ...empty, now: now + 3_600_000 }); expect(row(gap, 'centralgold').state).toBe('live'); expect(gap.state.tools.centralgold.builtAt).toBe(now);
    const gone = buildRound(gap.state, { ...empty, now: now + 7 * 3_600_000 }); expect(row(gone, 'centralgold')).toMatchObject({ state: 'retired', rows: 0 }); expect(gone.state.log[0].what).toBe('retired'); expect(published(gone.state).tools).toEqual([]);
    const back = buildRound(gone.state, { ...empty, now: now + 8 * 3_600_000, tables: { gold } }); expect(back.state.log[0].what).toBe('returned'); expect(row(back, 'centralgold').state).toBe('live');
  });
  it('lets the owner switch a tool off, and does not write a second history for it', () => {
    const a = buildRound(emptyBuilder(), { ...empty, tables: { gold } }).state; const off = switchTool(a, 'centralgold', false, 'Gold', now); expect(published(off).tools).toEqual([]); expect(switchTool(off, 'centralgold', false, 'Gold', now)).toBe(off);
    const next = buildRound(off, { ...empty, now: now + 600_000, tables: { gold } }); expect(row(next, 'centralgold').state).toBe('off'); expect(next.state.log.filter((l) => l.what === 'built')).toHaveLength(1); expect(published(switchTool(next.state, 'centralgold', true, 'Gold', now)).tools).toHaveLength(1);
  });
  it('makes a tool for every region with enough fitting companies, and one for data nobody shows yet', () => {
    const companies = [...Array(5)].map((_, i) => company(`P${i}`, 'PK', 20 + i, 30)).concat([company('U1', 'US', 50, 50)]); const c = { ...empty, companies, companiesAt: new Date(now).toISOString() };
    const r = buildRound(emptyBuilder(), { ...c, tables: { extra: { ok: true, asOf: day(1), source: 'Somewhere official', title: ['Extra', 'اضافی'], columns: [{ id: 'a', name: 'A', kind: 'number' }], rows: [{ a: 1 }, { a: 2 }, { a: 3 }] } } });
    expect(row(r, 'growth-pk')).toMatchObject({ state: 'live', rows: 5, name: 'Growing fast: Pakistan' }); expect(row(r, 'growth-us')).toMatchObject({ state: 'waiting', reason: 'Only 1 fit today, at least 4 are needed.' }); expect(row(r, 'data-extra')).toMatchObject({ state: 'live', group: 'new' });
  });
  it('keeps the scores of every day and shows the changes once a week is there', () => {
    const many = [...Array(25)].map((_, i) => asset(`M${i}`, i)); let s = emptyBuilder(); for (let d = 8; d >= 1; d--) { const r = buildRound(s, { ...empty, now: now - d * DAY, assets: many, history: s.history }); s = r.state; } expect(Object.keys(s.history)).toHaveLength(8);
    const moved = many.map((a, i) => (i < 4 ? { ...a, score: a.score + 12 } : a)); const r = buildRound(s, { ...empty, assets: moved, history: s.history }); expect(row(r, 'moves')).toMatchObject({ state: 'live', rows: 4 }); expect(r.state.tools.moves.rows[0]).toMatchObject({ change: 12, reading: 'Better' });
    expect(row(buildRound(emptyBuilder(), { ...empty, assets: many }), 'moves').reason).toContain('0 of 8 days');
  });
  it('lists a pair only when score and news agree', () => {
    const s = (currency: string, growth: number) => ({ currency, growth, inflation: 0, growth30: 0, count: 20, beat: 0, miss: 0, line: [], recent: [] }); const pair = (base: string, quote: string, score: number) => ({ symbol: base + quote, display: `${base}/${quote}`, base, quote, assetClass: 'FOREX', score, confidence: 80, retailSentiment: { longPct: 30, shortPct: 70, source: 'x', contrarianScore: 0 } }) as any;
    const r = buildRound(emptyBuilder(), { ...empty, surprise: [s('CAD', 40), s('GBP', 30), s('USD', 0), s('EUR', -30), s('NZD', -90)], pairs: [pair('CAD', 'NZD', 30), pair('GBP', 'EUR', 25), pair('EUR', 'USD', -20), pair('NZD', 'USD', 20), pair('USD', 'GBP', 5)] });
    expect(r.state.tools.agree.rows.map((x) => x.pair)).toEqual(['CAD/NZD', 'GBP/EUR', 'EUR/USD']); expect(r.state.tools.crowd.rows.map((x) => x.market)).toEqual(['CAD/NZD', 'GBP/EUR', 'NZD/USD']);
  });
  it('refuses answers without a source, with a future date or with broken numbers', () => {
    const r = RECIPES[0], rows = [{ a: 1 }, { a: 2 }, { a: 3 }]; expect(accept(r, { rows, asOf: day(0), source: 'x' }, now).out).toBeTruthy(); expect(accept(r, { rows, asOf: day(0), source: '' }, now).reason).toBeTruthy(); expect(accept(r, { rows, asOf: '2027-02-01', source: 'x' }, now).reason).toBeTruthy(); expect(accept(r, { rows: [{ a: NaN }, ...rows], asOf: day(0), source: 'x' }, now).reason).toBeTruthy(); expect(young({ ...empty, tables: { x: { ok: false, error: 'HTTP 500' } } }, 'x')).toContain('HTTP 500');
  });
  it('writes a Brief in English and Urdu for everything it can build', () => {
    const l = allRecipes({ ...empty, companies: [company('P1', 'PK', 1, 1), company('U1', 'US', 1, 1)] }); expect(l.length).toBeGreaterThanOrEqual(20); expect(new Set(l.map((r) => r.id)).size).toBe(l.length); expect(regionRecipes([company('P1', 'PK', 1, 1)])).toHaveLength(4);
    for (const r of l) for (const [en, ur] of [r.name, r.question, r.brief.what, ...r.brief.how, ...r.brief.why, ...(r.brief.note ? [r.brief.note] : [])]) { expect(en.length, r.id).toBeGreaterThan(3); expect(en.length, `${r.id}: ${en}`).toBeLessThan(200); expect(en, r.id).not.toMatch(URDU); expect(ur, `${r.id}: ${en}`).toMatch(URDU); }
  });
});
describe('collected data', () => {
  it('counts only real purchases and sales of managers', () => {
    const t = (transactionType: string, lastDate: string, sharesTraded: string, lastPrice: string, insider = 'A') => ({ transactionType, lastDate, sharesTraded, lastPrice, insider });
    expect(insiderRow('X', [t('Buy', '12/20/2026', '1,000', '$10.00'), t('Buy', '12/1/2026', '10', '$10.00', 'B'), t('Automatic Buy', '12/1/2026', '850,100', '$142.91', 'C'), t('Automatic Sell', '11/20/2026', '500', '$20.00'), t('Acquisition (Non Open Market)', '12/20/2026', '9,999', '$0.00'), t('Option Execute', '12/20/2026', '9,999', '$5.00'), t('Buy', '01/02/2026', '1', '$1.00')], now)).toEqual({ symbol: 'X', buys: 2, buyers: 2, bought: 10_100, lastBuy: '2026-12-20', sells: 1, sold: 10_000, lastSell: '2026-11-20' });
  });
  it('takes the newest short interest and leaves out shares that stopped reporting', () => {
    const r = shortRows([{ symbolCode: 'A', settlementDate: '2026-11-30', currentShortPositionQuantity: 1, daysToCoverQuantity: 1, changePercent: 1 }, { symbolCode: 'A', settlementDate: '2026-12-15', currentShortPositionQuantity: 2, daysToCoverQuantity: 3, changePercent: 4 }, { symbolCode: 'OLD', settlementDate: '2026-11-30', currentShortPositionQuantity: 9 }, { symbolCode: 'BRKB', settlementDate: '2026-12-15', currentShortPositionQuantity: 5, daysToCoverQuantity: 2, changePercent: 0 }]);
    expect(r).toEqual({ asOf: '2026-12-15', rows: [{ symbol: 'A', shares: 2, days: 3, change: 4 }, { symbol: 'BRK.B', shares: 5, days: 2, change: 0 }] });
  });
  it('passes over a month that a country stored in the wrong unit', () => {
    const months = [...Array(14)].map((_, i) => ({ value: `${i < 2 ? 2025 : 2026}-M${String(((i + 10) % 12) + 1).padStart(2, '0')}` })); const TONNE = 32_150.7466; const obs = (f: (i: number) => number) => ({ observations: Object.fromEntries(months.map((_, i) => [i, [String(f(i) * TONNE)]])) });
    const j = { data: { structures: [{ dimensions: { series: [{ id: 'COUNTRY', values: [{ id: 'BRA' }, { id: 'CHN' }] }], observation: [{ values: months }] } }], dataSets: [{ series: { '0:0:0:0': obs((i) => (i === 13 ? 172_446 : 172)), '1:0:0:0': obs((i) => 2300 + i * 10) } }] } };
    const r = goldRows(j); expect(r.rows.find((x: any) => x.country === 'CHN')).toMatchObject({ at: '2026-12', tonnes: 2430, year: 120, quarter: 30 }); expect(r.rows.find((x: any) => x.country === 'BRA')).toMatchObject({ at: '2026-11', tonnes: 172, year: 0 });
  });
  it('reads the other sources', () => {
    expect(policyRows('day,month,year,daily_policy_index\n1,1,2020,100\n3,12,2026,189.97\n', '2026-01-01')).toEqual([{ date: '2026-12-03', value: 189.97 }]); expect(tickers("{ ticker: 'AAPL', x }\nconst us = (y)\n  us('BRK-B', 'x'), us('KO', 'y')")).toEqual(['AAPL', 'BRK.B', 'KO']);
    expect(listingRows({ data: { priced: { rows: [{ companyName: 'Laris Growth Acquisition Corp.', pricedDate: '12/18/2026' }, { companyName: 'Fairmount Biotech Opportunities Corp.', proposedSharePrice: '10.00', pricedDate: '12/18/2026' }, { companyName: 'Real Company Inc.', proposedTickerSymbol: 'REAL', proposedSharePrice: '17.00', pricedDate: '12/09/2026', dollarValueOfSharesOffered: '$150,000,000' }] }, upcoming: { upcomingTable: { rows: null } } } })).toEqual([{ company: 'Real Company Inc.', symbol: 'REAL', date: '2026-12-09', price: '17.00', size: 150_000_000, state: 'Listed' }]);
  });
  it('writes values for people', () => { const c = (kind: any, digits?: number) => ({ id: 'x', name: 'x', kind, digits }); expect(cell(81_367_916, c('dollars'))).toBe('$81.4 m'); expect(cell(-3.25, c('signed'))).toBe('−3.3'); expect(cell('2026-11', c('date'))).toBe('Nov 2026'); expect(cell('2026-12-09', c('date'))).toBe('09 Dec'); expect(cell(null, c('number'))).toBe('–'); expect(cell(12, c('percent', 0))).toBe('12%'); });
});
