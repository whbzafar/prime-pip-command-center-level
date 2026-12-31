import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BRIEFS, briefFor, groupBrief } from './briefs';
import { NAV_CATEGORIES, NAV_GROUPS, byGroup, matchesCategory, visibleCategories } from './navigation';
import { CATEGORIES } from './terminalCategories';

const URDU = /[؀-ۿ]/;
const ids = (file: string, from: string, to: string) => { const s = readFileSync(file, 'utf8'); const part = s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from))); return [...part.matchAll(/\bid: ?'([A-Za-z_]+)'/g)].map((m) => m[1]); };

describe('every category has a Brief', () => {
  it('covers each category of the menu', () => { for (const c of NAV_CATEGORIES) expect(briefFor(c.id), `${c.id} has no Brief in src/data/briefs.ts`).toBeTruthy(); });
  it('covers each Market Lab tool', () => {
    const tools = ids('src/components/marketLab/MarketLab.tsx', 'const TOOLS', '];'); expect(tools.length).toBeGreaterThanOrEqual(7);
    for (const t of tools) expect(briefFor(`MARKET_LAB/${t}`), `Market Lab tool ${t} has no Brief`).toBeTruthy();
  });
  it('covers each view of Fundamental Indicators', () => {
    const views = ids('src/components/FundamentalIndicators.tsx', 'const SECTIONS', '\n];'); expect(views.length).toBeGreaterThanOrEqual(7);
    for (const v of views) expect(briefFor(`FUNDAMENTAL_INDICATORS/${v}`), `Fundamental view ${v} has no Brief`).toBeTruthy();
  });
  it('covers the tabs inside Fundamentals that show a Brief', () => { const part = readFileSync('src/components/fundamentalAnalysis/FundamentalAnalysisView.tsx', 'utf8').match(/const TOLD[^{]*\{([^}]*)\}/)![1]; const tabs = [...part.matchAll(/([A-Z]+):/g)].map((m) => m[1]); expect(tabs.length).toBeGreaterThanOrEqual(7); for (const t of tabs) expect(briefFor(`FUNDAMENTAL_INDICATORS/${t}`), t).toBeTruthy(); });
  it('is written in both languages, short and complete', () => {
    for (const [key, b] of Object.entries(BRIEFS)) {
      expect(b.how.length, key).toBeGreaterThanOrEqual(2); expect(b.why.length, key).toBeGreaterThanOrEqual(1);
      for (const [en, ur] of [b.name, b.what, ...b.how, ...b.why, ...(b.note ? [b.note] : [])]) {
        expect(en.trim().length, key).toBeGreaterThan(1); expect(en.replace('اردو', ''), key).not.toMatch(URDU); expect(ur, `${key}: ${en}`).toMatch(URDU); expect(en.length, `${key}: too long`).toBeLessThan(190);
      }
    }
  });
  it('writes one for any group the terminal makes by itself', () => {
    for (const id of ['Sector · Banks', 'Region · PK', 'Driver · Monetary Policy', 'Review · Opposing drivers', 'Market · STOCKS', 'Something · New']) { const b = groupBrief(id); expect(b.what[0]).toBeTruthy(); expect(b.what[1]).toMatch(URDU); expect(briefFor(`GROUP/${id}`)?.what).toEqual(b.what); }
    expect(groupBrief('Sector · Banks').what[0]).toContain('Banks');
  });
  it('never names the companies behind the assistant', () => { expect(JSON.stringify(BRIEFS)).not.toMatch(/OpenAI|Gemini|Claude|Anthropic|Groq|NVIDIA|Mistral|Llama/i); });
});

describe('navigation', () => {
  it('has every category once, in a known group, with the same name everywhere', () => {
    expect(new Set(NAV_CATEGORIES.map((c) => c.id)).size).toBe(NAV_CATEGORIES.length);
    for (const c of NAV_CATEGORIES) { expect(NAV_GROUPS.some((g) => g.id === c.group)).toBe(true); expect(c.name).not.toMatch(/^\d/); if (CATEGORIES[c.id] && !c.owner) expect(CATEGORIES[c.id]).toBe(c.name); }
  });
  it('puts Market Lab first, before Academic Research, Daily Development and Trading Tool Suite', () => { expect(byGroup(NAV_CATEGORIES).find((g) => g.id === 'research')!.items.map((c) => c.id)).toEqual(['MARKET_LAB', 'RESEARCH', 'DAILY_DEV', 'CALMING_TOOLS']); });
  it('shows Prime Agent to the owner only', () => {
    expect(visibleCategories({ role: 'STUDENT' }).some((c) => c.id === 'PRIME_AGENT')).toBe(false); expect(visibleCategories(null).some((c) => c.owner)).toBe(false);
    expect(visibleCategories({ role: 'DEVELOPER' }).some((c) => c.id === 'PRIME_AGENT')).toBe(true);
  });
  it('finds a category by its name or by a common word', () => { const q = (t: string) => NAV_CATEGORIES.filter((c) => matchesCategory(c, t)).map((c) => c.id); expect(q('screener')).toContain('MARKET_LAB'); expect(q('position size')).toContain('LOT_SIZE'); expect(q('zzz')).toEqual([]); });
});
