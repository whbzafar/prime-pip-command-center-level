import { describe, expect, it } from 'vitest';
import { biggest, dailyMoves, localDay, perYear, place, rateDrivers, usualDays } from './rateDrivers';
import { RATE_LISTS } from './rateDriverList';
import { DECISION_DATES, US_DATES } from './rateDates';
import type { TvEvent } from './sources/tvCalendar';

const now = Date.parse('2027-01-01T17:00:00Z'), none = { tenor: '2-year', source: '', rows: [] };
let n = 0;
function event(country: string, title: string, iso: string, actual: number | null, more: Partial<TvEvent> = {}): TvEvent {
  const key = title.replace(/\s+(Flash|Final|Prel|Adv|2nd Est|s\.a)$/i, '').toLowerCase();
  return { id: String(n++), title, key, country, timestamp: Date.parse(iso), iso, actual, forecast: null, previous: null, unit: '%', scale: '', period: null, ...more } as TvEvent;
}
const cpi = (m: number, actual: number | null) => event('US', 'Inflation Rate YoY', new Date(Date.UTC(2026, m, 12, 13, 30)).toISOString(), actual, { forecast: 3, previous: 2.9 });

describe('the lists', () => {
  it('cover the eight currencies with a goal, a growth and a jobs reading each', () => {
    expect(Object.keys(RATE_LISTS).sort()).toEqual(['AUD', 'CAD', 'CHF', 'EUR', 'GBP', 'JPY', 'NZD', 'USD']);
    for (const [code, l] of Object.entries(RATE_LISTS)) {
      expect(new Set(l.drivers.map((d) => d.id)).size, code).toBe(l.drivers.length);
      for (const id of ['cpi', 'hicp', 'core'].filter((x) => l.drivers.some((d) => d.id === x))) expect(l.drivers.find((d) => d.id === id)!.impact).toBe(3);
      expect(l.drivers.some((d) => d.impact === 3), code).toBe(true);
      expect(l.drivers.find((d) => d.id === 'unemployment')!.sign, code).toBe(-1);
      expect(l.drivers.some((d) => d.id === 'gdp'), code).toBe(true);
      expect([l.shocks.filter((s) => s.up).length, l.shocks.filter((s) => !s.up).length], code).toEqual([3, 3]);
      for (const g of l.gauges) { const p = [...g.marks].sort((a, b) => a[0] - b[0]).map((m) => m[1]); expect([...p].sort((a, b) => a - b), code + g.id).toEqual(g.id === 'jobless' ? [...p].reverse() : p); }
    }
  });
  it('carry only real calendar days, none at a weekend', () => {
    for (const l of [...Object.values(DECISION_DATES), ...Object.values(US_DATES)]) {
      expect(l.url).toMatch(/^https:\/\//);
      for (const d of l.dates) { expect(new Date(d).toISOString().slice(0, 10)).toBe(d); expect([0, 6]).not.toContain(new Date(d).getUTCDay()); }
      expect([...l.dates].sort()).toEqual(l.dates);
    }
  });
});

describe('dates and frequency', () => {
  it('uses the day of the publishing country', () => {
    expect(localDay(Date.parse('2026-12-17T23:30:00Z'), 'JP')).toBe('2026-12-18');
    expect(localDay(Date.parse('2027-01-27T19:00:00Z'), 'US')).toBe('2027-01-27');
  });
  it('is not misled by a release that was moved into another month', () => {
    expect([3, 4, 5, 7, 8, 11, 12, 13, 24, 27, 52].map(perYear)).toEqual([4, 4, 4, 8, 8, 12, 12, 12, 24, 24, 52]);
  });
  it('describes the usual days in plain words', () => {
    expect(usualDays(US_DATES.jobs.dates, 12)).toBe('First Friday of the month');
    expect(usualDays(US_DATES.cpi.dates, 12)).toBe('10th to 14th of the month');
    expect(usualDays(US_DATES.eci.dates, 4)).toBe('Friday, 29th to 30th in Jan, Apr, Jul, Oct');
    expect(usualDays(['2026-01-30', '2026-03-02', '2026-04-01', '2026-04-30', '2026-06-01'], 12)).toBe('30th to 1st of the month');
    expect(usualDays(['2026-12-03', '2026-12-10', '2026-12-17'], 52)).toBe('Every Thursday');
    expect(usualDays(DECISION_DATES.USD.dates.slice(0, 7), 7)).toBe('A Wednesday in Jan, Mar, Apr, Jun, Jul, Sep, Nov');
  });
});

describe('one currency', () => {
  const events = [...Array.from({ length: 12 }, (_, m) => cpi(m, 3 + m / 10)), event('US', 'Inflation Rate YoY', '2027-01-13T13:30:00Z', null, { forecast: 4 }), event('US', 'Interest Rate', '2026-12-09T19:00:00Z', 4.25), event('US', 'Interest Rate', '2027-01-27T19:00:00Z', null)];
  const d = rateDrivers('USD', events, none, [], now)!, row = d.rows.find((r) => r.id === 'cpi')!;
  it('takes the next date from the calendar and the rest of the year from the publisher', () => {
    expect(row.next).toEqual({ date: '2027-01-13', at: Date.parse('2027-01-13T13:30:00Z'), basis: 'calendar' });
    expect(row.perYear).toBe(12);
    expect(row.year.map((c) => c?.days[0])).toEqual([13, 11, 10, 13, 12, 10, 14, 11, 14, 14, 10, 10]);
    expect(row.year.every((c) => c?.kind === 'set')).toBe(true);
  });
  it('reads the last result against the forecast', () => {
    expect(row.last).toMatchObject({ text: '4.1%', expected: '3%', before: '2.9%', push: 1 });
  });
  it('shows no October decision of the Fed in 2027', () => {
    expect(d.decision.perYear).toBe(7);
    expect(d.decision.next?.date).toBe('2027-01-27');
    expect(d.decision.year.map((c) => c?.days[0] ?? 0)).toEqual([27, 0, 17, 28, 0, 9, 28, 0, 15, 0, 17, 0]);
  });
  it('lets a date moved in the live calendar win over the yearly plan', () => {
    const moved = rateDrivers('USD', [...events.slice(0, 12), event('US', 'Inflation Rate YoY', '2027-01-15T13:30:00Z', null)], none, [], now)!.rows.find((r) => r.id === 'cpi')!;
    expect(moved.next?.date).toBe('2027-01-15');
    expect(moved.year[0]).toEqual({ days: [15], kind: 'set' });
  });
  it('leaves out what the calendar does not know', () => {
    expect(d.rows.map((r) => r.id)).not.toContain('jolts');
    expect(rateDrivers('XXX', events, none, [], now)).toBeNull();
    expect(rateDrivers('constructor', events, none, [], now)).toBeNull();
  });
});

it('marks a date that is not fixed yet, and never as a fixed one', () => {
  const list = ['2026-02-18', '2026-05-13', '2026-08-19', '2026-11-18'].map((d) => event('AU', 'Wage Growth YoY', d + 'T00:30:00Z', 3.4));
  const r = rateDrivers('AUD', list, none, [], now)!.rows.find((x) => x.id === 'wages')!;
  expect(r.next).toEqual({ date: '2027-02-17', at: null, basis: 'usual' });
  expect(r.year[1]).toEqual({ days: [18], kind: 'usual' });
  expect(r.year[0]).toBeNull();
});
it('moves Australia’s quarterly inflation to the report of the quarter’s last month', () => {
  const list = [event('AU', 'Quarterly RBA Trimmed Mean CPI YoY', '2026-10-28T00:30:00Z', 3.7, { period: 'Q3 2026' }), event('AU', 'Quarterly RBA Trimmed Mean CPI YoY', '2027-01-06T00:30:00Z', null, { period: 'Q4 2026' }),
    event('AU', 'Inflation Rate YoY', '2027-01-06T00:30:00Z', null, { period: 'Nov. 2026' }), event('AU', 'Inflation Rate YoY', '2027-01-27T00:30:00Z', null, { period: 'Dec. 2026' })];
  expect(rateDrivers('AUD', list, none, [], now)!.rows.find((x) => x.id === 'trim-q')!.next?.date).toBe('2027-01-27');
});
it('prefers the plain figure to its seasonally adjusted twin, and ignores an empty placeholder', () => {
  const t = '2026-12-14T13:30:00Z', list = [event('CA', 'Inflation Rate YoY s.a', t, 2.48), event('CA', 'Inflation Rate YoY', t, 2.4)];
  expect(rateDrivers('CAD', list, none, [], now)!.rows.find((x) => x.id === 'cpi')!.last?.text).toBe('2.4%');
  const nz = ['2026-01-12', '2026-04-20', '2026-07-13', '2026-10-05'].map((d) => event('NZ', 'NZIER Business Confidence', d + 'T21:00:00Z', 10, { unit: '' }));
  const r = rateDrivers('NZD', [...nz, event('NZ', 'NZIER Business Confidence', '2026-12-31T21:00:00Z', null)], none, [], now)!.rows.find((x) => x.id === 'nzier')!;
  expect([r.last?.day, r.next?.date, r.perYear]).toEqual(['2026-10-06', '2027-01-12', 4]);
});
it('gives no direction to a monthly change that has no forecast', () => {
  const r = rateDrivers('NZD', [event('NZ', 'Global Dairy Trade Price Index', '2026-12-15T12:00:00Z', -3, { previous: -3.6 })], none, [], now)!.rows.find((x) => x.id === 'gdt')!;
  expect(r.last).toMatchObject({ text: '−3%', push: 0 });
});

describe('what moves rates', () => {
  it('places a reading between its limits', () => {
    const m: Array<[number, number]> = [[0, 15], [1, 35], [3, 65], [5, 85]];
    expect([-9, 0, 1, 2, 3, 5, 99].map((v) => place(m, v))).toEqual([3, 15, 35, 50, 65, 85, 97]);
    const jobless: Array<[number, number]> = [[2, 15], [0.5, 35], [0, 50]];
    expect([0, 0.5, 2, 9].map((v) => place(jobless, v))).toEqual([50, 35, 15, 3]);
  });
  it('measures how far yields moved on release days, also when the trading day is dated the evening before', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ date: new Date(Date.UTC(2026, 9, 5) + i * 86_400_000).toISOString().slice(0, 10), value: 3 + i * 0.02 })).filter((r) => ![0, 6].includes(new Date(r.date).getUTCDay()));
    expect(Math.round(dailyMoves(rows).get('2026-10-07')!)).toBe(2);
    const sunday = rows.map((r) => ({ ...r, date: new Date(Date.parse(r.date) - 86_400_000).toISOString().slice(0, 10) }));
    expect(Math.round(dailyMoves(sunday).get('2026-10-07')!)).toBe(2);
  });
  it('finds the largest steps of the past', () => {
    const r = [['2019-07-31', 2.25], ['2020-03-03', 1.25], ['2020-03-15', 0.25], ['2022-03-16', 0.5], ['2022-06-15', 1.25]].map(([date, rate]) => ({ date: String(date), rate: Number(rate) }));
    expect(biggest(r)).toEqual({ since: '2019', hike: { step: 0.75, date: '2022-06-15' }, cut: { step: -1, date: '2020-03-15' } });
    expect(biggest([])).toBeNull();
  });
  it('does not take two Swiss cuts of 2008 for one', () => {
    const rows = [['2008-03-13', 2.75], ['2008-10-08', 2.5], ['2008-11-06', 2], ['2008-12-11', 0.5], ['2022-09-22', 1.25]].map(([date, rate]) => ({ date: String(date), rate: Number(rate) }));
    expect(rateDrivers('CHF', [], none, rows, now)!.record!.cut).toEqual({ step: -1, date: '2008-11-20' });
  });
});
