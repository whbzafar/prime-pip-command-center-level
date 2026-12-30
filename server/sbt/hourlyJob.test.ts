import { describe, expect, it } from 'vitest';
import { due, H1 } from '../../scripts/sbt-due.mjs';
import { tooSmallToScan } from './oracleHourly';

const hour = Date.parse('2026-12-30T19:00:00Z'), min = 60_000; const published = (bar: number, last = bar - H1, stale = false) => ({ bar, pairs: [{ ok: true, stale, lastCandle: last }] });
describe('when the hourly SBT job has something to do', () => {
  it('scans an hour that is not published yet', () => { expect(due(hour + 5 * min, published(hour - H1))).toEqual({ run: true, at: 0 }); expect(due(hour + 5 * min, null)).toEqual({ run: true, at: 0 }); expect(due(hour + 5 * min, published(hour, hour - 2 * H1))).toEqual({ run: true, at: 0 }); expect(due(hour + 5 * min, published(hour, hour - H1, true))).toEqual({ run: true, at: 0 }); });
  it('gets ready for the next candle when it is near, and otherwise stops at once', () => { expect(due(hour + 48 * min, published(hour))).toEqual({ run: true, at: hour + H1 + 20_000 }); expect(due(hour + 10 * min, published(hour))).toEqual({ run: false, at: 0 }); expect(due(hour + 10 * min, published(hour), true).run).toBe(true); });
  it('a job that waits 45 minutes after its work always meets the next candle', () => { for (let end = 1; end <= 14; end++) { const d = due(hour + (end + 45.5) * min, published(hour)); expect(d, `ended at ${end}`).toMatchObject({ run: true }); expect(d.at).toBe(hour + H1 + 20_000); } });
  it('the free 1 GB machine leaves the scan to GitHub', () => { expect(tooSmallToScan(956, undefined)).toBe(true); expect(tooSmallToScan(956, '1')).toBe(false); expect(tooSmallToScan(12_000, undefined)).toBe(false); });
});
