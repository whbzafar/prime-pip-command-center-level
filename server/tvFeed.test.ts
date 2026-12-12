import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('ws', async () => {
  const { EventEmitter } = await import('node:events');
  class Socket extends EventEmitter {
    static OPEN = 1;
    static instances: Socket[] = [];
    readyState = 0;
    sent: Array<{ m: string; p: any[] }> = [];
    constructor() { super(); Socket.instances.push(this); }
    open() { this.readyState = Socket.OPEN; this.emit('open'); }
    send(frame: string) { this.sent.push(JSON.parse(frame.split('~m~').at(-1)!)); }
    close() { this.readyState = 3; this.emit('close'); }
    terminate() { this.close(); }
  }
  return { default: Socket };
});

interface FakeSocket extends EventEmitter {
  sent: Array<{ m: string; p: any[] }>;
  open(): void;
  close(): void;
}

describe('broker history transport', () => {
  it('reuses a single socket while keeping broker sessions and their candles separate', async () => {
    const { default: mock } = await import('ws');
    const sockets = (mock as unknown as { instances: FakeSocket[] }).instances;
    const { cachedTvBars } = await import('./tvFeed');
    const request = (symbol: string, tf: string) => cachedTvBars(symbol, tf, 50, 0);
    const publish = (socket: FakeSocket, id: string, close: number) => {
      const updates = [
        { m: 'timescale_update', p: [id, { sds_1: { s: [{ v: [10, close, close, close, close, 2] }] } }] },
        { m: 'series_completed', p: [id] },
      ].map(message => { const json = JSON.stringify(message); return `~m~${json.length}~m~${json}`; }).join('');
      socket.emit('message', Buffer.from(updates));
    };

    const a = request('FOREXCOM:EURUSD', '60');
    const b = request('BINANCE:BTCUSDT', '15');
    const socket = sockets[0];
    socket.open();
    const sessions = () => socket.sent.filter(call => call.m === 'create_series');
    const [first, second] = sessions();
    expect([first.p[4], second.p[4]]).toEqual(['60', '15']);
    publish(socket, second.p[0], 42);
    publish(socket, first.p[0], 1.2);
    expect((await a)[0]).toMatchObject({ time: 10_000, close: 1.2 });
    expect((await b)[0]).toMatchObject({ time: 10_000, close: 42 });

    const c = request('FOREXCOM:GBPUSD', 'D');
    expect(sockets).toHaveLength(1);
    expect(socket.sent.filter(call => call.m === 'set_auth_token')).toHaveLength(1);
    publish(socket, sessions().at(-1)!.p[0], 1.25);
    expect((await c)[0].close).toBe(1.25);
    expect(socket.sent.filter(call => call.m === 'chart_delete_session')).toHaveLength(3);
    socket.close();
  });
});
