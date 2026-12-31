import { once } from 'node:events';
import express from 'express';
import { expect, it, vi } from 'vitest';
const { archive } = vi.hoisted(() => ({ archive: vi.fn() }));
vi.mock('../history/archive.js', () => ({ archiveBefore: archive })); vi.mock('../history/historyService.js', () => ({ dukaRange: vi.fn() })); vi.mock('../durableStore.js', () => ({ redisCmd: vi.fn(async () => null) })); vi.mock('../runtimeMemory.js', () => ({ smallContainer: () => false }));
it('shows the last quant-edge result at once when it is older than 15 minutes, and the new one afterwards', async () => {
  const { quantEdgeRouter } = await import('./quantEdgeRoutes.js'); const candles = Array.from({ length: 400 }, (_, i) => ({ timestamp: Date.UTC(2024, 0, 1, i), open: 100, high: 102, low: 99, close: 101 })); let gate: Promise<void> = Promise.resolve(), open = () => {};
  archive.mockImplementation(async () => { await gate; return { candles, live: 0 }; }); const server = express().use(quantEdgeRouter).listen(0, '127.0.0.1'); await once(server, 'listening'); const get = async () => (await fetch(`http://127.0.0.1:${(server.address() as any).port}/`)).json() as any;
  try { const first = await get(); expect(first.ok).toBe(true); gate = new Promise((r) => (open = r)); const real = Date.now; let shift = 16 * 60_000; vi.spyOn(Date, 'now').mockImplementation(() => real() + shift);
    expect((await get()).generatedAt).toBe(first.generatedAt); open(); await new Promise((r) => setTimeout(r, 300)); const next = await get(); expect(next.generatedAt).not.toBe(first.generatedAt); } finally { server.close(); vi.restoreAllMocks(); }
});
