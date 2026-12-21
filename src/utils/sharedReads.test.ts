import { expect, it, vi } from 'vitest';
import { sharedReads } from './sharedReads';

it('avoids unused stream copies and isolates simultaneous readers', async () => {
  const response = Response.json({score:4});
  const clone = vi.spyOn(response,'clone');
  const send = vi.fn(async () => response);
  const read = sharedReads(send);
  const list = Array.from({length:10}, () => read('/api/rankings').then(r => r.json()));
  expect(await Promise.all(list)).toEqual(Array(10).fill({score:4}));
  expect(send).toHaveBeenCalledTimes(1);
  expect(clone).toHaveBeenCalledTimes(9);
  const single = Response.json({});
  const copy = vi.spyOn(single,'clone');
  send.mockResolvedValueOnce(single);
  expect(await read('/api/rankings')).toBe(single);
  expect(copy).not.toHaveBeenCalled();
});

it('keeps identity, credential mode, cancellation and writes separate', async () => {
  const send = vi.fn(async () => Response.json({}));
  const read = sharedReads(send);
  const requests: RequestInit[] = [
    {headers:new Headers({authorization:'a'})}, {headers:{Authorization:'a'}},
    {headers:new Headers({authorization:'b'})}, {}, {credentials:'omit'},
    {signal:new AbortController().signal}, {method:'POST'}, {method:'POST'}
  ];
  await Promise.all(requests.map(opts => read('/api/feed',opts)));
  expect(send).toHaveBeenCalledTimes(7);
});

it('propagates network failure to all readers and permits immediate retry',async()=>{
  const send = vi.fn(async () => Response.json({})).mockRejectedValueOnce(new Error('offline'));
  const read = sharedReads(send);
  const results = await Promise.allSettled([read('/api/test'),read('/api/test')]);
  expect(results.map(r=>r.status)).toEqual(['rejected','rejected']);
  expect((await read('/api/test')).ok).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);
});
