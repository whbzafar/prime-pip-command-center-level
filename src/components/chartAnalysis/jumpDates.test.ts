import { afterEach, describe, expect, it, vi } from 'vitest';
import { jumpProblem, parseJump, stepBack, toDateInput, toTimeInput } from './jumpDates';
import { FullHistoryDatafeed } from './fullHistoryDatafeed';

const H = 3_600_000;
const gold = { ticker: 'XAUUSD', name: 'Gold', market: 'commodity', duka: 'xauusd', yahoo: 'GC=F', arch: 'XAUUSD' } as any;
const h1 = { multiplier: 1, timespan: 'hour', text: '1H' } as any;

/** A server that owns hourly candles from 5 May 2003 to `now`, closed at weekends, and answers like /api/history/candles. */
function market(now: number, first = Date.UTC(2003, 4, 5)) {
  const all: number[] = []; for (let t = first; t <= now; t += H) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) all.push(t); }
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    calls.push(u); const q = new URL(u, 'http://x').searchParams; const before = Number(q.get('before')), count = Number(q.get('count'));
    const rows = all.filter(t => t < before).slice(-count);
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, src: 'archive', candles: rows.map(timestamp => ({ timestamp, open: 1, high: 2, low: 0, close: 1, volume: 1 })), reachedStart: rows.length < count }) };
  }));
  return { all, calls };
}
const holes = (bars: { timestamp: number }[], all: number[]) => { const a = bars.map(b => b.timestamp); const i = all.indexOf(a[0]); return JSON.stringify(all.slice(i, i + a.length)) !== JSON.stringify(a); };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('choosing a date', () => {
  it('reads the date and time as UTC, and refuses dates that do not exist', () => {
    expect(parseJump('2020-03-09', '14:30')).toBe(Date.UTC(2020, 2, 9, 14, 30));
    expect(parseJump('2020-03-09')).toBe(Date.UTC(2020, 2, 9));
    for (const bad of ['', '2021-02-30', '09/03/2020', '2020-13-01']) expect(parseJump(bad)).toBeNull();
    const at = Date.UTC(2015, 0, 15, 9, 5); expect([toDateInput(at), toTimeInput(at)]).toEqual(['2015-01-15', '09:05']);
  });
  it('explains an empty or future date', () => {
    expect(jumpProblem(null)).toMatch(/choose a date/i); expect(jumpProblem(Date.UTC(2030, 0, 1), Date.UTC(2026, 0, 1))).toMatch(/future/); expect(jumpProblem(1, 2)).toBeNull();
  });
  it('steps back by calendar months and years', () => {
    expect(toDateInput(stepBack(Date.UTC(2026, 2, 31), '1m'))).toBe('2026-02-28');
    expect(toDateInput(stepBack(Date.UTC(2024, 1, 29), '1y'))).toBe('2023-02-28');
    expect(toDateInput(stepBack(Date.UTC(2026, 11, 24), '5y'))).toBe('2021-12-24');
  });
});

describe('opening a past date', () => {
  const now = Date.UTC(2026, 11, 24, 12);
  const feed = () => { vi.useFakeTimers({ now, toFake: ['Date'] }); return new FullHistoryDatafeed(undefined, false); };

  it('opens the exact candle, with candles on both sides, in one request', async () => {
    const f = feed(); const m = market(now); const at = Date.UTC(2015, 0, 15, 9);
    const r = await f.around(gold, h1, at);
    expect(r.bars[r.index].timestamp).toBe(at); expect(r.note).toBe('');
    expect(r.index).toBeGreaterThan(100); expect(r.bars.length - r.index).toBeGreaterThan(50); expect(m.calls).toHaveLength(1); expect(holes(r.bars, m.all)).toBe(false);
  });
  it('shows the next candle for a weekend and says so', async () => {
    const f = feed(); market(now); const r = await f.around(gold, h1, Date.UTC(2015, 0, 17)); // Saturday
    expect(new Date(r.bars[r.index].timestamp).toISOString()).toBe('2015-01-19T00:00:00.000Z'); expect(r.note).toMatch(/closed.*19 Jan 2015/i);
  });
  it('opens the beginning when the date is before the first record', async () => {
    const f = feed(); market(now); const r = await f.around(gold, h1, Date.UTC(2003, 4, 1));
    expect(r.bars[r.index].timestamp).toBe(Date.UTC(2003, 4, 5)); expect(r.note).toMatch(/History starts on.*5 May 2003|closed/);
  });
  it('fails plainly when there is nothing at all, and when the source is down', async () => {
    const f = feed(); market(now, now + H); await expect(f.around(gold, h1, Date.UTC(1990, 0, 1))).rejects.toThrow(/No candles/);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 502, text: async () => JSON.stringify({ ok: false, error: 'Archive timed out' }) })));
    await expect(f.around(gold, h1, Date.UTC(2011, 5, 1))).rejects.toThrow(/did not answer.*Archive timed out/);
    await expect(f.after(gold, h1, Date.UTC(2011, 5, 1))).rejects.toThrow(/did not answer/); // not "newest candle reached"
  });
  it('continues to the right without skipping candles, across weekends, until today', async () => {
    const f = feed(); const m = market(now); let bars = (await f.around(gold, h1, now - 90 * 86_400_000)).bars; let end = false, turns = 0;
    while (!end && turns++ < 40) { const n = await f.after(gold, h1, bars[bars.length - 1].timestamp); bars = [...bars, ...n.bars]; end = n.end; }
    expect(end).toBe(true); expect(holes(bars, m.all)).toBe(false); expect(bars[bars.length - 1].timestamp).toBeGreaterThanOrEqual(now - H);
  });
  it('never adds a live price to an old chart, and does so again after going back to live', async () => {
    const f = feed(); market(now); const got: number[] = []; vi.stubGlobal('navigator', { onLine: true });
    let poll: () => unknown = () => {}; vi.stubGlobal('setInterval', (fn: () => unknown) => { poll = fn; return 1; });
    await f.around(gold, h1, Date.UTC(2015, 0, 15)); expect(f.inPast).toBe(true);
    f.subscribe(gold, h1, b => got.push(b.timestamp)); await poll(); await new Promise(r => setTimeout(r, 20)); expect(got).toHaveLength(0);
    await f.getHistoryKLineData(gold, h1, 0, now); expect(f.inPast).toBe(false); await poll(); expect(got).toEqual([now]);
  });
});
