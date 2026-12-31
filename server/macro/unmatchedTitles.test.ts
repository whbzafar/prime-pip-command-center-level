import fs from 'node:fs';
import { expect, it } from 'vitest';
import { unmatchedCalendarTitles } from './macroService.js';
import { CONCEPTS } from './concepts.js';
import { eventMatches, patternsFor } from './scoring.js';
import { __setEventsForTest, getAllEvents, normalizeKey } from './sources/tvCalendar.js';
it('compares each title once and finds exactly what the full comparison finds', () => {
  const titles = ['CPI YoY', 'Retail Sales MoM', 'Cattle on Feed', 'Unemployment Rate', 'Some Unknown Survey', 'GDP Growth Rate QoQ Final']; const events = ['US', 'GB', 'JP'].flatMap((country) => titles.flatMap((title, t) => Array.from({ length: 40 }, (_, i) => ({ id: `${country}${t}${i}`, title, indicator: '', key: normalizeKey(title), indicatorKey: '', country, currency: 'X', timestamp: 1_790_000_000_000 - i * 86_400_000, iso: '', period: null, actual: i % 5 ? 1 : null, forecast: null, previous: null, unit: '%', scale: null, importance: 1 }))));
  __setEventsForTest(events as any); const full: Record<string, string[]> = {}; for (const e of getAllEvents()) if (e.actual !== null && !Object.keys(CONCEPTS).some((c) => patternsFor(c, e.country).some((p) => eventMatches(e, p, CONCEPTS[c]))) && !(full[e.country] ??= []).includes(e.title)) full[e.country].push(e.title);
  for (const l of Object.values(full)) l.sort(); expect(unmatchedCalendarTitles()).toEqual(full); expect(unmatchedCalendarTitles()).toEqual(full); expect(full.US).toContain('Some Unknown Survey'); expect(full.US).not.toContain('CPI YoY');
});
