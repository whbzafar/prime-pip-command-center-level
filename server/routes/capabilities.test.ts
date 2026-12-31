import { describe, expect, it } from 'vitest';
import { CAPABILITIES, capabilityBoard, type CapabilityInput } from './capabilities';
import { CATEGORIES } from '../../src/data/terminalCategories';

const now = Date.now(), iso = (h: number) => new Date(now - h * 3_600_000).toISOString();
const good: CapabilityInput = { sources: ['fred', 'gov_yields', 'cftc_cot', 'fund_snapshot', 'fxssi'].map((id) => ({ id, status: 'ok', lastSuccess: iso(1), lastError: null })), lab: Object.fromEntries(['hours', 'pulse', 'vix', 'auctions', 'ratios', 'earnings'].map((k) => [k, { ok: true, at: now - 3_600_000 }])), auto: Object.fromEntries(['insiders', 'shorted', 'centralgold', 'fear'].map((id) => [id, { at: now - 86_400_000, reason: null }])), surprise: 9, calendarAt: now - 600_000, levelsAgeMin: 20, gexAt: now - 600_000 };
const state = (i: CapabilityInput, id: string) => capabilityBoard(i, now).find((r) => r.id === id)!;

describe('feature check', () => {
  it('calls a feature working only with young data', () => {
    expect(capabilityBoard(good, now).filter((r) => ['down', 'old', 'waiting'].includes(r.state))).toEqual([]);
    expect(state({ ...good, sources: good.sources.map((s) => ({ ...s, lastSuccess: iso(200) })) }, 'cot').state).toBe('old'); expect(state({ ...good, levelsAgeMin: 400 }, 'sbt').state).toBe('old');
  });
  it('tells a failed source from one that was not read yet', () => {
    expect(state({ ...good, sources: [{ id: 'fred', status: 'down', lastSuccess: null, lastError: 'HTTP 500' }] }, 'fred')).toMatchObject({ state: 'down', detail: 'HTTP 500' }); expect(state({ ...good, sources: [], lab: {} }, 'fred').state).toBe('waiting'); expect(state({ ...good, lab: {} }, 'earnings').state).toBe('waiting');
    expect(state({ ...good, lab: { ...good.lab, vix: { ok: false, at: now - 7_200_000 } } }, 'vix')).toMatchObject({ state: 'works', detail: expect.stringContaining('failed') });
  });
  it('turns a gap into a working feature as soon as the builder has made the tool, and says why when it has not', () => {
    expect(state(good, 'shorts')).toMatchObject({ state: 'works', tab: 'MARKET_LAB', tool: 'shorted' }); expect(state({ ...good, auto: {} }, 'shorts').state).toBe('waiting');
    expect(state({ ...good, auto: { shorted: { at: null, reason: 'The source did not answer: HTTP 500' } } }, 'shorts')).toMatchObject({ state: 'down', detail: 'The source did not answer: HTTP 500' }); expect(state({ ...good, auto: { shorted: { at: now - 40 * 86_400_000, reason: null } } }, 'shorts').state).toBe('old');
  });
  it('puts problems first, then what can be built, and never calls a gap finished', () => {
    const l = capabilityBoard({ ...good, levelsAgeMin: null }, now); expect(l[0].id).toBe('sbt'); expect(l[1].state).toBe('buildable'); for (const r of l.filter((x) => ['buildable', 'licence'].includes(x.state))) { expect(r.tab).toBeUndefined(); expect(r.detail.length).toBeGreaterThan(20); }
  });
  it('names each feature once and leads only to categories that exist', () => { expect(new Set(CAPABILITIES.map((c) => c.id)).size).toBe(CAPABILITIES.length); for (const c of CAPABILITIES) if (c.tab) expect(CATEGORIES[c.tab], c.id).toBeTruthy(); });
});
