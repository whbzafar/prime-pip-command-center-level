import { describe, expect, it } from 'vitest';
import { schedulerStats, __test } from './assist';

describe('assist scheduler (many users at once)', () => {
  it('caps upstream calls, queues the rest fairly, and drains the queue', async () => {
    const max = schedulerStats().max; const got: number[] = [];
    const all = Array.from({ length: max + 3 }, (_, i) => __test.acquire(5000).then(() => got.push(i)));
    await new Promise((r) => setTimeout(r, 10));
    expect(got.length).toBe(max); expect(schedulerStats().waiting).toBe(3);
    for (let i = 0; i < max + 3; i++) __test.release();
    await Promise.all(all);
    expect(got.length).toBe(max + 3); expect(got.slice(max)).toEqual([max, max + 1, max + 2]);
  });
  it('runs one user\'s messages in order while other users run in parallel', async () => {
    const order: string[] = []; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([
      __test.serial('a', async () => { await wait(30); order.push('a1'); }), __test.serial('a', async () => { order.push('a2'); }),
      __test.serial('b', async () => { order.push('b1'); }),
    ]);
    expect(order.indexOf('a1')).toBeLessThan(order.indexOf('a2')); expect(order[0]).toBe('b1');
  });
});
