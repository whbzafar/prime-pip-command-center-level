import { describe, it, expect } from 'vitest';
import { GUIDE, GUIDE_BENEFITS, GUIDE_STEPS } from '../../src/data/platformGuide';
import { ALL_CATEGORIES_DATA } from '../../src/components/AllCategoriesModal';
import { BASIC_TABS } from '../../src/utils/appMode';

describe('sign-in guide', () => {
  it('documents every category in the terminal menu', () => {
    const ids = new Set(GUIDE.map((g) => g.id)); const missing = ALL_CATEGORIES_DATA.filter((c) => !ids.has(c.id)).map((c) => c.id); expect(missing).toEqual([]);
  });
  it('documents every Basic-mode category', () => { const ids = new Set(GUIDE.map((g) => g.id)); expect(BASIC_TABS.filter((t) => !ids.has(t) && t !== 'PRIME_AGENT')).toEqual([]); expect(ids.has('AGENT')).toBe(true); });
  it('has Urdu and English for every entry, with matching list lengths and real Urdu script', () => {
    for (const g of GUIDE) { expect(g.en.items.length).toBeGreaterThan(0); expect(g.ur.items.length).toBe(g.en.items.length); expect(g.ur.name).toMatch(/[؀-ۿ]/); expect(g.ur.what).toMatch(/[؀-ۿ]/); g.ur.items.forEach((i) => expect(i).toMatch(/[؀-ۿ]/)); }
  });
  it('has unique ids and bilingual benefits and steps', () => {
    expect(new Set(GUIDE.map((g) => g.id)).size).toBe(GUIDE.length); for (const b of [...GUIDE_BENEFITS, ...GUIDE_STEPS]) { expect(b.en.length).toBeGreaterThan(10); expect(b.ur).toMatch(/[؀-ۿ]/); }
    expect(GUIDE_BENEFITS.length).toBeGreaterThanOrEqual(8);
  });
});
