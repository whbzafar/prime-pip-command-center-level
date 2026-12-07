import { afterEach, describe, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({ socket: null as any }));
vi.mock('ws', async () => {
  const { EventEmitter } = await import('node:events');
  return { default: class extends EventEmitter {
    constructor() { super(); mock.socket = this; }
    send() {}
    close() { this.emit('close'); }
  } };
});

import { tvBars } from '../../server/tvFeed';

const feedMessage = (m: string, p: unknown[] = []) => mock.socket.emit('message', JSON.stringify({ m, p }));

afterEach(() => vi.useRealTimers());

describe('TradingView broker feed', () => {
  it('merges partial candle batches and replaces the forming bar before completing', async () => {
    const response = tvBars('FOREXCOM:EURUSD', '15', 2);
    feedMessage('timescale_update', ['session', { sds_1: { s: [{ v: [100, 1, 2, 1, 1.4] }, { v: [200, 2, 3, 1, 2.1] }] } }]);
    feedMessage('du', ['session', { sds_1: { s: [{ v: [200, 2, 3, 1, 2.5] }] } }]);
    feedMessage('series_completed');
    expect((await response).map(b => [b.time, b.close])).toEqual([[100_000, 1.4], [200_000, 2.5]]);
  });

  it('returns a feed error immediately if the connection closes before history arrives', async () => {
    vi.useFakeTimers();
    const response = tvBars('FOREXCOM:EURUSD', '60', 800);
    mock.socket.emit('close');
    await expect(response).rejects.toThrow('TradingView connection closed before candles arrived');
    expect(vi.getTimerCount()).toBe(0);
  });
});
