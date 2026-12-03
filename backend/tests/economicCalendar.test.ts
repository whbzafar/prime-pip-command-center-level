import { describe, expect, it } from 'vitest';
import { normalizeTradingViewEvent } from '../../server/economicCalendarService.js';

describe('TradingView economic calendar normalization', () => {
  it('keeps current, forecast and prior figures when providers use alternate field names', () => {
    const event = normalizeTradingViewEvent({
      id: 'usd-cpi',
      date: '2026-12-03T13:30:00.000Z',
      country: 'US',
      title: 'CPI year over year',
      unit: '%',
      actual: '',
      actualValue: '3.2',
      forecast: null,
      estimate: '3.1',
      previous: null,
      prior: '3.0',
    }, 0);

    expect(event).toMatchObject({
      actual: '3.2%',
      actualRaw: 3.2,
      forecast: '3.1%',
      forecastRaw: 3.1,
      previous: '3%',
      previousRaw: 3,
    });
  });

  it('does not fabricate missing figures', () => {
    const event = normalizeTradingViewEvent({
      date: '2026-12-03T13:30:00.000Z',
      country: 'US',
      title: 'Unreported release',
    }, 0);

    expect(event?.forecast).toBeUndefined();
    expect(event?.previous).toBeUndefined();
  });
});
