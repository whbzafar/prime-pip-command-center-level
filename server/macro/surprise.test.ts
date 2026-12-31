import { describe, expect, it } from 'vitest';
import type { TvEvent } from './sources/tvCalendar.js';
import { indexAt, surpriseBoard, surpriseRow, surprises, themeOf } from './surprise.js';

const NOW = Date.UTC(2026, 11, 30), DAY = 86_400_000;
const ev = (key: string, ago: number, actual: number | null, forecast: number | null, country = 'US', importance = 1) => ({ id: `${key}${ago}`, title: key, key, country, importance, timestamp: NOW - ago * DAY, actual, forecast, scale: '', unit: '%' }) as unknown as TvEvent;
const run = (key: string, miss: number[], country = 'US') => miss.map((d, i) => ev(key, (miss.length - i) * 28, 10 + d, 10, country));

describe('economic surprise index', () => {
  it('keeps growth and inflation apart and turns unemployment round', () => {
    expect(themeOf('core inflation rate yoy')).toEqual({ theme: 'inflation', sign: 1 }); expect(themeOf('retail sales mom')).toEqual({ theme: 'growth', sign: 1 });
    expect(themeOf('unemployment rate')).toEqual({ theme: 'growth', sign: -1 }); expect(themeOf('initial jobless claims')).toEqual({ theme: 'growth', sign: -1 });
    for (const k of ['api crude oil stock change', 'fed interest rate decision', '10 year note auction']) expect(themeOf(k)).toBeNull();
  });
  it('never uses a release without a forecast, without a result, or from the future', () => {
    const base = run('retail sales mom', [1, -1, 1, -1, 1]); const n = surprises(base, 'USD', NOW).length; expect(n).toBe(5);
    expect(surprises([...base, ev('retail sales mom', 3, 5, null), ev('retail sales mom', 2, null, 5), ev('retail sales mom', -2, 5, 4)], 'USD', NOW)).toHaveLength(5);
  });
  it('needs five results of a release before it is measured, and says nothing with too few releases', () => {
    expect(surprises(run('retail sales mom', [1, 1, 1, 1]), 'USD', NOW)).toHaveLength(0);
    expect(surpriseRow(run('retail sales mom', [1, 1, 1, 1, 1]), 'USD', NOW).growth).toBeNull(); // three of them within 90 days
  });
  it('is positive when results beat the forecasts and negative when they miss; more unemployment is worse', () => {
    const up = surpriseRow([...run('retail sales mom', [1, 1, 1, 1, 1, 1]), ...run('durable goods orders', [2, 2, 2, 2, 2, 2])], 'USD', NOW); expect(up.growth).toBeGreaterThan(60); expect([up.beat, up.miss]).toEqual([6, 0]);
    const down = surpriseRow([...run('unemployment rate', [1, 1, 1, 1, 1, 1]), ...run('retail sales mom', [-1, -1, -1, -1, -1, -1])], 'USD', NOW); expect(down.growth).toBeLessThan(-60);
  });
  it('counts new results more than old ones, and one freak result only three times', () => {
    const item = (ago: number, z: number) => ({ title: '', at: NOW - ago * DAY, actual: 0, forecast: 0, unit: '', z, theme: 'growth' as const, weight: 1 });
    expect(indexAt([item(1, 1), item(1, 1), item(1, 1), item(80, -1), item(80, -1)], 'growth', NOW)).toBeGreaterThan(60); expect(indexAt([item(91, 1), item(92, 1), item(93, 1), item(94, 1), item(95, 1)], 'growth', NOW)).toBeNull();
    const freak = surprises(run('retail sales mom', [0.1, -0.1, 0.1, -0.1, 0.1, 50]), 'USD', NOW); expect(Math.max(...freak.map((x) => x.z))).toBe(3);
  });
  it('gives each currency only its own countries and is calculated once per calendar version', () => {
    const events = [...run('retail sales mom', [1, 1, 1, 1, 1, 1], 'GB'), ...run('industrial production', [1, 1, 1, 1, 1, 1], 'GB')]; const a = surpriseBoard(events, NOW); expect(a.rows.find((r) => r.currency === 'GBP')!.growth).toBeGreaterThan(0); expect(a.rows.find((r) => r.currency === 'USD')!.growth).toBeNull();
    expect(surpriseBoard(events, NOW + 60_000).rows).toBe(a.rows); expect(surpriseBoard([...events], NOW + 60_000).rows).not.toBe(a.rows);
  });
});
