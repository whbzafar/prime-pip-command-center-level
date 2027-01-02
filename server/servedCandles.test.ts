import { expect, it, vi } from 'vitest';
import { WebSocketServer } from 'ws';

// The feed is replaced by a small local one: what matters is which candles count as the server's own.
const H = 3_600_000, T0 = 1_760_000_400_000 - (1_760_000_400_000 % H);
const bars = Array.from({ length: 400 }, (_, i) => ({ time: T0 + (i - 399) * H, open: 10, high: 12, low: 8, close: 11, volume: 1 }));
vi.mock('ws', async original => {
  const { EventEmitter } = await import('node:events');
  class Fake extends EventEmitter { static OPEN = 1; readyState = 1; constructor() { super(); queueMicrotask(() => this.emit('open')); }
    send(raw: string) { const m = /"m":"create_series","p":\["(cs_\w+)".*?,(\d+),""\]/.exec(raw); if (!m) return; const n = Number(m[2]);
      const rows = bars.slice(-n).map(b => ({ v: [b.time / 1000, b.open, b.high, b.low, b.close, b.volume] }));
      const text = JSON.stringify({ m: 'timescale_update', p: [m[1], { sds_1: { s: rows } }] }); queueMicrotask(() => this.emit('message', `~m~${text.length}~m~${text}`)); }
    close() {} terminate() {} }
  return { ...(await original<any>()), default: Fake, WebSocketServer: undefined as unknown as typeof WebSocketServer };
});

it('only candles this server handed out may be used for a shared drawing', async () => {
  const { cachedTvBars, servedCandles } = await import('./tvFeed');
  expect(servedCandles('FX:XAUUSD', '60', bars)).toBe(false); // nothing in memory yet
  await cachedTvBars('FX:XAUUSD', '60', 400);
  const rows = (change?: (b: number[], i: number) => void) => bars.map((b, i) => { const r = [b.time, b.open, b.high, b.low, b.close, 1]; change?.(r, i); return r; });
  expect(servedCandles('FX:XAUUSD', '60', rows())).toBe(true);
  expect(servedCandles('FX:XAUUSD', '60', rows((b, i) => { if (i === 399) b[4] = 10.5; }))).toBe(true); // a slightly earlier look at the forming candle
  expect(servedCandles('FX:XAUUSD', '60', rows((b, i) => { if (i === 399) b[2] = 99; }))).toBe(false);
  expect(servedCandles('FX:XAUUSD', '60', rows((b, i) => { if (i === 200) b[4] = 11.5; }))).toBe(false);
  expect(servedCandles('FX:XAUUSD', '60', [...rows(), [T0 + H, 1, 2, 1, 2, 1]])).toBe(false);
  expect(servedCandles('FX:EURUSD', '60', rows())).toBe(false);
});
