import { once } from 'node:events';
import express from 'express';
import { expect, it, vi } from 'vitest';
import { quantEdgeRouter } from './quantEdgeRoutes.js';
import { EDGE_UNIVERSE } from '../strategy/quantEdge.js';

const { archive } = vi.hoisted(() => ({ archive: vi.fn() }));
vi.mock('../history/archive.js', () => ({ archiveBefore: archive }));
vi.mock('../history/historyService.js', () => ({ dukaRange: vi.fn() }));
vi.mock('../durableStore.js', () => ({ redisCmd: vi.fn(async () => null) }));
vi.mock('../runtimeMemory.js', () => ({ smallContainer: () => true }));

it('shares a market scan with chart markers and runs only one scan at a time', async () => {
  let active = 0;
  let peak = 0;
  let releaseGold!: () => void;
  let markerArrived!: () => void;
  const goldGate = new Promise<void>(resolve => { releaseGold = resolve; });
  const markerRequest = new Promise<void>(resolve => { markerArrived = resolve; });
  const candles = Array.from({ length: 400 }, (_, i) => ({
    timestamp: Date.UTC(2024, 0, 1, i), open: 100, high: 102, low: 99, close: 101,
  }));
  archive.mockImplementation(async (symbol: string) => {
    active++;
    peak = Math.max(peak, active);
    try {
      if (symbol === 'XAUUSD') await goldGate;
      await new Promise(resolve => setTimeout(resolve, 10));
      return { candles, live: 0 };
    } finally {
      active--;
    }
  });
  const app = express();
  app.use((req, _res, next) => {
    if (req.path.startsWith('/trades/')) markerArrived();
    next();
  });
  app.use(quantEdgeRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('Test server did not bind to TCP');
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const dashboard = fetch(base);
    await vi.waitFor(() => expect(archive).toHaveBeenCalledTimes(1));
    const markers = fetch(base + '/trades/XAUUSD');
    await markerRequest;
    releaseGold();
    const [overview, chart] = await Promise.all([dashboard, markers]);
    expect(await overview.json()).toMatchObject({ ok: true, rows: expect.any(Array) });
    expect(await chart.json()).toMatchObject({ ok: true, symbol: 'XAUUSD' });
    expect(archive.mock.calls.map(([symbol]) => symbol)).toEqual(EDGE_UNIVERSE.map(cfg => cfg.symbol));
    expect(peak).toBe(1);
  } finally {
    releaseGold();
    server.closeAllConnections();
    await new Promise<void>(resolve => { server.close(() => resolve()); });
  }
});
