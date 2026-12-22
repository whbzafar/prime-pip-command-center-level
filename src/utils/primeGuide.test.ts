import { describe, it, expect } from 'vitest';
import { guideAnswer, findCategory, accessMap, wantsPairIdeas, formatPairIdeas, listCategories } from './primeGuide';

const sub = { id: 'u1', role: 'USER', subscriptionStatus: 'ACTIVE', subscription: { status: 'ACTIVE' } } as any;
const admin = { id: 'a1', role: 'ADMIN' } as any;
const guest = null as any;

describe('primeGuide', () => {
  it('finds categories by name, longest phrase wins', () => {
    expect(findCategory('what is premium tradingview')).toBe('PRO_TRADING');
    expect(findCategory('tell me about the motivation category')).toBe('MOTIVATION');
    expect(findCategory('explain backtesting')).toBe('BACKTESTING');
    expect(findCategory('Where are Contacts?')).toBe('COMMUNITY');
    expect(findCategory('hello there')).toBeNull();
  });
  it('omits retired categories for all roles',()=>{
    for(const u of [guest,sub,admin]) {
      const m=accessMap(u);
      expect([...m.open,...m.locked]).not.toEqual(expect.arrayContaining(['WALLET']));
      for(const id of ['SIGNALS','PERFORMANCE','REPORTS']) expect([...m.open,...m.locked]).not.toContain(id);
    }
  });
  it('lessons about a trading word are left to the model unless the category is named', () => {
    expect(guideAnswer('what is risk', guest)).toBeNull();
    expect(guideAnswer('what is fundamental analysis', guest)).toBeNull();
    expect(guideAnswer('what is the risk management category', guest)).toMatch(/Risk Management/);
    expect(guideAnswer('what is premium tradingview', guest)).toMatch(/Premium TradingView/);
  });
  it('actions are not answered locally', () => { expect(guideAnswer('open backtesting', guest)).toBeNull(); });
  it('lists categories; wallet is never open for a guest or subscriber, admin panel never listed', () => {
    for (const u of [guest, sub]) { const m = accessMap(u); expect(m.open).not.toContain('WALLET'); expect(m.open).not.toContain('ADMIN'); expect(m.locked).not.toContain('ADMIN'); }
    expect(listCategories(guest)).toMatch(/You can open \d+ categories/);
    expect(guideAnswer('what categories do I have', guest)).toMatch(/categories/);
  });
  it('detects pair-idea questions but not chart actions', () => {
    expect(wantsPairIdeas('Which trading pairs look good today?')).toBe(true);
    expect(wantsPairIdeas('konsi pair aaj achi hai')).toBe(true);
    expect(wantsPairIdeas('open the EURUSD chart')).toBe(false);
  });
  it('formats rankings with signs, and warns while warming', () => {
    const rows = (s: number) => [{ symbol: 'EURUSD', display: 'EUR/USD', shortTerm: s, longTerm: s, confidence: 80 }];
    const t = formatPairIdeas({ shortTerm: { bullish: rows(12.34), bearish: [] }, longTerm: { bullish: [], bearish: rows(-8) } });
    expect(t).toMatch(/EUR\/USD \(\+12\.3\)/); expect(t).toMatch(/EUR\/USD \(-8\.0\)/); expect(t).toMatch(/none strong enough/);
    expect(formatPairIdeas({ warming: true, shortTerm: { bullish: [], bearish: [] }, longTerm: { bullish: [], bearish: [] } })).toMatch(/still loading/);
  });
});
