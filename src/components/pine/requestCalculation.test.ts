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

it('sends identical candle data through gzip with access headers intact', async () => {
  const body = JSON.stringify({bars:Array.from({length:4000},(_,i)=>[i,10,11,9,10,200])});
  let received = '';
  vi.stubGlobal('fetch', async (_url:string, init:RequestInit) => {
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer test');
    expect(headers.get('Content-Encoding')).toBe('gzip');
    const blob = init.body as Blob;
    expect(blob.size).toBeLessThan(body.length/2);
    received = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return new Response();
  });
  await requestCalculation({method:'POST',body,headers:{Authorization:'Bearer test'}});
  expect(received).toBe(body);
});
