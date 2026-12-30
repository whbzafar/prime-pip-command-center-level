import { describe, expect, it } from 'vitest';
import { FIELDS, PRESETS, passes, setRule, sorted, type Company, type Filter } from './screener';

const co = (x: Partial<Company>): Company => ({ symbol: 'A', name: 'Alpha', sector: 'Technology', region: 'US', currency: 'USD', price: 10, year: 5, pe: 12, ahead: 11, sales: 20, profit: 20, margin: 20, roe: 20, debt: 30, dividend: 4, upside: 20, analysts: 9, ...x });
const all: Filter = { region: 'ALL', sector: 'ALL', text: '', rules: [] };
describe('stock screener', () => {
  it('filters by region, sector, name and figures', () => { expect(passes(co({}), all)).toBe(true); expect(passes(co({}), { ...all, region: 'PK' })).toBe(false); expect(passes(co({}), { ...all, sector: 'Energy' })).toBe(false); expect(passes(co({}), { ...all, text: 'alp' })).toBe(true); expect(passes(co({}), { ...all, text: 'zzz' })).toBe(false); expect(passes(co({ pe: 30 }), { ...all, rules: [{ field: 'pe', max: 15 }] })).toBe(false); });
  it('never lets a company through on a figure it does not have', () => { for (const p of PRESETS) { expect(passes(co({}), { ...all, rules: p.rules }), p.id).toBe(true); for (const r of p.rules) expect(passes(co({ [r.field]: null }), { ...all, rules: p.rules }), `${p.id} ${r.field}`).toBe(false); } expect(passes(co({ pe: -4 }), { ...all, rules: PRESETS[1].rules })).toBe(false); });
  it('sorts both ways and keeps missing figures last', () => { const l = [co({ symbol: 'A', pe: null }), co({ symbol: 'B', pe: 30 }), co({ symbol: 'C', pe: 8 })]; expect(sorted(l, 'pe', true).map((c) => c.symbol)).toEqual(['C', 'B', 'A']); expect(sorted(l, 'pe', false).map((c) => c.symbol)).toEqual(['B', 'C', 'A']); });
  it('adds, changes and removes own limits', () => { let r = setRule([], 'pe', 'max', 20); expect(r).toEqual([{ field: 'pe', max: 20 }]); r = setRule(r, 'pe', 'min', 5); expect(r).toEqual([{ field: 'pe', max: 20, min: 5 }]); r = setRule(setRule(r, 'pe', 'min', undefined), 'pe', 'max', undefined); expect(r).toEqual([]); expect(FIELDS).toHaveLength(10); });
});
