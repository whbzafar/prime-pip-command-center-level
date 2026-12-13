import { afterEach, expect, it, vi } from 'vitest';
import { requestCalculation } from './requestCalculation';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it('recovers from a gateway restart', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValueOnce({ status: 503 }).mockResolvedValue({ status: 200 });
  vi.stubGlobal('fetch', fetch);
  const result = requestCalculation({});
  await vi.runAllTimersAsync();
  expect((await result).status).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('never retries denied access', async () => {
  const fetch = vi.fn().mockResolvedValue({ status: 403 });
  vi.stubGlobal('fetch', fetch);
  expect((await requestCalculation({})).status).toBe(403);
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('abandons stale pairs during backoff', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValue({ status: 502 });
  vi.stubGlobal('fetch', fetch);
  const ctrl = new AbortController();
  const result = requestCalculation({signal: ctrl.signal});
  await vi.advanceTimersByTimeAsync(10);
  ctrl.abort();
  await expect(result).rejects.toMatchObject({name: 'AbortError'});
  expect(fetch).toHaveBeenCalledTimes(1);
});
