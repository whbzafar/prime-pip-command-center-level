import { describe, it, expect } from 'vitest';
import { GUIDE, GUIDE_BENEFITS, GUIDE_STEPS } from '../../src/data/platformGuide';
import { NAV_CATEGORIES } from '../../src/data/navigation';
import { BASIC_TABS } from '../../src/utils/appMode';

describe('sign-in guide', () => {
  it('puts Fundamentals first, then the 11 SBT models, then psychology, TradingView, pairs and Freehand', () => {
    const t = GUIDE_BENEFITS.map((b) => b.en.t); expect(t[0]).toMatch(/Fundamentals/); expect(t[1]).toMatch(/11 SBT/); expect(t[2]).toMatch(/Psychology/); expect(t[3]).toMatch(/TradingView/); expect(t[4]).toMatch(/currency pairs/); expect(t[5]).toMatch(/Freehand/); expect(GUIDE_BENEFITS[1].en.list).toHaveLength(11);
  });
  it('documents every category in the terminal menu', () => {
    const ids = new Set(GUIDE.map((g) => g.id)); const missing = NAV_CATEGORIES.filter((c) => c.id !== 'PRIME_AGENT' && !ids.has(c.id)).map((c) => c.id); expect(missing).toEqual([]);
  });
  it('documents every Basic-mode category', () => { const ids = new Set(GUIDE.map((g) => g.id)); expect(BASIC_TABS.filter((t) => !ids.has(t) && t !== 'PRIME_AGENT')).toEqual([]); expect(ids.has('AGENT')).toBe(true); });
  it('has Urdu and English for every entry, with matching list lengths and real Urdu script', () => {
    for (const g of GUIDE) { expect(g.en.items.length).toBeGreaterThan(0); expect(g.ur.items.length).toBe(g.en.items.length); expect(g.ur.name).toMatch(/[؀-ۿ]/); expect(g.ur.what).toMatch(/[؀-ۿ]/); g.ur.items.forEach((i) => expect(i).toMatch(/[؀-ۿ]/)); }
  });
  it('has unique ids and bilingual benefits and steps', () => {
    expect(new Set(GUIDE.map((g) => g.id)).size).toBe(GUIDE.length); for (const b of GUIDE_STEPS) { expect(b.en.length).toBeGreaterThan(10); expect(b.ur).toMatch(/[\u0600-\u06FF]/); }
    for (const b of GUIDE_BENEFITS) { expect(b.en.t.length).toBeGreaterThan(5); expect(b.ur.t).toMatch(/[\u0600-\u06FF]/); expect(b.ur.d).toMatch(/[\u0600-\u06FF]/); expect(b.ur.list?.length).toBe(b.en.list?.length); }
    expect(GUIDE_BENEFITS.length).toBeGreaterThanOrEqual(8);
  });
});
